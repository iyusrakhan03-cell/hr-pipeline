"use client";

import { useState, useTransition } from "react";
import { bookSlot } from "@/app/actions";

function fmt(iso: string) {
  // Shown in the candidate's own time zone (their browser's).
  return new Date(iso).toLocaleString(undefined, { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
}

function gcal(start: string, durationMins: number, title: string, location: string, details: string) {
  const s = new Date(start);
  const e = new Date(s.getTime() + durationMins * 60000);
  const st = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const p = new URLSearchParams({ action: "TEMPLATE", text: title, dates: `${st(s)}/${st(e)}`, details, location });
  return `https://calendar.google.com/calendar/render?${p}`;
}

export default function SlotPicker({
  token,
  slots,
  booked,
  gcalLink,
  location,
  interviewers,
  durationMins = 45,
  title = "Interview",
  mode = "",
}: {
  token: string;
  slots: string[];
  booked?: string;
  gcalLink?: string;
  location?: string;
  interviewers?: string;
  durationMins?: number;
  title?: string;
  mode?: string;
}) {
  const [choice, setChoice] = useState("");
  const [done, setDone] = useState<string | null>(booked ?? null);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;

  if (done) {
    const link = gcalLink ?? gcal(done, durationMins, title, location ?? "", `${mode} interview`);
    return (
      <div className="text-center">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-2xl text-emerald-600">✓</div>
        <h2 className="text-xl font-semibold">You're booked in</h2>
        <p className="mt-2 text-lg">{fmt(done)}</p>
        <p className="text-sm text-slate-500">({tz} time)</p>
        {location && <p className="mt-3 text-sm text-slate-600">📍 {location}</p>}
        <p className="mt-4 text-sm text-slate-600">We've emailed you a calendar invite.</p>
        <a href={link} target="_blank" rel="noreferrer" className="btn-secondary mt-4">+ Add to Google Calendar</a>
      </div>
    );
  }

  if (slots.length === 0) {
    return <p className="text-center text-slate-600">All the offered times have passed. Please reply to our email and we'll send new ones.</p>;
  }

  return (
    <div>
      <p className="mb-1 text-sm text-slate-600">Choose one of these times. They're shown in your time zone ({tz}).</p>
      {interviewers && <p className="mb-4 text-sm text-slate-500">You'll meet: {interviewers}</p>}
      <div className="grid gap-2">
        {slots.map((s) => (
          <button
            key={s}
            onClick={() => setChoice(s)}
            className={`rounded-lg border p-4 text-left font-medium transition ${choice === s ? "border-indigo-500 bg-indigo-50 ring-2 ring-indigo-200" : "border-slate-200 hover:border-indigo-300"}`}
          >
            📅 {fmt(s)}
          </button>
        ))}
      </div>
      {error && <p className="mt-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
      <button
        className="btn-primary mt-5 w-full py-3"
        disabled={!choice || pending}
        onClick={() =>
          start(async () => {
            const r = await bookSlot(token, choice);
            if (r.ok) setDone(choice);
            else setError(r.error ?? "Could not book");
          })
        }
      >
        {pending ? "Booking…" : "Confirm this time"}
      </button>
    </div>
  );
}
