import { readDb } from "@/lib/db";
import { COMPANY_NAME, HR_NAME, PLACEHOLDERS } from "@/lib/templates";
import TemplateEditor from "./TemplateEditor";

export default async function TemplatesPage() {
  const db = await readDb();
  // Sample candidates used for the live preview: one where salary questions are allowed, one where they aren't.
  const samples = ["c013", "c014"].map((id) => db.candidates.find((c) => c.id === id)).filter((c) => c !== undefined);
  const sample = samples.length ? samples : db.candidates.slice(0, 1);
  return (
    <main className="mx-auto w-full max-w-[1400px] flex-1 px-6 py-6">
      <h1 className="text-2xl font-bold">Email templates</h1>
      <p className="mb-6 text-sm text-slate-500">
        Write a message once and reuse it. Words in <code className="rounded bg-slate-100 px-1">{"{{double_braces}}"}</code> are filled in automatically for each candidate.
      </p>
      <TemplateEditor
        templates={db.templates}
        placeholders={PLACEHOLDERS}
        samples={sample}
        jobs={db.jobs}
        brand={{ companyName: COMPANY_NAME, hrName: HR_NAME }}
      />
    </main>
  );
}
