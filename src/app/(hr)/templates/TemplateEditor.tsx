"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteTemplate, saveTemplate } from "@/app/actions";
import { renderTemplate } from "@/lib/templates";
import type { Candidate, EmailTemplate, Job, TemplateAudience } from "@/lib/types";

type Draft = { id: string; name: string; audience: TemplateAudience; subject: string; body: string; builtIn: boolean };
const EMPTY: Draft = { id: "", name: "", audience: "candidate", subject: "", body: "", builtIn: false };

export default function TemplateEditor({
  templates,
  placeholders,
  samples,
  jobs,
  brand,
}: {
  templates: EmailTemplate[];
  placeholders: { key: string; help: string }[];
  samples: Candidate[];
  jobs: Job[];
  brand: { companyName: string; hrName: string };
}) {
  const [draft, setDraft] = useState<Draft>(templates[0] ?? EMPTY);
  const [sampleId, setSampleId] = useState(samples[0]?.id ?? "");
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  const bodyRef = useRef<HTMLTextAreaElement>(null);

  const sample = samples.find((s) => s.id === sampleId) ?? samples[0];
  const preview = sample
    ? renderTemplate(draft, sample, jobs.find((j) => j.slug === sample.jobSlug), sample.previousEmployers[0], brand)
    : null;

  function insert(key: string) {
    const el = bodyRef.current;
    const token = `{{${key}}}`;
    if (!el) return;
    const s = el.selectionStart ?? draft.body.length;
    const e = el.selectionEnd ?? s;
    const body = draft.body.slice(0, s) + token + draft.body.slice(e);
    setDraft({ ...draft, body });
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(s + token.length, s + token.length);
    });
  }

  function save() {
    setMsg("");
    start(async () => {
      try {
        const id = await saveTemplate(draft);
        setDraft({ ...draft, id });
        setMsg("Saved ✓");
        router.refresh();
      } catch (e) {
        setMsg(e instanceof Error ? e.message : "Could not save");
      }
    });
  }

  function remove() {
    if (!draft.id || !confirm(`Delete template "${draft.name}"?`)) return;
    start(async () => {
      await deleteTemplate(draft.id);
      setDraft(EMPTY);
      router.refresh();
    });
  }

  const groups: [TemplateAudience, string][] = [
    ["candidate", "To candidates"],
    ["reference", "To previous employers"],
  ];

  return (
    <div className="grid gap-6 lg:grid-cols-[280px_1fr_1fr]">
      <aside className="space-y-5">
        <button className="btn-primary w-full" onClick={() => { setDraft(EMPTY); setMsg(""); }}>+ New template</button>
        {groups.map(([aud, label]) => (
          <div key={aud}>
            <h3 className="mb-1 px-1 text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</h3>
            <ul className="space-y-1">
              {templates.filter((t) => t.audience === aud).map((t) => (
                <li key={t.id}>
                  <button
                    onClick={() => { setDraft(t); setMsg(""); }}
                    className={`w-full rounded-lg px-3 py-2 text-left text-sm ${draft.id === t.id ? "bg-indigo-50 font-semibold text-indigo-700" : "hover:bg-slate-100"}`}
                  >
                    {t.name}
                    {!t.builtIn && <span className="chip ml-1 bg-violet-50 text-violet-700">custom</span>}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </aside>

      <section className="card space-y-3 p-5">
        <div className="grid grid-cols-[1fr_auto] gap-2">
          <div>
            <label className="label">Template name</label>
            <input className="input" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
          </div>
          <div>
            <label className="label">Sent to</label>
            <select className="input" value={draft.audience} onChange={(e) => setDraft({ ...draft, audience: e.target.value as TemplateAudience })}>
              <option value="candidate">Candidate</option>
              <option value="reference">Previous employer</option>
            </select>
          </div>
        </div>
        <div>
          <label className="label">Subject</label>
          <input className="input" value={draft.subject} onChange={(e) => setDraft({ ...draft, subject: e.target.value })} />
        </div>
        <div>
          <label className="label">Message</label>
          <textarea ref={bodyRef} className="input font-mono text-[13px] leading-relaxed" rows={18} value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} />
        </div>
        <div>
          <div className="mb-1 text-xs font-semibold text-slate-500">Click to insert an auto-fill field:</div>
          <div className="flex flex-wrap gap-1">
            {placeholders.map((p) => (
              <button key={p.key} type="button" title={p.help} onClick={() => insert(p.key)} className="chip bg-slate-100 font-mono text-slate-700 hover:bg-indigo-100">
                {p.key}
              </button>
            ))}
          </div>
        </div>
        <div className="flex items-center gap-2 pt-2">
          <button className="btn-primary" disabled={pending} onClick={save}>{draft.id ? "Save changes" : "Create template"}</button>
          {draft.id && <button className="btn-danger" disabled={pending} onClick={remove}>Delete</button>}
          {msg && <span className="text-sm text-slate-600">{msg}</span>}
        </div>
      </section>

      <section className="card p-5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="font-semibold">Live preview</h2>
          <select className="input w-auto text-xs" value={sampleId} onChange={(e) => setSampleId(e.target.value)}>
            {samples.map((s) => (
              <option key={s.id} value={s.id}>Example: {s.name} ({s.region})</option>
            ))}
          </select>
        </div>
        {preview && (
          <>
            {preview.salaryOmitted && (
              <p className="mb-3 rounded-lg bg-amber-50 p-3 text-xs text-amber-800">
                <strong>Salary question removed for this candidate.</strong> {preview.salaryReason}
              </p>
            )}
            <div className="rounded-lg border border-slate-200">
              <div className="border-b border-slate-200 px-4 py-2 text-sm font-semibold">{preview.subject || "(no subject)"}</div>
              <div className="whitespace-pre-wrap px-4 py-3 text-sm leading-relaxed text-slate-800">{preview.body}</div>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
