"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  cancelBooking,
  cancelFollowUp,
  createBooking,
  generateSummary,
  sendBookingInvite,
  sendFollowUpNow,
  simulateReply,
} from "@/app/actions";
import type { Booking } from "@/lib/types";
import { nowMs } from "@/lib/time";

/* ------------------------------ AI summary ------------------------------ */

function Bolded({ line }: { line: string }) {
  const m = line.match(/^\*\*(.+?)\*\*\s*(.*)$/);
  if (!m) return <>{line.replace(/\*\*/g, "")}</>;
  return (
    <>
      <span className="font-semibold text-slate-900">{m[1]}</span> {m[2].replace(/\*\*/g, "")}
    </>
  );
}

export function AiSummaryCard({
  candidateId,
  summary,
  aiOn,
}: {
  candidateId: string;
  summary?: { text: string; generatedAt: string; source: "ai" | "basic" };
  aiOn: boolean;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const router = useRouter();
  const run = () =>
    start(async () => {
      setError("");
      const r = await generateSummary(candidateId);
      if (!r.ok) setError(r.error ?? "Failed");
      router.refresh();
    });

  return (
    <section className="card border-indigo-200 bg-gradient-to-br from-indigo-50 to-white p-5">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-semibold">
          ✨ {summary?.source === "ai" ? "AI summary" : "Quick summary"}
          {summary && <span className="text-xs font-normal text-slate-400">{new Date(summary.generatedAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span>}
        </h2>
        <button className="btn-secondary px-3 py-1.5 text-xs" disabled={pending} onClick={run}>
          {pending ? "Writing…" : summary ? "↻ Refresh" : "Create summary"}
        </button>
      </div>
      {summary ? (
        <ul className="space-y-1.5 text-sm leading-relaxed text-slate-700">
          {summary.text.split("\n").filter((l) => l.trim()).map((l, i) => (
            <li key={i}><Bolded line={l.trim()} /></li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-slate-500">No summary yet.</p>
      )}
      {!aiOn && (
        <p className="mt-2 text-xs text-slate-500">AI is off, so this is a simple summary built from the form. Add an Anthropic API key for a proper AI summary.</p>
      )}
      {summary?.source === "ai" && <p className="mt-2 text-[11px] text-slate-400">Written by AI from the application. Check the facts before deciding.</p>}
      {error && <p className="mt-2 text-xs text-rose-600">{error}</p>}
    </section>
  );
}

/* ----------------------- Email follow-up / reply buttons ----------------------- */

export function EmailActions({
  logId,
  followUp,
  canSimulate,
}: {
  logId: string;
  followUp?: { status: string; dueAt: string; reason?: string };
  canSimulate: boolean;
}) {
  const [pending, start] = useTransition();
  const router = useRouter();
  const act = (fn: () => Promise<unknown>) =>
    start(async () => {
      await fn();
      router.refresh();
    });
  const due = followUp ? new Date(followUp.dueAt) : null;
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
      {followUp?.status === "scheduled" && due && (
        <>
          <span className="chip bg-amber-50 text-amber-800">
            ⏰ Auto follow-up {due.getTime() < nowMs() ? "due now" : `on ${due.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}`} if no reply
          </span>
          <button className="text-indigo-600 hover:underline" disabled={pending} onClick={() => act(() => sendFollowUpNow(logId))}>Send follow-up now</button>
          <button className="text-slate-500 hover:underline" disabled={pending} onClick={() => act(() => cancelFollowUp(logId))}>Cancel follow-up</button>
        </>
      )}
      {followUp?.status === "sent" && <span className="chip bg-slate-100 text-slate-600">Follow-up sent</span>}
      {followUp?.status === "cancelled" && <span className="chip bg-slate-100 text-slate-500">Follow-up cancelled: {followUp.reason}</span>}
      {canSimulate && (
        <button
          className="ml-auto rounded border border-dashed border-slate-300 px-2 py-0.5 text-slate-500 hover:bg-slate-50"
          title="Demo only: pretend this person replied, to see how replies show up"
          disabled={pending}
          onClick={() => act(() => simulateReply(logId))}
        >
          🧪 Simulate a reply
        </button>
      )}
    </div>
  );
}

/* ------------------------------ Interviews ------------------------------ */

function toLocalInput(d: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function defaultSlots() {
  const out: string[] = [];
  const d = new Date();
  d.setMinutes(0, 0, 0);
  for (let day = 1; out.length < 3 && day < 10; day++) {
    const x = new Date(d.getTime() + day * 86400000);
    if (x.getDay() === 0 || x.getDay() === 6) continue;
    x.setHours(out.length === 1 ? 14 : 10);
    out.push(toLocalInput(x));
  }
  return out;
}

export function ScheduleInterview({ candidateId, candidateName }: { candidateId: string; candidateName: string }) {
  const [open, setOpen] = useState(false);
  const [slots, setSlots] = useState<string[]>(defaultSlots);
  const [duration, setDuration] = useState(45);
  const [mode, setMode] = useState<Booking["mode"]>("Video call");
  const [location, setLocation] = useState("");
  const [interviewers, setInterviewers] = useState("");
  const [draft, setDraft] = useState<{ bookingId: string; link: string; toEmail: string; subject: string; body: string } | null>(null);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;

  function close() {
    setOpen(false);
    setDraft(null);
    setMsg("");
    setError("");
    setSlots(defaultSlots());
  }

  function prepare() {
    setError("");
    start(async () => {
      try {
        const d = await createBooking({
          candidateId,
          slots: slots.filter(Boolean).map((s) => new Date(s).toISOString()),
          durationMins: duration,
          mode,
          location,
          interviewers,
        });
        setDraft(d);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not create booking");
      }
    });
  }

  function send() {
    if (!draft) return;
    start(async () => {
      const r = await sendBookingInvite(draft.bookingId, draft.subject, draft.body);
      setMsg(r.message);
      router.refresh();
    });
  }

  return (
    <>
      <button className="btn-primary" onClick={() => setOpen(true)}>📅 Schedule interview</button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="card flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-3">
              <div>
                <h2 className="font-semibold">Schedule an interview with {candidateName}</h2>
                <p className="text-xs text-slate-500">Offer a few times. They pick one from a link and both of you get a calendar invite.</p>
              </div>
              <button className="text-slate-400 hover:text-slate-700" onClick={close}>✕</button>
            </div>
            <div className="flex-1 space-y-4 overflow-auto p-5">
              {!draft ? (
                <>
                  <div>
                    <label className="label">Times you're free <span className="font-normal text-slate-400">(your time zone: {tz})</span></label>
                    <div className="space-y-2">
                      {slots.map((s, i) => (
                        <div key={i} className="flex gap-2">
                          <input type="datetime-local" className="input" value={s} onChange={(e) => setSlots((xs) => xs.map((x, j) => (j === i ? e.target.value : x)))} />
                          <button className="btn-secondary px-3" onClick={() => setSlots((xs) => xs.filter((_, j) => j !== i))} disabled={slots.length === 1}>✕</button>
                        </div>
                      ))}
                      {slots.length < 6 && (
                        <button className="text-sm text-indigo-600 hover:underline" onClick={() => setSlots((xs) => [...xs, ""])}>+ Add another time</button>
                      )}
                    </div>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="label">Length</label>
                      <select className="input" value={duration} onChange={(e) => setDuration(Number(e.target.value))}>
                        {[20, 30, 45, 60, 90].map((m) => <option key={m} value={m}>{m} minutes</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="label">Format</label>
                      <select className="input" value={mode} onChange={(e) => setMode(e.target.value as Booking["mode"])}>
                        <option>Video call</option><option>Phone</option><option>In person</option>
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="label">{mode === "In person" ? "Address" : mode === "Phone" ? "Who calls whom / number" : "Meeting link (Google Meet / Zoom / Teams)"}</label>
                      <input className="input" value={location} onChange={(e) => setLocation(e.target.value)} placeholder={mode === "Video call" ? "https://meet.google.com/…" : ""} />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="label">Interviewers</label>
                      <input className="input" value={interviewers} onChange={(e) => setInterviewers(e.target.value)} placeholder="e.g. Sam (Hiring Manager), Alex (Team Lead)" />
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <p className="rounded-lg bg-indigo-50 p-3 text-sm text-indigo-900">
                    Booking link created: <a className="font-mono text-xs underline" href={draft.link} target="_blank" rel="noreferrer">{draft.link}</a>
                  </p>
                  <div className="text-xs text-slate-500">To: {candidateName} &lt;{draft.toEmail}&gt;</div>
                  <input className="input" value={draft.subject} onChange={(e) => setDraft({ ...draft, subject: e.target.value })} />
                  <textarea className="input font-mono text-[13px] leading-relaxed" rows={16} value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} />
                  {msg && <p className="rounded-lg bg-sky-50 p-3 text-sm text-sky-800">{msg}</p>}
                </>
              )}
              {error && <p className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-200 px-5 py-3">
              {!draft ? (
                <>
                  <button className="btn-secondary" onClick={close}>Cancel</button>
                  <button className="btn-primary" disabled={pending} onClick={prepare}>{pending ? "Preparing…" : "Next: check the email"}</button>
                </>
              ) : msg ? (
                <button className="btn-primary" onClick={close}>Done</button>
              ) : (
                <>
                  <button className="btn-secondary" onClick={close}>Close without sending</button>
                  <button className="btn-primary" disabled={pending} onClick={send}>{pending ? "Sending…" : "Send via Gmail"}</button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function CancelBookingButton({ bookingId }: { bookingId: string }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <button
      className="text-xs text-slate-500 hover:text-rose-600 hover:underline"
      disabled={pending}
      onClick={() => {
        if (!confirm("Cancel this interview booking? The candidate's link will stop working.")) return;
        start(async () => {
          await cancelBooking(bookingId);
          router.refresh();
        });
      }}
    >
      Cancel booking
    </button>
  );
}
