import { headers } from "next/headers";
import { readDb } from "@/lib/db";
import JobsClient from "./JobsClient";

export default async function JobsPage() {
  const db = await readDb();
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  const base = `${proto}://${host}`;
  const counts = Object.fromEntries(db.jobs.map((j) => [j.slug, db.candidates.filter((c) => c.jobSlug === j.slug).length]));
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-6">
      <h1 className="text-2xl font-bold">Jobs & application links</h1>
      <p className="mb-6 text-sm text-slate-500">
        Share these links on your website, job boards, LinkedIn or by email. Anyone who fills in the form appears on the pipeline instantly.
      </p>
      <JobsClient jobs={db.jobs} base={base} counts={counts} />
    </main>
  );
}
