"use client";

import { useState, useTransition } from "react";
import { saveSettings } from "@/app/actions";
import { STAGES, STAGE_LABELS, type Settings, type StageRuleMode } from "@/lib/types";

type Form = Pick<Settings, "followUpEnabled" | "followUpDays" | "autoAcknowledge" | "stageRules">;

const MODES: { value: StageRuleMode; label: string; help: string }[] = [
  { value: "off", label: "Off", help: "Do nothing" },
  { value: "ask", label: "Ask me", help: "Show the email ready to send, with Send / Skip" },
  { value: "auto", label: "Send automatically", help: "Send straight away, no questions" },
];

export default function SettingsForm({ initial, templates }: { initial: Form; templates: { id: string; name: string }[] }) {
  const [f, setF] = useState<Form>(initial);
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();

  const setRule = (stage: (typeof STAGES)[number], patch: Partial<{ templateId: string; mode: StageRuleMode }>) =>
    setF((x) => {
      const cur = x.stageRules[stage] ?? { templateId: templates[0]?.id ?? "", mode: "off" as StageRuleMode };
      return { ...x, stageRules: { ...x.stageRules, [stage]: { ...cur, ...patch } } };
    });

  return (
    <div className="space-y-6">
      <section className="card p-5">
        <h2 className="mb-1 font-semibold">⏰ Automatic follow-ups to previous employers</h2>
        <p className="mb-4 text-sm text-slate-500">
          When a reference request gets no reply, send the “Reference follow-up” email automatically, in the same email thread.
          It's cancelled as soon as they reply.
        </p>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={f.followUpEnabled} onChange={(e) => setF({ ...f, followUpEnabled: e.target.checked })} />
          Turn on automatic follow-ups
        </label>
        <label className="mt-3 flex items-center gap-2 text-sm">
          Send the follow-up after
          <input
            type="number"
            min={1}
            max={30}
            className="input w-20"
            value={f.followUpDays}
            onChange={(e) => setF({ ...f, followUpDays: Number(e.target.value) })}
            disabled={!f.followUpEnabled}
          />
          days with no reply
        </label>
      </section>

      <section className="card p-5">
        <h2 className="mb-1 font-semibold">📨 New applications</h2>
        <label className="mt-2 flex items-center gap-2 text-sm">
          <input type="checkbox" checked={f.autoAcknowledge} onChange={(e) => setF({ ...f, autoAcknowledge: e.target.checked })} />
          Automatically send “Application received” to every new applicant
        </label>
      </section>

      <section className="card p-5">
        <h2 className="mb-1 font-semibold">🔀 Emails when a candidate moves stage</h2>
        <p className="mb-4 text-sm text-slate-500">When you drag a card into a column, which email should go to the candidate?</p>
        <table className="w-full text-sm">
          <thead className="text-left text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="py-2">Moved to</th>
              <th className="py-2">Email</th>
              <th className="py-2">What happens</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {STAGES.filter((s) => s !== "applied").map((stage) => {
              const r = f.stageRules[stage] ?? { templateId: "", mode: "off" as StageRuleMode };
              return (
                <tr key={stage}>
                  <td className="py-2 pr-3 font-medium">{STAGE_LABELS[stage]}</td>
                  <td className="py-2 pr-3">
                    <select className="input" value={r.templateId} onChange={(e) => setRule(stage, { templateId: e.target.value })}>
                      <option value="" disabled>Choose a template…</option>
                      {templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                    </select>
                  </td>
                  <td className="py-2">
                    <div className="flex gap-1">
                      {MODES.map((m) => (
                        <button
                          key={m.value}
                          title={m.help}
                          disabled={m.value !== "off" && !r.templateId}
                          onClick={() => setRule(stage, { mode: m.value })}
                          className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium ${r.mode === m.value ? "border-indigo-500 bg-indigo-600 text-white" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"}`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="mt-3 text-xs text-slate-500">
          Tip: keep “Ask me” for emails with gaps to fill in (like the job offer), so you can add the details before it goes out.
        </p>
      </section>

      <div className="flex items-center gap-3">
        <button
          className="btn-primary"
          disabled={pending}
          onClick={() =>
            start(async () => {
              await saveSettings(f);
              setMsg("Saved ✓");
              setTimeout(() => setMsg(""), 2500);
            })
          }
        >
          {pending ? "Saving…" : "Save automations"}
        </button>
        {msg && <span className="text-sm text-emerald-700">{msg}</span>}
      </div>
    </div>
  );
}
