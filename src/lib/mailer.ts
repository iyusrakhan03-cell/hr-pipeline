import "server-only";
import nodemailer from "nodemailer";
import { COMPANY_NAME, HR_NAME } from "./templates";

// Sends through the HR team's real Gmail account using a Google "App Password"
// (Google Account → Security → 2-Step Verification → App passwords).
// Set GMAIL_USER and GMAIL_APP_PASSWORD in .env.local. Without them the app
// runs in demo mode: emails are recorded in the history as "simulated".

export function gmailConfigured() {
  return Boolean(process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD);
}

export function gmailAddress() {
  return process.env.GMAIL_USER || "";
}

export type OutgoingAttachment = { filename: string; content: string; contentType: string };

export async function sendViaGmail(opts: {
  to: string;
  toName: string;
  subject: string;
  body: string;
  messageId: string;
  inReplyTo?: string;
  attachments?: OutgoingAttachment[];
}) {
  const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_APP_PASSWORD },
  });
  await transporter.sendMail({
    from: { name: `${HR_NAME} – ${COMPANY_NAME}`, address: process.env.GMAIL_USER! },
    to: { name: opts.toName, address: opts.to },
    subject: opts.subject,
    text: opts.body,
    messageId: opts.messageId,
    inReplyTo: opts.inReplyTo,
    references: opts.inReplyTo ? [opts.inReplyTo] : undefined,
    attachments: opts.attachments?.map((a) => ({
      filename: a.filename,
      content: a.content,
      contentType: a.contentType,
    })),
  });
}
