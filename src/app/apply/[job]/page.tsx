import { notFound } from "next/navigation";
import { readDb } from "@/lib/db";
import ApplyForm from "../ApplyForm";
import ApplyShell from "../ApplyShell";

export const dynamic = "force-dynamic";

export default async function ApplyJobPage({ params, searchParams }: PageProps<"/apply/[job]">) {
  const { job: slug } = await params;
  const sp = await searchParams;
  const db = await readDb();
  const job = db.jobs.find((j) => j.slug === slug && j.open);
  if (!job) notFound();
  const source = typeof sp.source === "string" ? sp.source.slice(0, 40) : "Direct link";
  return (
    <ApplyShell title={job.title} subtitle={`${job.department} · ${job.location}`}>
      <ApplyForm jobs={db.jobs.filter((j) => j.open)} jobSlug={job.slug} source={source} />
    </ApplyShell>
  );
}
