import Link from "next/link";
import { notFound } from "next/navigation";
import { readDb, updateDb } from "@/lib/db";
import { countryName, salaryHistoryRule } from "@/lib/salaryRules";
import { COMPANY_NAME, HR_NAME, fmtMonth } from "@/lib/templates";
import { gmailAddress, gmailConfigured } from "@/lib/mailer";
import { STAGE_LABELS } from "@/lib/types";
import Composer from "./Composer";
import { NoteBox, StageSelect } from "./StageAndNotes";
import { AiSummaryCard, CancelBookingButton, EmailActions, ScheduleInterview } from "./Extras";
import { aiConfigured } from "@/lib/ai";
import { googleCalendarLink } from "@/lib/calendar";

function fmtDate(iso: string) {
  return new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-1.5 text-sm">
      <span className="text-slate-500">{label}</span>
      <span className="text-right font-medium">{value || "—"}</span>
    </div>
  );
}

const STATUS_STYLE = {
  sent: "bg-emerald-50 text-emerald-700",
  simulated: "bg-sky-50 text-sky-700",
  failed: "bg-rose-50 text-rose-700",
} as const;

export default async function CandidatePage({ params, searchParams }: PageProps<"/candidates/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  const db = await readDb();
  const c = db.candidates.find((x) => x.id === id);
  if (!c) notFound();

  const unreadIds = new Set(db.inbound.filter((i) => i.candidateId === id && !i.read).map((i) => i.id));
  if (!c.seen || unreadIds.size) {
    await updateDb((d) => {
      const x = d.candidates.find((y) => y.id === id);
      if (x) x.seen = true;
      for (const i of d.inbound) if (i.candidateId === id) i.read = true;
    });
  }

  const job = db.jobs.find((j) => j.slug === c.jobSlug);
  const emails = db.emails.filter((e) => e.candidateId === c.id);
  const replies = db.inbound.filter((i) => i.candidateId === c.id);
  const thread = [
    ...emails.map((e) => ({ kind: "out" as const, at: e.sentAt, e })),
    ...replies.map((r) => ({ kind: "in" as const, at: r.receivedAt, r })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  const bookings = db.bookings.filter((b) => b.candidateId === c.id && b.status !== "cancelled");
  const tz = process.env.APP_TIMEZONE || "Europe/London";
  const fmtSlot = (s: string) =>
    new Date(s).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: tz, timeZoneName: "short" });
  const rule = salaryHistoryRule(c.country, c.region);
  const p = c.preferences;
  const initialTo = typeof sp.to === "string" ? sp.to : undefined;

  return (
    <main className="mx-auto w-full max-w-[1400px] flex-1 px-6 py-6">
      <Link href="/dashboard" className="text-sm text-slate-500 hover:text-slate-800">← Back to pipeline</Link>

      <div className="mt-3 mb-6 flex flex-wrap items-center gap-4">
        <div className="flex h-14 w-14 items-center justify-center rounded-full bg-indigo-100 text-lg font-bold text-indigo-700">
          {c.name.split(/\s+/).map((s) => s[0]).slice(0, 2).join("")}
        </div>
        <div className="flex-1">
          <h1 className="text-2xl font-bold">{c.name}</h1>
          <p className="text-sm text-slate-500">
            Applied for <strong className="text-slate-700">{job?.title ?? c.jobSlug}</strong> · {fmtDate(c.createdAt)} · via {c.source}
          </p>
        </div>
        <div className="flex items-center gap-2 text-sm">
          <span className="text-slate-500">Stage:</span>
          <StageSelect key={c.stage} id={c.id} name={c.name} stage={c.stage} />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_480px]">
        {/* ---------- Left: profile ---------- */}
        <div className="space-y-6">
          <AiSummaryCard candidateId={c.id} summary={c.aiSummary} aiOn={aiConfigured()} />

          <section className="card p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="font-semibold">Interviews</h2>
              <ScheduleInterview candidateId={c.id} candidateName={c.name} />
            </div>
            {bookings.length === 0 && <p className="text-sm text-slate-500">No interviews scheduled yet.</p>}
            <div className="space-y-2">
              {bookings.map((b) => (
                <div key={b.id} className="rounded-lg border border-slate-200 p-3 text-sm">
                  {b.status === "booked" && b.chosenSlot ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="chip bg-emerald-50 text-emerald-700">✓ Booked</span>
                      <strong>{fmtSlot(b.chosenSlot)}</strong>
                      <span className="text-slate-500">· {b.durationMins} min · {b.mode}</span>
                      <a
                        className="ml-auto text-xs text-indigo-600 hover:underline"
                        target="_blank"
                        rel="noreferrer"
                        href={googleCalendarLink({
                          start: b.chosenSlot,
                          durationMins: b.durationMins,
                          title: `Interview: ${c.name} – ${job?.title ?? ""}`,
                          description: `${b.mode} interview. ${b.interviewers ? `With ${b.interviewers}.` : ""}`,
                          location: b.location,
                        })}
                      >
                        + Add to my Google Calendar
                      </a>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="chip bg-amber-50 text-amber-800">Waiting for candidate to pick</span>
                      <span className="text-slate-600">{b.slots.length} times offered: {b.slots.map(fmtSlot).join(" · ")}</span>
                    </div>
                  )}
                  <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                    {b.location && <span>📍 {b.location}</span>}
                    {b.interviewers && <span>👥 {b.interviewers}</span>}
                    <a className="text-indigo-600 hover:underline" href={`/book/${b.token}`} target="_blank" rel="noreferrer">Candidate's booking page ↗</a>
                    <span className="ml-auto"><CancelBookingButton bookingId={b.id} /></span>
                  </div>
                </div>
              ))}
            </div>
          </section>
          <div className="grid gap-6 md:grid-cols-2">
            <section className="card p-5">
              <h2 className="mb-2 font-semibold">Contact details</h2>
              <Row label="Email" value={<a className="text-indigo-600" href={`mailto:${c.email}`}>{c.email}</a>} />
              <Row label="Phone" value={c.phone} />
              <Row label="Location" value={[c.city, c.region, countryName(c.country)].filter(Boolean).join(", ")} />
              <Row label="LinkedIn" value={c.linkedin} />
              <Row label="Current title" value={c.currentTitle} />
              <Row label="Experience" value={c.yearsExperience ? `${c.yearsExperience} years` : ""} />
            </section>
            <section className="card p-5">
              <h2 className="mb-2 font-semibold">Preferences</h2>
              <Row label="Expected salary" value={p.expectedSalary ? `${p.currency} ${p.expectedSalary}` : ""} />
              <Row label="Work mode" value={p.workMode} />
              <Row label="Employment type" value={p.employmentType} />
              <Row label="Preferred location" value={p.preferredLocation} />
              <Row label="Notice period" value={p.noticePeriod} />
              <Row label="Willing to relocate" value={p.willingToRelocate ? "Yes" : "No"} />
            </section>
          </div>

          <section className="card p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-semibold">Previous employers & reference contacts</h2>
              <div className="flex gap-2">
                <span className={`chip ${c.referenceConsent ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>
                  {c.referenceConsent ? "✓ Consent to contact referees" : "No reference consent"}
                </span>
                <span className={`chip ${rule.allowed ? "bg-slate-100 text-slate-600" : "bg-amber-50 text-amber-800"}`} title={rule.reason}>
                  {rule.allowed ? "Salary history may be asked" : "Salary-history ban applies"}
                </span>
              </div>
            </div>
            <div className="space-y-3">
              {c.previousEmployers.map((e) => (
                <div key={e.id} className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-slate-200 p-4">
                  <div>
                    <div className="font-semibold">{e.company}</div>
                    <div className="text-sm text-slate-600">{e.jobTitle} · {fmtMonth(e.startDate)} – {fmtMonth(e.endDate)}</div>
                    <div className="mt-2 text-sm">
                      <span className="text-slate-500">Contact: </span>
                      <span className="font-medium">{e.contactName || "—"}</span>
                      {e.contactTitle && <span className="text-slate-500">, {e.contactTitle}</span>}
                    </div>
                    <div className="text-sm text-slate-600">{e.contactEmail || "no email"}{e.contactPhone ? ` · ${e.contactPhone}` : ""}</div>
                  </div>
                  <Link href={`/candidates/${c.id}?to=${e.id}#compose`} scroll={false} className="btn-secondary">
                    ✉ Email this company
                  </Link>
                </div>
              ))}
            </div>
          </section>

          <section className="card p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-semibold">CV</h2>
              {c.cvFile && (
                <a href={`/api/cv/${c.id}`} className="btn-secondary">📄 Download {c.cvFile.fileName}</a>
              )}
            </div>
            {c.cv.summary && <p className="mb-4 text-sm leading-relaxed text-slate-700">{c.cv.summary}</p>}
            {c.cv.experience.length > 0 && (
              <div className="mb-4">
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Experience</h3>
                <div className="space-y-3">
                  {c.cv.experience.map((x, i) => (
                    <div key={i}>
                      <div className="text-sm font-semibold">{x.title} · {x.company}</div>
                      <div className="text-xs text-slate-500">{x.period}</div>
                      {x.bullets.length > 0 && (
                        <ul className="mt-1 list-disc pl-5 text-sm text-slate-700">
                          {x.bullets.map((b, j) => <li key={j}>{b}</li>)}
                        </ul>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
            {c.cv.education.length > 0 && (
              <div className="mb-4">
                <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Education</h3>
                <ul className="text-sm text-slate-700">{c.cv.education.map((e, i) => <li key={i}>{e}</li>)}</ul>
              </div>
            )}
            {c.cv.skills.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {c.cv.skills.map((s) => <span key={s} className="chip bg-slate-100 text-slate-700">{s}</span>)}
              </div>
            )}
          </section>

          <section className="card p-5">
            <h2 className="mb-3 font-semibold">
              Conversation <span className="font-normal text-slate-500">({emails.length} sent · {replies.length} repl{replies.length === 1 ? "y" : "ies"})</span>
            </h2>
            {thread.length === 0 && <p className="text-sm text-slate-500">No emails yet. Use the panel on the right to send one.</p>}
            <div className="space-y-2">
              {thread.map((t) =>
                t.kind === "in" ? (
                  <div
                    key={t.r.id}
                    className={`rounded-lg border p-3 text-sm ${unreadIds.has(t.r.id) ? "border-rose-300 bg-rose-50" : "border-emerald-200 bg-emerald-50/60"}`}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="chip bg-emerald-600 text-white">↩ Reply</span>
                      {unreadIds.has(t.r.id) && <span className="chip bg-rose-500 text-white">New</span>}
                      <span className="font-medium">{t.r.fromName}{t.r.company ? ` (${t.r.company})` : ""}</span>
                      {t.r.simulated && <span className="chip bg-slate-100 text-slate-500">simulated</span>}
                      <span className="ml-auto text-xs text-slate-500">{fmtDate(t.r.receivedAt)}</span>
                    </div>
                    <div className="mt-1 text-xs text-slate-500">{t.r.subject}</div>
                    <pre className="mt-2 whitespace-pre-wrap font-sans text-slate-800">{t.r.body}</pre>
                  </div>
                ) : (
                  <details key={t.e.id} className="rounded-lg border border-slate-200 p-3 text-sm">
                    <summary className="flex cursor-pointer flex-wrap items-center gap-2">
                      <span className={`chip ${STATUS_STYLE[t.e.status]}`}>{t.e.status}</span>
                      {t.e.kind && t.e.kind !== "manual" && <span className="chip bg-violet-50 text-violet-700">{t.e.kind === "followup" ? "auto follow-up" : t.e.kind}</span>}
                      <span className="font-medium">{t.e.subject}</span>
                      <span className="ml-auto text-xs text-slate-500">
                        to {t.e.toName}{t.e.company ? ` (${t.e.company})` : ""} · {fmtDate(t.e.sentAt)}
                      </span>
                    </summary>
                    <div className="mt-2 text-xs text-slate-500">To: {t.e.toEmail} · Template: {t.e.templateName}</div>
                    {t.e.error && <div className="mt-1 text-xs text-rose-600">{t.e.error}</div>}
                    <pre className="mt-2 whitespace-pre-wrap font-sans text-slate-700">{t.e.body}</pre>
                    <EmailActions
                      logId={t.e.id}
                      followUp={t.e.followUp}
                      canSimulate={t.e.status !== "sent" && !t.e.repliedAt && t.e.toName !== "HR team"}
                    />
                  </details>
                ),
              )}
            </div>
          </section>

          <section className="card p-5">
            <h2 className="mb-3 font-semibold">Notes & activity</h2>
            <NoteBox id={c.id} />
            <ul className="mt-4 space-y-2">
              {c.notes.map((n) => (
                <li key={n.id} className="border-l-2 border-indigo-200 pl-3 text-sm">
                  <div className="text-slate-700">{n.text}</div>
                  <div className="text-xs text-slate-400">{fmtDate(n.at)}</div>
                </li>
              ))}
            </ul>
          </section>
        </div>

        {/* ---------- Right: composer ---------- */}
        <div className="lg:sticky lg:top-20 lg:self-start">
          <Composer
            key={initialTo ?? "candidate"}
            candidate={c}
            job={job}
            templates={db.templates}
            brand={{ companyName: COMPANY_NAME, hrName: HR_NAME }}
            gmail={{ connected: gmailConfigured(), address: gmailAddress() }}
            initialTo={initialTo}
          />
          <p className="mt-2 text-center text-xs text-slate-400">Currently in stage: {STAGE_LABELS[c.stage]}</p>
        </div>
      </div>
    </main>
  );
}
