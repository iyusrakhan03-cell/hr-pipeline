import "server-only";
import { newId, readDb, updateDb } from "./db";
import { gmailConfigured, sendViaGmail, type OutgoingAttachment } from "./mailer";
import type { EmailLog, TemplateAudience } from "./types";

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type DeliverInput = {
  candidateId: string;
  audience: TemplateAudience;
  employerId?: string;
  toEmail: string;
  toName: string;
  subject: string;
  body: string;
  templateName: string;
  kind: NonNullable<EmailLog["kind"]>;
  /** Schedule an automatic follow-up if nobody replies (reference emails only). */
  scheduleFollowUp?: boolean;
  inReplyTo?: string;
  attachments?: OutgoingAttachment[];
  /** Don't add a line to the candidate's activity notes. */
  quiet?: boolean;
};

export function isDemoAddress(email: string) {
  return /\.example$/i.test(email.trim());
}

/**
 * The single place emails leave the app. Sends through Gmail when it's connected
 * (never to .example demo addresses), records the email on the candidate, and
 * schedules a follow-up when asked to.
 */
export async function deliverEmail(input: DeliverInput): Promise<EmailLog> {
  const toEmail = input.toEmail.trim();
  if (!EMAIL_RE.test(toEmail)) throw new Error("The recipient email address is not valid.");
  if (!input.subject.trim() || !input.body.trim()) throw new Error("Subject and message can't be empty.");

  const db = await readDb();
  const cand = db.candidates.find((c) => c.id === input.candidateId);
  if (!cand) throw new Error("Candidate not found.");
  const employer = cand.previousEmployers.find((e) => e.id === input.employerId);

  const id = newId("m");
  const messageId = `<${id}@hr-pipeline.local>`;
  let status: EmailLog["status"] = "simulated";
  let error: string | undefined;
  if (gmailConfigured() && !isDemoAddress(toEmail)) {
    try {
      await sendViaGmail({
        to: toEmail,
        toName: input.toName,
        subject: input.subject,
        body: input.body,
        messageId,
        inReplyTo: input.inReplyTo,
        attachments: input.attachments,
      });
      status = "sent";
    } catch (e) {
      status = "failed";
      error = e instanceof Error ? e.message : String(e);
    }
  }

  const sentAt = new Date().toISOString();
  const log: EmailLog = {
    id,
    candidateId: cand.id,
    audience: input.audience,
    toName: input.toName.slice(0, 120),
    toEmail,
    company: input.audience === "reference" ? employer?.company : undefined,
    employerId: employer?.id,
    subject: input.subject.slice(0, 300),
    body: input.body.slice(0, 20000),
    templateName: input.templateName.slice(0, 120),
    status,
    error,
    sentAt,
    messageId,
    kind: input.kind,
  };

  await updateDb((d) => {
    if (input.scheduleFollowUp && status !== "failed" && d.settings.followUpEnabled && input.audience === "reference") {
      log.followUp = {
        dueAt: new Date(Date.now() + d.settings.followUpDays * 86400000).toISOString(),
        status: "scheduled",
      };
    }
    d.emails.unshift(log);
    const c = d.candidates.find((x) => x.id === cand.id);
    if (c && !input.quiet) {
      const label = { manual: "Email", bulk: "Group email", auto: "Automatic email", followup: "Automatic follow-up", booking: "Booking email" }[input.kind];
      c.notes.unshift({
        id: newId("n"),
        at: sentAt,
        text: `${label} "${log.subject}" to ${log.toName}${log.company ? ` (${log.company})` : ""}: ${status}`,
      });
    }
  });
  return log;
}

export function statusMessage(log: EmailLog) {
  if (log.status === "sent") return `Sent from Gmail to ${log.toEmail}.`;
  if (log.status === "failed") return `Gmail refused the email: ${log.error}`;
  return isDemoAddress(log.toEmail)
    ? "Demo address (.example), so it was logged but not actually sent."
    : "Gmail isn't connected yet, so it was logged as simulated. Add GMAIL_USER and GMAIL_APP_PASSWORD to send for real.";
}
