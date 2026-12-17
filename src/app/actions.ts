"use server";

import { promises as fs } from "fs";
import path from "path";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { readDb, updateDb, newId, resetDb, UPLOAD_DIR } from "@/lib/db";
import { SESSION_COOKIE, hrPassword, isValidSession, makeSessionToken } from "@/lib/auth";
import { deliverEmail, statusMessage, EMAIL_RE } from "@/lib/emailService";
import { gmailAddress, gmailConfigured } from "@/lib/mailer";
import { runAutomations, type AutomationResult } from "@/lib/automations";
import { simulateReplyTo } from "@/lib/inbox";
import { cvToText } from "@/lib/cvText";
import { aiConfigured, extractCvBasic, extractCvWithAi, summarizeBasic, summarizeWithAi, type CvExtract } from "@/lib/ai";
import { buildIcs, googleCalendarLink } from "@/lib/calendar";
import { COMPANY_NAME, HR_NAME, renderTemplate } from "@/lib/templates";
import {
  STAGES,
  STAGE_LABELS,
  type Booking,
  type Candidate,
  type EmailLog,
  type EmailTemplate,
  type Settings,
  type Stage,
  type TemplateAudience,
} from "@/lib/types";

async function requireHr() {
  const jar = await cookies();
  if (!(await isValidSession(jar.get(SESSION_COOKIE)?.value))) {
    throw new Error("Not signed in");
  }
}

const str = (fd: FormData, k: string, max = 500) => String(fd.get(k) ?? "").trim().slice(0, max);
const brand = () => ({ companyName: COMPANY_NAME, hrName: HR_NAME });
const APP_TIMEZONE = process.env.APP_TIMEZONE || "Europe/London";

async function baseUrl() {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

function fmtSlot(isoTime: string) {
  return new Date(isoTime).toLocaleString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: APP_TIMEZONE,
    timeZoneName: "short",
  });
}

const SOURCE_LABELS: Record<string, string> = {
  linkedin: "LinkedIn", indeed: "Indeed", website: "Company website", email: "Email", qr: "QR code", referral: "Referral",
};
function sourceLabel(raw: string) {
  if (!raw) return "Direct link";
  return SOURCE_LABELS[raw.toLowerCase()] ?? raw.charAt(0).toUpperCase() + raw.slice(1);
}

/* ------------------------------ Auth ------------------------------ */

export async function login(_: unknown, fd: FormData) {
  if (str(fd, "password") !== hrPassword()) return { error: "Wrong password" };
  const jar = await cookies();
  jar.set(SESSION_COOKIE, await makeSessionToken(), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 12,
  });
  const next = str(fd, "next");
  redirect(next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard");
}

export async function logout() {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}

/* --------------------------- Public form --------------------------- */

export type CvParseResult = { ok: true; data: Partial<CvExtract>; source: "ai" | "basic" } | { ok: false; error: string };

/** Read an uploaded CV and return fields to pre-fill the application form. */
export async function parseCv(fd: FormData): Promise<CvParseResult> {
  const file = fd.get("cvFile");
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "No file" };
  if (file.size > 5 * 1024 * 1024) return { ok: false, error: "CV must be under 5 MB" };
  const text = await cvToText(file.name, Buffer.from(await file.arrayBuffer()));
  if (!text) return { ok: false, error: "We couldn't read text from that file. Please fill the form in manually." };
  if (aiConfigured()) {
    try {
      return { ok: true, data: await extractCvWithAi(text.slice(0, 60000)), source: "ai" };
    } catch {
      // fall through to the basic reader
    }
  }
  return { ok: true, data: extractCvBasic(text), source: "basic" };
}

export type ApplyState = { error?: string; fieldErrors?: Record<string, string> } | null;

export async function submitApplication(_: ApplyState, fd: FormData): Promise<ApplyState> {
  const fieldErrors: Record<string, string> = {};
  const name = str(fd, "name", 120);
  const email = str(fd, "email", 200);
  const jobSlug = str(fd, "jobSlug", 80);
  const country = str(fd, "country", 10);
  if (!name) fieldErrors.name = "Please enter your name";
  if (!EMAIL_RE.test(email)) fieldErrors.email = "Please enter a valid email";
  if (!country) fieldErrors.country = "Please choose your country";
  if (fd.get("referenceConsent") !== "on") fieldErrors.referenceConsent = "Please tick to continue";

  const db = await readDb();
  if (!db.jobs.some((j) => j.slug === jobSlug && j.open)) fieldErrors.jobSlug = "Please choose a role";

  const employers: Candidate["previousEmployers"] = [];
  for (let i = 0; i < 3; i++) {
    const g = (k: string) => str(fd, `employer[${i}][${k}]`, 200);
    const company = g("company");
    if (!company) continue;
    const contactEmail = g("contactEmail");
    if (contactEmail && !EMAIL_RE.test(contactEmail)) fieldErrors[`employer${i}`] = "Contact email looks invalid";
    employers.push({
      id: newId("e"),
      company,
      jobTitle: g("jobTitle"),
      startDate: g("startDate"),
      endDate: g("current") === "on" ? "present" : g("endDate"),
      contactName: g("contactName"),
      contactTitle: g("contactTitle"),
      contactEmail,
      contactPhone: g("contactPhone"),
    });
  }
  if (employers.length === 0) fieldErrors.employer0 = "Please add at least your most recent employer";

  const file = fd.get("cvFile");
  let cvFile: Candidate["cvFile"];
  let cvText = "";
  if (file instanceof File && file.size > 0) {
    if (file.size > 5 * 1024 * 1024) fieldErrors.cvFile = "CV must be under 5 MB";
    else if (!/\.(pdf|docx?|txt)$/i.test(file.name)) fieldErrors.cvFile = "Please upload a PDF, Word or text file";
    else if (Object.keys(fieldErrors).length === 0) {
      const id = newId("cv");
      const ext = path.extname(file.name).toLowerCase();
      const buf = Buffer.from(await file.arrayBuffer());
      await fs.mkdir(UPLOAD_DIR, { recursive: true });
      await fs.writeFile(path.join(UPLOAD_DIR, id + ext), buf);
      cvFile = { fileName: file.name.slice(0, 150), storedAs: id + ext, size: file.size };
      cvText = (await cvToText(file.name, buf)).slice(0, 60000);
    }
  }

  if (Object.keys(fieldErrors).length) return { error: "Please fix the highlighted fields.", fieldErrors };

  const now = new Date().toISOString();
  const skills = str(fd, "skills", 500).split(",").map((s) => s.trim()).filter(Boolean);
  const candidate: Candidate = {
    id: newId("c"),
    createdAt: now,
    updatedAt: now,
    name,
    email,
    phone: str(fd, "phone", 40),
    country,
    region: str(fd, "region", 80),
    city: str(fd, "city", 80),
    linkedin: str(fd, "linkedin", 200),
    jobSlug,
    source: sourceLabel(str(fd, "source", 40)),
    stage: "applied",
    seen: false,
    currentTitle: employers[0]?.jobTitle ?? "",
    yearsExperience: Number(str(fd, "yearsExperience", 3)) || 0,
    preferences: {
      expectedSalary: str(fd, "expectedSalary", 60),
      currency: str(fd, "currency", 5) || "USD",
      workMode: (str(fd, "workMode", 20) || "Any") as Candidate["preferences"]["workMode"],
      employmentType: (str(fd, "employmentType", 20) || "Full-time") as Candidate["preferences"]["employmentType"],
      preferredLocation: str(fd, "preferredLocation", 120),
      noticePeriod: str(fd, "noticePeriod", 40),
      willingToRelocate: fd.get("willingToRelocate") === "on",
    },
    previousEmployers: employers,
    referenceConsent: true,
    cv: {
      summary: str(fd, "summary", 2000),
      experience: employers.map((e) => ({
        company: e.company,
        title: e.jobTitle,
        period: `${e.startDate || "?"} – ${e.endDate || "?"}`,
        bullets: [],
      })),
      education: str(fd, "education", 1000).split("\n").map((s) => s.trim()).filter(Boolean),
      skills,
    },
    cvFile,
    cvText: cvText || undefined,
    stageHistory: [{ stage: "applied", at: now }],
    notes: [],
  };

  await updateDb((d) => {
    d.candidates.unshift(candidate);
  });

  // After the candidate sees "thank you": acknowledgement email + summary for HR.
  after(async () => {
    const d = await readDb();
    const job = d.jobs.find((j) => j.slug === jobSlug);
    if (d.settings.autoAcknowledge) {
      const tpl = d.templates.find((t) => t.id === "tpl-received");
      if (tpl) {
        const r = renderTemplate(tpl, candidate, job, undefined, brand());
        await deliverEmail({
          candidateId: candidate.id, audience: "candidate", toEmail: email, toName: name,
          subject: r.subject, body: r.body, templateName: tpl.name, kind: "auto",
        }).catch(() => undefined);
      }
    }
    await writeSummary(candidate.id).catch(() => undefined);
  });

  revalidatePath("/dashboard");
  redirect(`/apply/thanks?name=${encodeURIComponent(name.split(" ")[0])}`);
}

/* ---------------------------- Candidates ---------------------------- */

export type StageMoveResult = {
  rule?: { templateId: string; mode: "ask" | "auto" };
  autoMessage?: string;
};

export async function moveStage(candidateId: string, stage: Stage): Promise<StageMoveResult> {
  await requireHr();
  if (!STAGES.includes(stage)) throw new Error("Bad stage");
  const changed = await updateDb((db) => {
    const c = db.candidates.find((x) => x.id === candidateId);
    if (!c) throw new Error("Candidate not found");
    const was = c.stage;
    if (was !== stage) {
      c.notes.unshift({ id: newId("n"), at: new Date().toISOString(), text: `Moved to ${STAGE_LABELS[stage]}` });
      c.stageHistory.push({ stage, at: new Date().toISOString() });
    }
    c.stage = stage;
    c.seen = true;
    c.updatedAt = new Date().toISOString();
    return was !== stage;
  });
  revalidatePath("/dashboard");
  revalidatePath(`/candidates/${candidateId}`);
  if (!changed) return {};

  const db = await readDb();
  const rule = db.settings.stageRules[stage];
  if (!rule || rule.mode === "off" || !db.templates.some((t) => t.id === rule.templateId)) return {};
  if (rule.mode === "ask") return { rule: { templateId: rule.templateId, mode: "ask" } };

  // Fully automatic
  const draft = await draftFor(candidateId, rule.templateId);
  if (!draft) return {};
  const log = await deliverEmail({
    candidateId, audience: "candidate", toEmail: draft.toEmail, toName: draft.toName,
    subject: draft.subject, body: draft.body, templateName: draft.templateName, kind: "auto",
  }).catch((e: Error) => e);
  return {
    rule: { templateId: rule.templateId, mode: "auto" },
    autoMessage: log instanceof Error ? `Automatic email failed: ${log.message}` : `Automatic "${draft.templateName}" email: ${statusMessage(log)}`,
  };
}

export async function markSeen(candidateId: string) {
  await requireHr();
  await updateDb((db) => {
    const c = db.candidates.find((x) => x.id === candidateId);
    if (c && !c.seen) c.seen = true;
  });
}

export async function addNote(candidateId: string, text: string) {
  await requireHr();
  const t = text.trim().slice(0, 2000);
  if (!t) return;
  await updateDb((db) => {
    const c = db.candidates.find((x) => x.id === candidateId);
    if (!c) throw new Error("Candidate not found");
    c.notes.unshift({ id: newId("n"), at: new Date().toISOString(), text: t });
  });
  revalidatePath(`/candidates/${candidateId}`);
}

/* ------------------------------ Email ------------------------------ */

export type Draft = { toEmail: string; toName: string; subject: string; body: string; templateName: string; salaryNote: string };

async function draftFor(candidateId: string, templateId: string, employerId?: string): Promise<Draft | null> {
  const db = await readDb();
  const c = db.candidates.find((x) => x.id === candidateId);
  const tpl = db.templates.find((t) => t.id === templateId);
  if (!c || !tpl) return null;
  const emp = c.previousEmployers.find((e) => e.id === employerId) ?? (tpl.audience === "reference" ? c.previousEmployers[0] : undefined);
  const r = renderTemplate(tpl, c, db.jobs.find((j) => j.slug === c.jobSlug), emp, brand());
  return {
    toEmail: tpl.audience === "reference" ? emp?.contactEmail ?? "" : c.email,
    toName: tpl.audience === "reference" ? emp?.contactName || emp?.company || "" : c.name,
    subject: r.subject,
    body: r.body,
    templateName: tpl.name,
    salaryNote: r.salaryOmitted ? r.salaryReason : "",
  };
}

/** Fill a template for one candidate, for the "send an email?" pop-up after moving a card. */
export async function getDraft(candidateId: string, templateId: string) {
  await requireHr();
  return draftFor(candidateId, templateId);
}

export type SendInput = {
  candidateId: string;
  audience: TemplateAudience;
  employerId?: string;
  toEmail: string;
  toName: string;
  subject: string;
  body: string;
  templateName: string;
  kind?: "manual" | "auto";
};

export async function sendEmail(input: SendInput): Promise<{ ok: boolean; status: EmailLog["status"]; message: string; followUpAt?: string }> {
  await requireHr();
  try {
    const log = await deliverEmail({
      ...input,
      kind: input.kind ?? "manual",
      scheduleFollowUp: input.audience === "reference",
    });
    revalidatePath(`/candidates/${input.candidateId}`);
    revalidatePath("/outbox");
    const followUpAt = (await readDb()).emails.find((e) => e.id === log.id)?.followUp?.dueAt;
    return { ok: log.status !== "failed", status: log.status, message: statusMessage(log), followUpAt };
  } catch (e) {
    return { ok: false, status: "failed", message: e instanceof Error ? e.message : "Could not send" };
  }
}

export type BulkPreview = { candidateId: string; name: string; toEmail: string; subject: string; body: string };

/** Personalise a template (as edited by HR) for each selected candidate. */
export async function previewBulk(candidateIds: string[], subject: string, body: string): Promise<BulkPreview[]> {
  await requireHr();
  const db = await readDb();
  return candidateIds.flatMap((id) => {
    const c = db.candidates.find((x) => x.id === id);
    if (!c) return [];
    const r = renderTemplate({ subject, body }, c, db.jobs.find((j) => j.slug === c.jobSlug), undefined, brand());
    return [{ candidateId: c.id, name: c.name, toEmail: c.email, subject: r.subject, body: r.body }];
  });
}

export async function sendBulk(input: { candidateIds: string[]; subject: string; body: string; templateName: string; moveTo?: Stage }) {
  await requireHr();
  if (input.candidateIds.length > 200) throw new Error("Too many recipients at once (max 200)");
  const previews = await previewBulk(input.candidateIds, input.subject, input.body);
  const results: { name: string; status: EmailLog["status"]; error?: string }[] = [];
  for (const p of previews) {
    try {
      const log = await deliverEmail({
        candidateId: p.candidateId, audience: "candidate", toEmail: p.toEmail, toName: p.name,
        subject: p.subject, body: p.body, templateName: input.templateName, kind: "bulk",
      });
      results.push({ name: p.name, status: log.status, error: log.error });
    } catch (e) {
      results.push({ name: p.name, status: "failed", error: e instanceof Error ? e.message : String(e) });
    }
  }
  if (input.moveTo && STAGES.includes(input.moveTo)) {
    const to = input.moveTo;
    await updateDb((db) => {
      for (const id of input.candidateIds) {
        const c = db.candidates.find((x) => x.id === id);
        if (c && c.stage !== to) {
          c.stage = to;
          c.stageHistory.push({ stage: to, at: new Date().toISOString() });
          c.notes.unshift({ id: newId("n"), at: new Date().toISOString(), text: `Moved to ${STAGE_LABELS[to]} (group action)` });
        }
      }
    });
  }
  revalidatePath("/dashboard");
  revalidatePath("/outbox");
  return results;
}

/* --------------------------- Replies & follow-ups --------------------------- */

export async function runAutomationsNow(forceInbox = false): Promise<AutomationResult> {
  await requireHr();
  const r = await runAutomations({ forceInbox });
  if (r.followUpsSent || r.repliesFound) {
    revalidatePath("/dashboard");
    revalidatePath("/outbox");
  }
  return r;
}

export async function simulateReply(logId: string) {
  await requireHr();
  const ok = await simulateReplyTo(logId);
  const db = await readDb();
  const cid = db.emails.find((e) => e.id === logId)?.candidateId;
  if (cid) revalidatePath(`/candidates/${cid}`);
  return ok;
}

export async function markRepliesRead(candidateId: string) {
  await requireHr();
  await updateDb((db) => {
    for (const i of db.inbound) if (i.candidateId === candidateId) i.read = true;
  });
}

export async function cancelFollowUp(logId: string) {
  await requireHr();
  const cid = await updateDb((db) => {
    const e = db.emails.find((x) => x.id === logId);
    if (e?.followUp?.status === "scheduled") e.followUp = { ...e.followUp, status: "cancelled", reason: "Cancelled by HR" };
    return e?.candidateId;
  });
  if (cid) revalidatePath(`/candidates/${cid}`);
}

export async function sendFollowUpNow(logId: string) {
  await requireHr();
  const cid = await updateDb((db) => {
    const e = db.emails.find((x) => x.id === logId);
    if (e?.followUp?.status === "scheduled") e.followUp.dueAt = new Date().toISOString();
    return e?.candidateId;
  });
  await runAutomations();
  if (cid) revalidatePath(`/candidates/${cid}`);
}

/* ------------------------------ Interviews ------------------------------ */

export type BookingDraftInput = {
  candidateId: string;
  slots: string[];
  durationMins: number;
  mode: Booking["mode"];
  location: string;
  interviewers: string;
};

/** Create a pending booking and return the invitation email for HR to check. */
export async function createBooking(input: BookingDraftInput) {
  await requireHr();
  const slots = [...new Set(input.slots)].filter((s) => !Number.isNaN(Date.parse(s)) && Date.parse(s) > Date.now()).sort();
  if (slots.length === 0) throw new Error("Add at least one future time slot");
  const db = await readDb();
  const c = db.candidates.find((x) => x.id === input.candidateId);
  if (!c) throw new Error("Candidate not found");
  const job = db.jobs.find((j) => j.slug === c.jobSlug);

  const booking: Booking = {
    id: newId("b"),
    token: newId("") + Math.random().toString(36).slice(2, 10),
    candidateId: c.id,
    createdAt: new Date().toISOString(),
    slots,
    durationMins: Math.min(Math.max(Number(input.durationMins) || 45, 10), 240),
    mode: input.mode,
    location: input.location.trim().slice(0, 300),
    interviewers: input.interviewers.trim().slice(0, 200),
    timezoneLabel: APP_TIMEZONE,
    status: "pending",
  };
  await updateDb((d) => {
    d.bookings.unshift(booking);
  });

  const link = `${await baseUrl()}/book/${booking.token}`;
  const first = c.name.split(/\s+/)[0];
  const subject = `Interview for ${job?.title ?? "the role"}: please pick a time`;
  const body = `Hi ${first},

We'd love to invite you to an interview for the ${job?.title ?? ""} role at ${COMPANY_NAME}.

Format: ${booking.mode}, about ${booking.durationMins} minutes${booking.interviewers ? `, with ${booking.interviewers}` : ""}.

Please choose the time that suits you best using this link:
${link}

The times we have available are:
${slots.map((s) => `• ${fmtSlot(s)}`).join("\n")}

Once you pick a slot you'll get a calendar invite straight away.

Looking forward to speaking with you,
${HR_NAME}
${COMPANY_NAME}`;
  revalidatePath(`/candidates/${c.id}`);
  return { bookingId: booking.id, link, toEmail: c.email, toName: c.name, subject, body };
}

export async function sendBookingInvite(bookingId: string, subject: string, body: string) {
  await requireHr();
  const db = await readDb();
  const b = db.bookings.find((x) => x.id === bookingId);
  if (!b) throw new Error("Booking not found");
  const c = db.candidates.find((x) => x.id === b.candidateId)!;
  const log = await deliverEmail({
    candidateId: c.id, audience: "candidate", toEmail: c.email, toName: c.name,
    subject, body, templateName: "Interview booking link", kind: "booking",
  });
  revalidatePath(`/candidates/${c.id}`);
  return { ok: log.status !== "failed", message: statusMessage(log) };
}

export async function cancelBooking(bookingId: string) {
  await requireHr();
  const cid = await updateDb((db) => {
    const b = db.bookings.find((x) => x.id === bookingId);
    if (b) b.status = "cancelled";
    return b?.candidateId;
  });
  if (cid) revalidatePath(`/candidates/${cid}`);
}

/** Public: the candidate picks a slot from their booking link. */
export async function bookSlot(token: string, slot: string): Promise<{ ok: boolean; error?: string }> {
  const result = await updateDb((db) => {
    const b = db.bookings.find((x) => x.token === token);
    if (!b || b.status === "cancelled") return { ok: false as const, error: "This booking link is no longer valid." };
    if (b.status === "booked") return { ok: false as const, error: "A time has already been booked with this link." };
    if (!b.slots.includes(slot) || Date.parse(slot) < Date.now()) return { ok: false as const, error: "That time is no longer available." };
    b.status = "booked";
    b.chosenSlot = slot;
    b.bookedAt = new Date().toISOString();
    const c = db.candidates.find((x) => x.id === b.candidateId);
    if (c) {
      c.notes.unshift({ id: newId("n"), at: b.bookedAt, text: `Interview booked by candidate for ${fmtSlot(slot)}` });
      if (["applied", "screening"].includes(c.stage)) {
        c.stage = "interview";
        c.stageHistory.push({ stage: "interview", at: b.bookedAt });
      }
    }
    return { ok: true as const, booking: { ...b } };
  });
  if (!result.ok) return result;

  // Confirmation + calendar invite (after the response so the page stays fast)
  after(async () => {
    const db = await readDb();
    const b = result.booking;
    const c = db.candidates.find((x) => x.id === b.candidateId);
    if (!c) return;
    const job = db.jobs.find((j) => j.slug === c.jobSlug);
    const title = `Interview: ${c.name} – ${job?.title ?? ""} (${COMPANY_NAME})`;
    const description = `${b.mode} interview for ${job?.title ?? "the role"}.${b.interviewers ? ` With ${b.interviewers}.` : ""}${b.location ? `\n${b.location}` : ""}`;
    const ics = buildIcs({
      uid: `${b.id}@hr-pipeline.local`, start: slot, durationMins: b.durationMins, title, description,
      location: b.location, organizerEmail: gmailAddress() || undefined, attendeeEmail: c.email, attendeeName: c.name,
    });
    const gcal = googleCalendarLink({ start: slot, durationMins: b.durationMins, title, description, location: b.location });
    const attachments = [{ filename: "interview.ics", content: ics, contentType: "text/calendar; method=REQUEST; charset=UTF-8" }];
    await deliverEmail({
      candidateId: c.id, audience: "candidate", toEmail: c.email, toName: c.name,
      subject: `Confirmed: your interview on ${fmtSlot(slot)}`,
      body: `Hi ${c.name.split(/\s+/)[0]},\n\nThanks for booking. Your interview is confirmed:\n\nWhen: ${fmtSlot(slot)} (${b.durationMins} minutes)\nFormat: ${b.mode}\n${b.location ? `Where / link: ${b.location}\n` : ""}${b.interviewers ? `With: ${b.interviewers}\n` : ""}\nA calendar invite is attached. You can also add it to Google Calendar here:\n${gcal}\n\nSee you then,\n${HR_NAME}\n${COMPANY_NAME}`,
      templateName: "Interview confirmation", kind: "booking", attachments,
    }).catch(() => undefined);
    if (gmailConfigured()) {
      await deliverEmail({
        candidateId: c.id, audience: "candidate", toEmail: gmailAddress(), toName: "HR team",
        subject: `Interview booked: ${c.name}, ${fmtSlot(slot)}`,
        body: `${c.name} booked their ${job?.title ?? ""} interview for ${fmtSlot(slot)}.\n\nAdd it to your calendar: ${gcal}`,
        templateName: "Booking notification (to HR)", kind: "booking", attachments, quiet: true,
      }).catch(() => undefined);
    }
  });
  revalidatePath(`/candidates/${result.booking.candidateId}`);
  return { ok: true };
}

/* ------------------------------ AI summary ------------------------------ */

async function writeSummary(candidateId: string) {
  const db = await readDb();
  const c = db.candidates.find((x) => x.id === candidateId);
  if (!c) throw new Error("Candidate not found");
  const job = db.jobs.find((j) => j.slug === c.jobSlug);
  let text: string;
  let source: "ai" | "basic" = "basic";
  if (aiConfigured()) {
    text = await summarizeWithAi(c, job);
    source = "ai";
  } else {
    text = summarizeBasic(c, job);
  }
  await updateDb((d) => {
    const x = d.candidates.find((y) => y.id === candidateId);
    if (x) x.aiSummary = { text, source, generatedAt: new Date().toISOString() };
  });
}

export async function generateSummary(candidateId: string): Promise<{ ok: boolean; error?: string }> {
  await requireHr();
  try {
    await writeSummary(candidateId);
    revalidatePath(`/candidates/${candidateId}`);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Could not create summary" };
  }
}

/* ---------------------------- Templates ---------------------------- */

export async function saveTemplate(t: Pick<EmailTemplate, "id" | "name" | "audience" | "subject" | "body">) {
  await requireHr();
  const name = t.name.trim().slice(0, 120);
  if (!name || !t.subject.trim() || !t.body.trim()) throw new Error("Name, subject and body are required");
  const audience: TemplateAudience = t.audience === "reference" ? "reference" : "candidate";
  const id = await updateDb((db) => {
    const existing = db.templates.find((x) => x.id === t.id);
    if (existing) {
      Object.assign(existing, { name, audience, subject: t.subject.slice(0, 300), body: t.body.slice(0, 20000) });
      return existing.id;
    }
    const nt: EmailTemplate = {
      id: newId("tpl-"),
      name,
      audience,
      subject: t.subject.slice(0, 300),
      body: t.body.slice(0, 20000),
      builtIn: false,
    };
    db.templates.push(nt);
    return nt.id;
  });
  revalidatePath("/templates");
  return id;
}

export async function deleteTemplate(id: string) {
  await requireHr();
  await updateDb((db) => {
    db.templates = db.templates.filter((t) => t.id !== id);
  });
  revalidatePath("/templates");
}

/* ------------------------------ Settings ------------------------------ */

export async function saveSettings(s: Pick<Settings, "followUpEnabled" | "followUpDays" | "autoAcknowledge" | "stageRules">) {
  await requireHr();
  await updateDb((db) => {
    db.settings.followUpEnabled = Boolean(s.followUpEnabled);
    db.settings.followUpDays = Math.min(Math.max(Number(s.followUpDays) || 3, 0.01), 30);
    db.settings.autoAcknowledge = Boolean(s.autoAcknowledge);
    const rules: Settings["stageRules"] = {};
    for (const st of STAGES) {
      const r = s.stageRules[st];
      if (r && ["off", "ask", "auto"].includes(r.mode) && db.templates.some((t) => t.id === r.templateId)) rules[st] = { templateId: r.templateId, mode: r.mode };
    }
    db.settings.stageRules = rules;
  });
  revalidatePath("/settings");
}

/* ------------------------------ Jobs ------------------------------ */

export async function toggleJob(slug: string) {
  await requireHr();
  await updateDb((db) => {
    const j = db.jobs.find((x) => x.slug === slug);
    if (j) j.open = !j.open;
  });
  revalidatePath("/jobs");
}

export async function addJob(_: unknown, fd: FormData) {
  await requireHr();
  const title = str(fd, "title", 100);
  if (!title) return { error: "Job title is required" };
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const res = await updateDb((db) => {
    if (db.jobs.some((j) => j.slug === slug)) return { error: "A job with that title already exists" };
    db.jobs.push({
      slug,
      title,
      department: str(fd, "department", 60) || "General",
      location: str(fd, "location", 60) || "On-site",
      open: true,
    });
    return null;
  });
  revalidatePath("/jobs");
  return res ?? { ok: true };
}

/* ------------------------------ Demo ------------------------------ */

export async function resetDemo() {
  await requireHr();
  await resetDb();
  revalidatePath("/", "layout");
  redirect("/dashboard");
}
