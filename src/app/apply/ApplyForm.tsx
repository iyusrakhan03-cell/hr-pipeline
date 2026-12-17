"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { parseCv, submitApplication, type ApplyState } from "@/app/actions";
import type { Job } from "@/lib/types";
import type { CvExtract } from "@/lib/ai";
import { COUNTRIES } from "@/lib/salaryRules";

const CURRENCIES = ["GBP", "USD", "EUR", "CAD", "AUD", "AED", "SAR", "QAR", "PKR", "INR", "BDT", "NGN", "ZAR", "KES", "PHP", "SGD", "MYR", "NZD"];

function FieldError({ msg }: { msg?: string }) {
  return msg ? <p className="mt-1 text-xs text-rose-600">{msg}</p> : null;
}

function Section({ n, title, hint, children }: { n: number; title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="card p-6">
      <div className="mb-5 flex items-start gap-3">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-sm font-semibold text-white">{n}</span>
        <div>
          <h2 className="font-semibold">{title}</h2>
          {hint && <p className="text-sm text-slate-500">{hint}</p>}
        </div>
      </div>
      {children}
    </section>
  );
}

export default function ApplyForm({ jobs, jobSlug, source }: { jobs: Job[]; jobSlug?: string; source: string }) {
  const [state, action, pending] = useActionState<ApplyState, FormData>(submitApplication, null);
  const [employerCount, setEmployerCount] = useState(1);
  const fe = state?.fieldErrors ?? {};
  const formRef = useRef<HTMLFormElement>(null);
  const [fill, setFill] = useState<Partial<CvExtract> | null>(null);
  const [cvStatus, setCvStatus] = useState<{ kind: "reading" | "done" | "error"; text: string } | null>(null);

  async function onCvChosen(file: File | undefined) {
    if (!file) return;
    setCvStatus({ kind: "reading", text: "Reading your CV…" });
    const fd = new FormData();
    fd.append("cvFile", file);
    try {
      const r = await parseCv(fd);
      if (!r.ok) return setCvStatus({ kind: "error", text: r.error });
      setEmployerCount(Math.min(Math.max(r.data.employers?.length ?? 1, 1), 3));
      setFill({ ...r.data, __source: r.source } as Partial<CvExtract>);
    } catch {
      setCvStatus({ kind: "error", text: "Couldn't read that file. Please fill in the form manually." });
    }
  }

  // Once the employer boxes exist, copy the CV data into any empty fields.
  useEffect(() => {
    const form = formRef.current;
    if (!fill || !form) return;
    let filled = 0;
    const set = (name: string, value: string | number | undefined) => {
      const el = form.elements.namedItem(name) as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | null;
      if (!el || value === undefined || value === "" || value === 0 || el.value) return;
      if (el instanceof HTMLSelectElement && ![...el.options].some((o) => o.value === String(value))) return;
      el.value = String(value);
      el.classList.add("bg-indigo-50");
      filled++;
    };
    set("name", fill.name);
    set("email", fill.email);
    set("phone", fill.phone);
    set("linkedin", fill.linkedin);
    set("city", fill.city);
    set("region", fill.region);
    set("country", fill.countryCode);
    set("yearsExperience", fill.yearsExperience);
    set("summary", fill.summary);
    set("skills", fill.skills?.join(", "));
    set("education", fill.education?.join("\n"));
    fill.employers?.slice(0, 3).forEach((e, i) => {
      set(`employer[${i}][company]`, e.company);
      set(`employer[${i}][jobTitle]`, e.jobTitle);
      set(`employer[${i}][startDate]`, /^\d{4}-\d{2}$/.test(e.startDate) ? e.startDate : "");
      if (e.endDate === "present") {
        const cb = form.elements.namedItem(`employer[${i}][current]`) as HTMLInputElement | null;
        if (cb) cb.checked = true;
      } else set(`employer[${i}][endDate]`, /^\d{4}-\d{2}$/.test(e.endDate) ? e.endDate : "");
      set(`employer[${i}][contactName]`, e.contactName);
      set(`employer[${i}][contactTitle]`, e.contactTitle);
      set(`employer[${i}][contactEmail]`, e.contactEmail);
      set(`employer[${i}][contactPhone]`, e.contactPhone);
    });
    const ai = (fill as { __source?: string }).__source === "ai";
    setCvStatus({
      kind: "done",
      text: filled
        ? `We filled in ${filled} field${filled === 1 ? "" : "s"} from your CV${ai ? "" : " (basic details only)"}. They're highlighted. Please check them and add anything missing, especially your referees' contact details.`
        : "Your CV is attached. Please fill in the form below.",
    });
    setFill(null);
  }, [fill, employerCount]);

  return (
    <form ref={formRef} action={action} className="space-y-6">
      <input type="hidden" name="source" value={source} />

      <section className="card border-2 border-dashed border-indigo-200 bg-indigo-50/40 p-6">
        <h2 className="font-semibold">Start with your CV <span className="font-normal text-slate-500">(optional)</span></h2>
        <p className="mb-3 text-sm text-slate-600">Upload it and we'll fill in most of the form for you.</p>
        <input
          name="cvFile"
          type="file"
          accept=".pdf,.docx,.doc,.txt"
          onChange={(e) => onCvChosen(e.target.files?.[0])}
          className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-indigo-600 file:px-4 file:py-2 file:font-semibold file:text-white hover:file:bg-indigo-700"
        />
        <p className="mt-1 text-xs text-slate-500">PDF, Word (.docx) or text, max 5 MB</p>
        <FieldError msg={fe.cvFile} />
        {cvStatus && (
          <p className={`mt-3 rounded-lg p-3 text-sm ${cvStatus.kind === "error" ? "bg-rose-50 text-rose-700" : cvStatus.kind === "reading" ? "bg-white text-slate-600" : "bg-emerald-50 text-emerald-800"}`}>
            {cvStatus.kind === "reading" ? "⏳ " : cvStatus.kind === "done" ? "✓ " : ""}
            {cvStatus.text}
          </p>
        )}
      </section>

      <Section n={1} title="About you">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="label">Role you're applying for *</label>
            {jobSlug ? (
              <>
                <input type="hidden" name="jobSlug" value={jobSlug} />
                <div className="input bg-slate-50">{jobs.find((j) => j.slug === jobSlug)?.title}</div>
              </>
            ) : (
              <select name="jobSlug" className="input" defaultValue="" required>
                <option value="" disabled>Choose a role…</option>
                {jobs.map((j) => (
                  <option key={j.slug} value={j.slug}>{j.title} · {j.location}</option>
                ))}
              </select>
            )}
            <FieldError msg={fe.jobSlug} />
          </div>
          <div>
            <label className="label">Full name *</label>
            <input name="name" className="input" required autoComplete="name" />
            <FieldError msg={fe.name} />
          </div>
          <div>
            <label className="label">Email *</label>
            <input name="email" type="email" className="input" required autoComplete="email" />
            <FieldError msg={fe.email} />
          </div>
          <div>
            <label className="label">Phone</label>
            <input name="phone" className="input" autoComplete="tel" />
          </div>
          <div>
            <label className="label">LinkedIn profile</label>
            <input name="linkedin" className="input" placeholder="linkedin.com/in/…" />
          </div>
          <div>
            <label className="label">Country *</label>
            <select name="country" className="input" defaultValue="" required>
              <option value="" disabled>Choose…</option>
              {COUNTRIES.map((c) => (
                <option key={c.code} value={c.code}>{c.name}</option>
              ))}
            </select>
            <FieldError msg={fe.country} />
          </div>
          <div>
            <label className="label">State / province / region</label>
            <input name="region" className="input" placeholder="e.g. California, Punjab, Ontario" />
          </div>
          <div>
            <label className="label">City</label>
            <input name="city" className="input" autoComplete="address-level2" />
          </div>
          <div>
            <label className="label">Years of experience</label>
            <input name="yearsExperience" type="number" min={0} max={60} className="input" />
          </div>
        </div>
      </Section>

      <Section n={2} title="Your preferences" hint="Helps us match you with the right role and package.">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid grid-cols-[1fr_6rem] gap-2">
            <div>
              <label className="label">Expected salary</label>
              <input name="expectedSalary" className="input" placeholder="e.g. 55,000 per year" />
            </div>
            <div>
              <label className="label">Currency</label>
              <select name="currency" className="input" defaultValue="USD">
                {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label className="label">Notice period</label>
            <input name="noticePeriod" className="input" placeholder="e.g. 1 month" />
          </div>
          <div>
            <label className="label">Work mode</label>
            <select name="workMode" className="input" defaultValue="Any">
              <option>Any</option><option>On-site</option><option>Hybrid</option><option>Remote</option>
            </select>
          </div>
          <div>
            <label className="label">Employment type</label>
            <select name="employmentType" className="input" defaultValue="Full-time">
              <option>Full-time</option><option>Part-time</option><option>Contract</option>
            </select>
          </div>
          <div>
            <label className="label">Preferred location</label>
            <input name="preferredLocation" className="input" placeholder="e.g. London or Remote" />
          </div>
          <label className="mt-6 flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" name="willingToRelocate" className="h-4 w-4 rounded border-slate-300" />
            I'm willing to relocate
          </label>
        </div>
      </Section>

      <Section
        n={3}
        title="Previous employers & referees"
        hint="Most recent first. Give a manager or HR contact at each company we can ask for a reference."
      >
        <div className="space-y-5">
          {Array.from({ length: employerCount }).map((_, i) => (
            <fieldset key={i} className="rounded-lg border border-slate-200 p-4">
              <legend className="px-1 text-sm font-semibold text-slate-600">Employer {i + 1}{i === 0 ? " (most recent) *" : ""}</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="label">Company name</label>
                  <input name={`employer[${i}][company]`} className="input" required={i === 0} />
                </div>
                <div>
                  <label className="label">Your job title</label>
                  <input name={`employer[${i}][jobTitle]`} className="input" />
                </div>
                <div>
                  <label className="label">Started</label>
                  <input name={`employer[${i}][startDate]`} type="month" className="input" />
                </div>
                <div>
                  <label className="label">Left</label>
                  <input name={`employer[${i}][endDate]`} type="month" className="input" />
                  <label className="mt-1 flex items-center gap-2 text-xs text-slate-600">
                    <input type="checkbox" name={`employer[${i}][current]`} /> I still work here
                  </label>
                </div>
                <div className="sm:col-span-2 mt-1 border-t border-dashed border-slate-200 pt-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Reference contact at this company
                </div>
                <div>
                  <label className="label">Contact name</label>
                  <input name={`employer[${i}][contactName]`} className="input" />
                </div>
                <div>
                  <label className="label">Their job title</label>
                  <input name={`employer[${i}][contactTitle]`} className="input" placeholder="e.g. Line Manager, HR Manager" />
                </div>
                <div>
                  <label className="label">Their email</label>
                  <input name={`employer[${i}][contactEmail]`} type="email" className="input" />
                </div>
                <div>
                  <label className="label">Their phone</label>
                  <input name={`employer[${i}][contactPhone]`} className="input" />
                </div>
              </div>
              <FieldError msg={fe[`employer${i}`]} />
            </fieldset>
          ))}
          {employerCount < 3 && (
            <button type="button" className="btn-secondary" onClick={() => setEmployerCount((n) => n + 1)}>
              + Add another employer
            </button>
          )}
        </div>
      </Section>

      <Section n={4} title="About your experience">
        <div className="grid gap-4">
          <div>
            <label className="label">Short professional summary</label>
            <textarea name="summary" rows={3} className="input" placeholder="2–3 sentences about your experience" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label">Key skills (comma separated)</label>
              <input name="skills" className="input" placeholder="Excel, Negotiation, React…" />
            </div>
            <div>
              <label className="label">Education (one per line)</label>
              <textarea name="education" rows={2} className="input" />
            </div>
          </div>
        </div>
      </Section>

      <section className="card p-6">
        <label className="flex items-start gap-3 text-sm text-slate-700">
          <input type="checkbox" name="referenceConsent" className="mt-0.5 h-4 w-4 rounded border-slate-300" required />
          <span>
            I agree that the hiring team may contact the previous employers and referees I've listed above to verify my
            employment history and ask for a reference. Where the law allows, this may include confirming my previous pay. *
          </span>
        </label>
        <FieldError msg={fe.referenceConsent} />
      </section>

      {state?.error && <p className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{state.error}</p>}
      <button className="btn-primary w-full py-3 text-base" disabled={pending}>
        {pending ? "Submitting…" : "Submit application"}
      </button>
    </form>
  );
}
