"use client";

import { useEffect, useState, useTransition } from "react";
import { previewBulk, sendBulk, type BulkPreview } from "@/app/actions";
import { STAGES, STAGE_LABELS, type EmailTemplate, type Stage } from "@/lib/types";

type Result = { name: string; status: string; error?: string };

export default function BulkModal({
  candidateIds,
  templates,
  onClose,
}: {
  candidateIds: string[];
  templates: EmailTemplate[];
  onClose: (done: boolean) => void;
}) {
  const candidateTemplates = templates.filter((t) => t.audience === "candidate");
  const [templateId, setTemplateId] = useState(candidateTemplates[0]?.id ?? "");
  const tpl = templates.find((t) => t.id === templateId);
  const [subject, setSubject] = useState(tpl?.subject ?? "");
  const [body, setBody] = useState(tpl?.body ?? "");
  const [moveTo, setMoveTo] = useState<Stage | "">("");
  const [previews, setPreviews] = useState<BulkPreview[]>([]);
  const [idx, setIdx] = useState(0);
  const [results, setResults] = useState<Result[] | null>(null);
  const [pending, start] = useTransition();

  // Re-personalise the preview (debounced) as HR edits the text.
  useEffect(() => {
    const t = setTimeout(() => {
      previewBulk(candidateIds, subject, body).then((p) => {
        setPreviews(p);
        setIdx((i) => Math.min(i, Math.max(p.length - 1, 0)));
      });
    }, 300);
    return () => clearTimeout(t);
  }, [candidateIds, subject, body]);

  function pick(id: string) {
    setTemplateId(id);
    const t = templates.find((x) => x.id === id);
    setSubject(t?.subject ?? "");
    setBody(t?.body ?? "");
  }

  function sendAll() {
    start(async () => {
      const r = await sendBulk({ candidateIds, subject, body, templateName: tpl?.name ?? "Custom group email", moveTo: moveTo || undefined });
      setResults(r);
    });
  }

  const p = previews[idx];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
      <div className="card flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-3">
          <div>
            <h2 className="font-semibold">Email {candidateIds.length} candidates</h2>
            <p className="text-xs text-slate-500">Each person gets their own copy with their name and role filled in.</p>
          </div>
          <button className="text-slate-400 hover:text-slate-700" onClick={() => onClose(Boolean(results))}>✕</button>
        </div>

        {results ? (
          <div className="flex-1 overflow-auto p-5">
            <p className="mb-3 font-medium">
              Done: {results.filter((r) => r.status !== "failed").length} of {results.length} emails processed.
            </p>
            <ul className="divide-y divide-slate-100 text-sm">
              {results.map((r, i) => (
                <li key={i} className="flex items-center justify-between py-2">
                  <span>{r.name}</span>
                  <span className={`chip ${r.status === "sent" ? "bg-emerald-50 text-emerald-700" : r.status === "simulated" ? "bg-sky-50 text-sky-700" : "bg-rose-50 text-rose-700"}`} title={r.error}>
                    {r.status}
                  </span>
                </li>
              ))}
            </ul>
            <button className="btn-primary mt-4" onClick={() => onClose(true)}>Close</button>
          </div>
        ) : (
          <>
            <div className="grid flex-1 gap-5 overflow-auto p-5 lg:grid-cols-2">
              <div className="space-y-3">
                <div>
                  <label className="label">Template</label>
                  <select className="input" value={templateId} onChange={(e) => pick(e.target.value)}>
                    {candidateTemplates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                    <option value="">Write my own…</option>
                  </select>
                </div>
                <div>
                  <label className="label">Subject</label>
                  <input className="input" value={subject} onChange={(e) => setSubject(e.target.value)} />
                </div>
                <div>
                  <label className="label">Message <span className="font-normal text-slate-400">({"{{candidate_first_name}}"}, {"{{job_title}}"} etc. are filled per person)</span></label>
                  <textarea className="input font-mono text-[13px] leading-relaxed" rows={14} value={body} onChange={(e) => setBody(e.target.value)} />
                </div>
                <div>
                  <label className="label">Also move them to</label>
                  <select className="input" value={moveTo} onChange={(e) => setMoveTo(e.target.value as Stage | "")}>
                    <option value="">Don't move</option>
                    {STAGES.map((s) => <option key={s} value={s}>{STAGE_LABELS[s]}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <span className="label mb-0">Preview: exactly what each person gets</span>
                  {previews.length > 1 && (
                    <span className="flex items-center gap-2 text-sm">
                      <button className="btn-secondary px-2 py-1" onClick={() => setIdx((i) => Math.max(i - 1, 0))} disabled={idx === 0}>‹</button>
                      {idx + 1} / {previews.length}
                      <button className="btn-secondary px-2 py-1" onClick={() => setIdx((i) => Math.min(i + 1, previews.length - 1))} disabled={idx >= previews.length - 1}>›</button>
                    </span>
                  )}
                </div>
                {p && (
                  <div className="rounded-lg border border-slate-200 text-sm">
                    <div className="border-b border-slate-200 px-4 py-2 text-xs text-slate-600">
                      <div>To: {p.name} &lt;{p.toEmail}&gt;</div>
                      <div className="font-semibold text-slate-800">{p.subject}</div>
                    </div>
                    <div className="max-h-[50vh] overflow-auto whitespace-pre-wrap px-4 py-3 leading-relaxed">{p.body}</div>
                  </div>
                )}
                {/\[(add|contact|dates)[^\]]*\]/i.test(body) && (
                  <p className="mt-2 text-xs text-amber-700">There are [square-bracket] gaps in the message. Fill them in first, as every person will get the same text there.</p>
                )}
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-200 px-5 py-3">
              <button className="btn-secondary" onClick={() => onClose(false)}>Cancel</button>
              <button className="btn-primary" disabled={pending || !subject.trim() || !body.trim()} onClick={sendAll}>
                {pending ? "Sending…" : `Send ${candidateIds.length} emails via Gmail`}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
