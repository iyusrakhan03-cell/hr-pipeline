import "server-only";
import { readDb, updateDb } from "./db";
import { deliverEmail } from "./emailService";
import { checkInbox } from "./inbox";
import { gmailConfigured } from "./mailer";
import { COMPANY_NAME, HR_NAME, renderTemplate } from "./templates";

let running: Promise<AutomationResult> | null = null;

export type AutomationResult = { followUpsSent: number; repliesFound: number; inboxError?: string };

/**
 * Background jobs: read new replies from Gmail and send follow-ups that are due.
 * Called every minute while HR has the app open, and by /api/cron for a real scheduler.
 */
export function runAutomations(opts: { forceInbox?: boolean } = {}): Promise<AutomationResult> {
  running ??= (async () => {
    try {
      return await run(opts);
    } finally {
      running = null;
    }
  })();
  return running;
}

async function run({ forceInbox }: { forceInbox?: boolean }): Promise<AutomationResult> {
  let repliesFound = 0;
  let inboxError: string | undefined;

  const db0 = await readDb();
  const last = db0.settings.lastInboxCheck ? new Date(db0.settings.lastInboxCheck).getTime() : 0;
  if (gmailConfigured() && (forceInbox || Date.now() - last > 2 * 60000)) {
    const r = await checkInbox();
    repliesFound = r.matched;
    inboxError = r.error;
  }

  // Follow-ups run after the inbox check, so a fresh reply cancels its follow-up first.
  const db = await readDb();
  const now = Date.now();
  const due = db.emails.filter(
    (e) => e.followUp?.status === "scheduled" && new Date(e.followUp.dueAt).getTime() <= now && !e.repliedAt,
  );
  const tpl = db.templates.find((t) => t.id === "tpl-ref-followup");
  let followUpsSent = 0;
  for (const original of due) {
    const cand = db.candidates.find((c) => c.id === original.candidateId);
    if (!cand || !tpl) continue;
    const employer = cand.previousEmployers.find((e) => e.id === original.employerId);
    const job = db.jobs.find((j) => j.slug === cand.jobSlug);
    const r = renderTemplate(tpl, cand, job, employer, { companyName: COMPANY_NAME, hrName: HR_NAME });
    try {
      const log = await deliverEmail({
        candidateId: cand.id,
        audience: "reference",
        employerId: original.employerId,
        toEmail: original.toEmail,
        toName: original.toName,
        subject: original.subject.startsWith("Re:") ? original.subject : `Re: ${original.subject}`,
        body: r.body,
        templateName: `${tpl.name} (automatic)`,
        kind: "followup",
        inReplyTo: original.messageId,
      });
      await updateDb((d) => {
        const e = d.emails.find((x) => x.id === original.id);
        if (e?.followUp) e.followUp = { ...e.followUp, status: "sent", sentLogId: log.id };
      });
      followUpsSent++;
    } catch {
      // Leave it scheduled; it will be retried on the next run.
    }
  }
  return { followUpsSent, repliesFound, inboxError };
}
