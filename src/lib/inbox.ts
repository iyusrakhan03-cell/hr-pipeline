import "server-only";
import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import { newId, readDb, updateDb } from "./db";
import { gmailAddress, gmailConfigured } from "./mailer";
import type { Db, EmailLog } from "./types";

/** Remove the quoted original ("On … wrote:" and "> …" lines) from a reply. */
export function stripQuoted(text: string) {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const out: string[] = [];
  for (const line of lines) {
    if (/^On .+wrote:\s*$/i.test(line.trim()) || /^-{2,}\s*Original Message/i.test(line.trim())) break;
    if (/^From: .+/.test(line) && out.length > 2) break;
    if (line.trim().startsWith(">")) continue;
    out.push(line);
  }
  return out.join("\n").trim();
}

type IncomingReply = {
  fromName: string;
  fromEmail: string;
  subject: string;
  body: string;
  messageId: string;
  receivedAt: string;
  inReplyTo: string[];
  simulated?: boolean;
};

/** Find which sent email (and so which candidate) an incoming email belongs to. */
function matchReply(db: Db, r: IncomingReply): { candidateId: string; log?: EmailLog } | null {
  const byHeader = db.emails.find((e) => e.messageId && r.inReplyTo.includes(e.messageId));
  if (byHeader) return { candidateId: byHeader.candidateId, log: byHeader };

  const from = r.fromEmail.toLowerCase();
  const lastToSender = db.emails.find((e) => e.toEmail.toLowerCase() === from && e.kind !== "followup");
  if (lastToSender) return { candidateId: lastToSender.candidateId, log: lastToSender };

  const cand = db.candidates.find(
    (c) => c.email.toLowerCase() === from || c.previousEmployers.some((e) => e.contactEmail.toLowerCase() === from),
  );
  return cand ? { candidateId: cand.id } : null;
}

/** Save a reply against the candidate and stop any pending follow-up. Returns false if unmatched or a duplicate. */
export async function recordReply(r: IncomingReply): Promise<boolean> {
  return updateDb((db) => {
    if (db.inbound.some((i) => i.messageId === r.messageId)) return false;
    const m = matchReply(db, r);
    if (!m) return false;
    const cand = db.candidates.find((c) => c.id === m.candidateId)!;
    const original = m.log?.kind === "followup" ? db.emails.find((e) => e.followUp?.sentLogId === m.log!.id) ?? m.log : m.log;
    const audience = original?.audience ?? (cand.email.toLowerCase() === r.fromEmail.toLowerCase() ? "candidate" : "reference");
    const company =
      original?.company ??
      cand.previousEmployers.find((e) => e.contactEmail.toLowerCase() === r.fromEmail.toLowerCase())?.company;

    db.inbound.unshift({
      id: newId("i"),
      candidateId: cand.id,
      replyToLogId: original?.id,
      audience,
      company,
      fromName: r.fromName || r.fromEmail,
      fromEmail: r.fromEmail,
      subject: r.subject,
      body: r.body,
      receivedAt: r.receivedAt,
      messageId: r.messageId,
      read: false,
      simulated: r.simulated,
    });

    // Any email to this person counts as answered, so cancel all their pending follow-ups.
    for (const e of db.emails) {
      if (e.candidateId === cand.id && e.toEmail.toLowerCase() === r.fromEmail.toLowerCase()) {
        e.repliedAt ??= r.receivedAt;
        if (e.followUp?.status === "scheduled") e.followUp = { ...e.followUp, status: "cancelled", reason: "Reply received" };
      }
    }
    if (original && !original.repliedAt) original.repliedAt = r.receivedAt;

    cand.notes.unshift({
      id: newId("n"),
      at: r.receivedAt,
      text: `Reply from ${r.fromName || r.fromEmail}${company ? ` (${company})` : ""}${r.simulated ? " (simulated)" : ""}`,
    });
    return true;
  });
}

/** Read recent Gmail messages over IMAP and attach replies to candidates. */
export async function checkInbox(): Promise<{ checked: number; matched: number; error?: string }> {
  if (!gmailConfigured()) return { checked: 0, matched: 0, error: "Gmail not connected" };
  const db = await readDb();
  const since = db.settings.lastInboxCheck
    ? new Date(new Date(db.settings.lastInboxCheck).getTime() - 86400000) // overlap a day; duplicates are skipped
    : new Date(Date.now() - 14 * 86400000);

  const client = new ImapFlow({
    host: "imap.gmail.com",
    port: 993,
    secure: true,
    auth: { user: process.env.GMAIL_USER!, pass: process.env.GMAIL_APP_PASSWORD! },
    logger: false,
  });

  let checked = 0;
  let matched = 0;
  let error: string | undefined;
  try {
    await client.connect();
    const lock = await client.getMailboxLock("INBOX");
    try {
      const found: IncomingReply[] = [];
      for await (const msg of client.fetch({ since }, { source: true })) {
        if (!msg.source) continue;
        checked++;
        const p = await simpleParser(msg.source);
        const from = p.from?.value[0];
        if (!from?.address || from.address.toLowerCase() === gmailAddress().toLowerCase()) continue;
        const refs = [p.inReplyTo, ...(Array.isArray(p.references) ? p.references : p.references ? [p.references] : [])].filter(
          (x): x is string => Boolean(x),
        );
        found.push({
          fromName: from.name || from.address,
          fromEmail: from.address,
          subject: p.subject ?? "(no subject)",
          body: stripQuoted(p.text ?? ""),
          messageId: p.messageId ?? `<${msg.uid}@imap>`,
          receivedAt: (p.date ?? new Date()).toISOString(),
          inReplyTo: refs,
        });
      }
      for (const r of found) if (await recordReply(r)) matched++;
    } finally {
      lock.release();
    }
    await client.logout();
  } catch (e) {
    error = e instanceof Error ? e.message : String(e);
  }

  await updateDb((d) => {
    d.settings.lastInboxCheck = new Date().toISOString();
    d.settings.lastInboxError = error;
  });
  return { checked, matched, error };
}

/** Demo helper: pretend the recipient of a sent email replied. */
export async function simulateReplyTo(logId: string) {
  const db = await readDb();
  const log = db.emails.find((e) => e.id === logId);
  if (!log) throw new Error("Email not found");
  const cand = db.candidates.find((c) => c.id === log.candidateId)!;
  const first = log.toName.split(/\s+/)[0];
  const body =
    log.audience === "reference"
      ? `Hi,\n\nThanks for getting in touch. I can confirm ${cand.name} worked with us at ${log.company ?? "our company"}. They were reliable, worked well with the team and we'd be happy to employ them again. Let me know if you need anything else.\n\nKind regards,\n${log.toName}`
      : `Hi,\n\nThank you for your email. That works for me. Please let me know if you need anything else from my side.\n\nBest regards,\n${first}`;
  return recordReply({
    fromName: log.toName,
    fromEmail: log.toEmail,
    subject: `Re: ${log.subject}`,
    body,
    messageId: `<sim-${newId("r")}@demo>`,
    receivedAt: new Date().toISOString(),
    inReplyTo: log.messageId ? [log.messageId] : [],
    simulated: true,
  });
}
