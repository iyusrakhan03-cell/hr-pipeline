import { readDb } from "@/lib/db";
import { countryName } from "@/lib/salaryRules";
import Board, { type CardData } from "./Board";
import { nowMs } from "@/lib/time";

export default async function DashboardPage() {
  const db = await readDb();
  const jobTitle = (slug: string) => db.jobs.find((j) => j.slug === slug)?.title ?? slug;
  const emailCount = new Map<string, number>();
  for (const e of db.emails) emailCount.set(e.candidateId, (emailCount.get(e.candidateId) ?? 0) + 1);
  const unread = new Map<string, number>();
  for (const i of db.inbound) if (!i.read) unread.set(i.candidateId, (unread.get(i.candidateId) ?? 0) + 1);
  const interviewAt = new Map<string, string>();
  for (const b of db.bookings) {
    if (b.status === "booked" && b.chosenSlot && Date.parse(b.chosenSlot) > nowMs()) {
      interviewAt.set(
        b.candidateId,
        new Date(b.chosenSlot).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: process.env.APP_TIMEZONE || "Europe/London" }),
      );
    }
  }
  const upcoming = db.bookings
    .filter((b) => b.status === "booked" && b.chosenSlot && Date.parse(b.chosenSlot) > nowMs())
    .sort((a, b) => a.chosenSlot!.localeCompare(b.chosenSlot!))
    .slice(0, 4);
  const unreadTotal = db.inbound.filter((i) => !i.read).length;
  const followUpsPending = db.emails.filter((e) => e.followUp?.status === "scheduled").length;

  const cards: CardData[] = db.candidates.map((c) => ({
    id: c.id,
    name: c.name,
    stage: c.stage,
    jobSlug: c.jobSlug,
    jobTitle: jobTitle(c.jobSlug),
    location: [c.city, countryName(c.country)].filter(Boolean).join(", "),
    currentTitle: c.currentTitle,
    lastCompany: c.previousEmployers[0]?.company ?? "",
    salary: c.preferences.expectedSalary ? `${c.preferences.currency} ${c.preferences.expectedSalary}` : "",
    workMode: c.preferences.workMode,
    createdAt: c.createdAt,
    isNew: !c.seen,
    emails: emailCount.get(c.id) ?? 0,
    unreadReplies: unread.get(c.id) ?? 0,
    interview: interviewAt.get(c.id),
    source: c.source,
  }));

  const total = cards.length;
  const newCount = cards.filter((c) => c.isNew).length;
  const inRefs = cards.filter((c) => c.stage === "reference_check").length;
  const offers = cards.filter((c) => c.stage === "offer").length;

  return (
    <main className="mx-auto w-full max-w-[1600px] flex-1 px-6 py-6">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Hiring pipeline</h1>
          <p className="text-sm text-slate-500">Drag a card to move a candidate to the next stage. Click a card to open the profile.</p>
        </div>
        <div className="flex gap-3">
          {[
            ["Candidates", total, "text-slate-900"],
            ["New", newCount, "text-indigo-600"],
            ["Checking references", inRefs, "text-amber-600"],
            ["Offers out", offers, "text-emerald-600"],
          ].map(([label, n, color]) => (
            <div key={label as string} className="card px-4 py-2 text-center">
              <div className={`text-xl font-bold ${color}`}>{n}</div>
              <div className="text-xs text-slate-500">{label}</div>
            </div>
          ))}
        </div>
      </div>
      {(unreadTotal > 0 || upcoming.length > 0 || followUpsPending > 0) && (
        <div className="mb-5 flex flex-wrap gap-3 text-sm">
          {unreadTotal > 0 && (
            <div className="card flex items-center gap-2 border-rose-200 bg-rose-50 px-4 py-2 text-rose-800">
              💬 <strong>{unreadTotal}</strong> unread repl{unreadTotal === 1 ? "y" : "ies"}. Look for the red badges below.
            </div>
          )}
          {followUpsPending > 0 && (
            <div className="card px-4 py-2 text-slate-700">⏰ {followUpsPending} automatic follow-up{followUpsPending === 1 ? "" : "s"} scheduled</div>
          )}
          {upcoming.map((b) => {
            const c = db.candidates.find((x) => x.id === b.candidateId);
            return (
              <a key={b.id} href={`/candidates/${b.candidateId}`} className="card px-4 py-2 text-indigo-800 hover:border-indigo-300">
                📅 {c?.name}: {interviewAt.get(b.candidateId)}
              </a>
            );
          })}
        </div>
      )}
      <Board cards={cards} jobs={db.jobs.map((j) => ({ slug: j.slug, title: j.title }))} templates={db.templates} />
    </main>
  );
}
