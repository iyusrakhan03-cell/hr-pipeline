"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { sendEmail } from "@/app/actions";
import { renderTemplate } from "@/lib/templates";
import type { Candidate, EmailTemplate, Job } from "@/lib/types";

type Recipient = { key: string; audience: "candidate" | "reference"; label: string; sub: string; email: string; name: string; employerId?: string };

export default function Composer({
  candidate,
  job,
  templates,
  brand,
  gmail,
  initialTo,
}: {
  candidate: Candidate;
  job?: Job;
  templates: EmailTemplate[];
  brand: { companyName: string; hrName: string };
  gmail: { connected: boolean; address: string };
  initialTo?: string;
}) {
  const recipients: Recipient[] = useMemo(
    () => [
      { key: "candidate", audience: "candidate", label: `${candidate.name} (candidate)`, sub: candidate.email, email: candidate.email, name: candidate.name },
      ...candidate.previousEmployers.map<Recipient>((e) => ({
        key: e.id,
        audience: "reference",
        label: `${e.company} (previous employer)`,
        sub: `${e.contactName || "No contact name"}${e.contactTitle ? `, ${e.contactTitle}` : ""} · ${e.contactEmail || "no email given"}`,
        email: e.contactEmail,
        name: e.contactName || e.company,
        employerId: e.id,
      })),
    ],
    [candidate],
  );

  const [toKey, setToKey] = useState(recipients.some((r) => r.key === initialTo) ? initialTo! : "candidate");
  const recipient = recipients.find((r) => r.key === toKey)!;
  const employer = candidate.previousEmployers.find((e) => e.id === recipient.employerId);
  const available = templates.filter((t) => t.audience === recipient.audience);

  const [templateId, setTemplateId] = useState("");
  const [toEmail, setToEmail] = useState(recipient.email);
  const [toName, setToName] = useState(recipient.name);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [salaryNote, setSalaryNote] = useState("");
  const [result, setResult] = useState<{ ok: boolean; status: string; message: string; followUpAt?: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  function pickRecipient(key: string) {
    const r = recipients.find((x) => x.key === key)!;
    setToKey(key);
    setToEmail(r.email);
    setToName(r.name);
    setTemplateId("");
    setSubject("");
    setBody("");
    setSalaryNote("");
    setResult(null);
  }

  function pickTemplate(id: string) {
    setTemplateId(id);
    setResult(null);
    const tpl = templates.find((t) => t.id === id);
    if (!tpl) {
      setSubject("");
      setBody("");
      setSalaryNote("");
      return;
    }
    const r = renderTemplate(tpl, candidate, job, employer, brand);
    setSubject(r.subject);
    setBody(r.body);
    setSalaryNote(r.salaryOmitted ? r.salaryReason : "");
  }

  function send() {
    setResult(null);
    startTransition(async () => {
      const res = await sendEmail({
        candidateId: candidate.id,
        audience: recipient.audience,
        employerId: recipient.employerId,
        toEmail,
        toName,
        subject,
        body,
        templateName: templates.find((t) => t.id === templateId)?.name ?? "Custom message",
      });
      setResult(res);
      router.refresh();
    });
  }

  const unfilled = /\[(add|contact|dates|job title|previous company)[^\]]*\]/i.test(subject + body);
  const canSend = toEmail.trim() && subject.trim() && body.trim() && !pending;

  return (
    <div id="compose" className="card scroll-mt-20 overflow-hidden">
      <div className="border-b border-slate-200 bg-slate-50 px-5 py-3">
        <h2 className="font-semibold">Send an email</h2>
        <p className="text-xs text-slate-500">Choose who to email and a template, then check the preview and send.</p>
      </div>

      <div className="space-y-4 p-5">
        <div>
          <label className="label">1. Who is this email to?</label>
          <div className="space-y-2">
            {recipients.map((r) => (
              <label
                key={r.key}
                className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm ${toKey === r.key ? "border-indigo-500 bg-indigo-50" : "border-slate-200 hover:bg-slate-50"}`}
              >
                <input type="radio" name="recipient" className="mt-1" checked={toKey === r.key} onChange={() => pickRecipient(r.key)} />
                <span>
                  <span className="font-medium">{r.audience === "candidate" ? "👤 " : "🏢 "}{r.label}</span>
                  <span className="block text-xs text-slate-500">{r.sub}</span>
                </span>
              </label>
            ))}
          </div>
        </div>

        <div>
          <label className="label">2. Template</label>
          <select className="input" value={templateId} onChange={(e) => pickTemplate(e.target.value)}>
            <option value="">Write my own message…</option>
            {available.map((t) => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </select>
        </div>

        {recipient.audience === "reference" && !candidate.referenceConsent && (
          <p className="rounded-lg bg-rose-50 p-3 text-xs text-rose-700">⚠ This candidate has not given consent for references to be contacted.</p>
        )}
        {salaryNote && (
          <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800">
            <strong>Salary question removed.</strong> {salaryNote}
          </p>
        )}

        <div>
          <label className="label">3. Personalise the message</label>
          <div className="grid grid-cols-2 gap-2">
            <input className="input" value={toName} onChange={(e) => setToName(e.target.value)} placeholder="Recipient name" />
            <input className="input" value={toEmail} onChange={(e) => setToEmail(e.target.value)} placeholder="Recipient email" />
          </div>
          <input className="input mt-2" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Subject" />
          <textarea className="input mt-2 font-mono text-[13px] leading-relaxed" rows={14} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Type your message…" />
          {unfilled && <p className="mt-1 text-xs text-amber-700">There are still [square-bracket] gaps to fill in before sending.</p>}
        </div>

        <div>
          <label className="label">4. Preview: exactly what will be sent</label>
          <div className="rounded-lg border border-slate-200 bg-white text-sm">
            <div className="space-y-0.5 border-b border-slate-200 px-4 py-2 text-xs text-slate-600">
              <div><span className="inline-block w-14 text-slate-400">From</span>{brand.hrName} – {brand.companyName} &lt;{gmail.connected ? gmail.address : "your Gmail"}&gt;</div>
              <div><span className="inline-block w-14 text-slate-400">To</span>{toName} &lt;{toEmail || "?"}&gt;</div>
              <div><span className="inline-block w-14 text-slate-400">Subject</span><span className="font-semibold text-slate-800">{subject || "(no subject)"}</span></div>
            </div>
            <div className="max-h-72 overflow-auto whitespace-pre-wrap px-4 py-3 leading-relaxed text-slate-800">{body || <span className="text-slate-400">(empty)</span>}</div>
          </div>
        </div>

        {result && (
          <p
            className={`rounded-lg p-3 text-sm ${
              result.status === "sent" ? "bg-emerald-50 text-emerald-800" : result.status === "simulated" ? "bg-sky-50 text-sky-800" : "bg-rose-50 text-rose-700"
            }`}
          >
            {result.status === "sent" ? "✅ " : result.status === "simulated" ? "🧪 " : "⚠ "}
            {result.message}
            {result.followUpAt && (
              <span className="mt-1 block text-xs">
                ⏰ If they don't reply, a follow-up goes out automatically on{" "}
                {new Date(result.followUpAt).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}.
              </span>
            )}
          </p>
        )}

        <button className="btn-primary w-full py-3" disabled={!canSend} onClick={send}>
          {pending ? "Sending…" : (
            <>
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden><path d="M20 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2Zm0 4.2-8 5-8-5V6l8 5 8-5v2.2Z" /></svg>
              Send via Gmail
            </>
          )}
        </button>
        {!gmail.connected && (
          <p className="text-center text-xs text-slate-500">Demo mode: emails are recorded in the history but not actually delivered until Gmail is connected.</p>
        )}
      </div>
    </div>
  );
}
