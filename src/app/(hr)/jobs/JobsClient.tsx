"use client";

import { useActionState, useState, useTransition } from "react";
import { addJob, toggleJob } from "@/app/actions";
import type { Job } from "@/lib/types";

const SOURCES = ["", "linkedin", "indeed", "website", "email", "qr"];

function CopyLink({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex items-center gap-2">
      <code className="flex-1 truncate rounded-lg bg-slate-100 px-3 py-2 text-xs">{url}</code>
      <button
        className="btn-secondary px-3 py-1.5 text-xs"
        onClick={async () => {
          await navigator.clipboard.writeText(url);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        }}
      >
        {copied ? "Copied ✓" : "Copy"}
      </button>
      <a className="btn-secondary px-3 py-1.5 text-xs" href={url} target="_blank" rel="noreferrer">Open</a>
    </div>
  );
}

export default function JobsClient({ jobs, base, counts }: { jobs: Job[]; base: string; counts: Record<string, number> }) {
  const [source, setSource] = useState("");
  const [, start] = useTransition();
  const [state, action, pending] = useActionState(addJob, null);
  const q = source ? `?source=${source}` : "";

  return (
    <div className="space-y-6">
      <section className="card p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold">General application form</h2>
            <p className="text-xs text-slate-500">Candidates pick the role themselves.</p>
          </div>
          <label className="flex items-center gap-2 text-sm">
            Tag links with where you'll post them:
            <select className="input w-auto" value={source} onChange={(e) => setSource(e.target.value)}>
              {SOURCES.map((s) => <option key={s} value={s}>{s || "(no tag)"}</option>)}
            </select>
          </label>
        </div>
        <CopyLink url={`${base}/apply${q}`} />
        {source && <p className="mt-2 text-xs text-slate-500">Applicants from this link show “{source}” as their source on the pipeline.</p>}
      </section>

      <section className="card divide-y divide-slate-100">
        {jobs.map((j) => (
          <div key={j.slug} className="p-5">
            <div className="mb-2 flex flex-wrap items-center gap-3">
              <h3 className="font-semibold">{j.title}</h3>
              <span className="text-sm text-slate-500">{j.department} · {j.location}</span>
              <span className="chip bg-slate-100 text-slate-600">{counts[j.slug] ?? 0} applicants</span>
              <button
                onClick={() => start(() => toggleJob(j.slug))}
                className={`chip ml-auto cursor-pointer ${j.open ? "bg-emerald-50 text-emerald-700" : "bg-slate-200 text-slate-600"}`}
                title="Click to open / close this job"
              >
                {j.open ? "● Open: accepting applications" : "○ Closed"}
              </button>
            </div>
            {j.open ? <CopyLink url={`${base}/apply/${j.slug}${q}`} /> : <p className="text-xs text-slate-500">Closed jobs don't accept applications.</p>}
          </div>
        ))}
      </section>

      <section className="card p-5">
        <h2 className="mb-3 font-semibold">Add a job</h2>
        <form action={action} className="grid gap-3 sm:grid-cols-[2fr_1fr_1fr_auto] sm:items-end">
          <div><label className="label">Job title</label><input name="title" className="input" required /></div>
          <div><label className="label">Department</label><input name="department" className="input" /></div>
          <div>
            <label className="label">Location</label>
            <select name="location" className="input"><option>On-site</option><option>Hybrid</option><option>Remote</option></select>
          </div>
          <button className="btn-primary" disabled={pending}>Add job</button>
        </form>
        {state && "error" in state && state.error && <p className="mt-2 text-sm text-rose-600">{state.error}</p>}
      </section>
    </div>
  );
}
