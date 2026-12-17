import { readDb } from "@/lib/db";
import ApplyForm from "./ApplyForm";
import ApplyShell from "./ApplyShell";

export const dynamic = "force-dynamic";

export default async function ApplyPage({ searchParams }: PageProps<"/apply">) {
  const sp = await searchParams;
  const db = await readDb();
  const jobs = db.jobs.filter((j) => j.open);
  const source = typeof sp.source === "string" ? sp.source.slice(0, 40) : "Direct link";
  return (
    <ApplyShell title="Apply to join us" subtitle="Takes about 5 minutes. We read every application.">
      <ApplyForm jobs={jobs} source={source} />
    </ApplyShell>
  );
}
