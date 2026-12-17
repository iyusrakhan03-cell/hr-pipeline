"use client";

import { useEffect, useState, useTransition } from "react";
import { getDraft, sendEmail, type Draft } from "@/app/actions";

/**
 * Pop-up shown after a card moves to a stage with an "ask me" email rule:
 * shows the ready-made email, lets HR edit it, then Send or Skip.
 */
export default function QuickSendModal({
  candidateId,
  candidateName,
  templateId,
  stageLabel,
  onClose,
}: {
  candidateId: string;
  candidateName: string;
  templateId: string;
  stageLabel: string;
  onClose: (sentMessage?: string) => void;
}) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  useEffect(() => {
    getDraft(candidateId, templateId).then((d) => (d ? setDraft(d) : setError("Template not found")));
  }, [candidateId, templateId]);

  function send() {
    if (!draft) return;
    start(async () => {
      const r = await sendEmail({
        candidateId, audience: "candidate", toEmail: draft.toEmail, toName: draft.toName,
        subject: draft.subject, body: draft.body, templateName: draft.templateName, kind: "auto",
      });
      if (r.ok) onClose(r.message);
      else setError(r.message);
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" onClick={() => onClose()}>
      <div className="card flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="border-b border-slate-200 bg-slate-50 px-5 py-3">
          <h2 className="font-semibold">Send an email to {candidateName}?</h2>
          <p className="text-xs text-slate-500">They've moved to <strong>{stageLabel}</strong>. Here's the email your settings suggest. Edit it if needed.</p>
        </div>
        <div className="flex-1 space-y-2 overflow-auto p-5">
          {!draft && !error && <p className="text-sm text-slate-500">Preparing email…</p>}
          {draft && (
            <>
              <div className="text-xs text-slate-500">To: {draft.toName} &lt;{draft.toEmail}&gt; · Template: {draft.templateName}</div>
              <input className="input" value={draft.subject} onChange={(e) => setDraft({ ...draft, subject: e.target.value })} />
              <textarea className="input font-mono text-[13px] leading-relaxed" rows={14} value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} />
              {/\[(add|contact|dates)[^\]]*\]/i.test(draft.body) && (
                <p className="text-xs text-amber-700">There are still [square-bracket] gaps to fill in before sending.</p>
              )}
            </>
          )}
          {error && <p className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
        </div>
        <div className="flex justify-end gap-2 border-t border-slate-200 px-5 py-3">
          <button className="btn-secondary" onClick={() => onClose()}>Skip, don't email</button>
          <button className="btn-primary" disabled={!draft || pending} onClick={send}>{pending ? "Sending…" : "Send via Gmail"}</button>
        </div>
      </div>
    </div>
  );
}
