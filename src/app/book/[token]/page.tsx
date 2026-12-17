import { readDb } from "@/lib/db";
import { googleCalendarLink } from "@/lib/calendar";
import ApplyShell from "@/app/apply/ApplyShell";
import SlotPicker from "./SlotPicker";
import { nowMs } from "@/lib/time";

export const dynamic = "force-dynamic";

export default async function BookPage({ params }: PageProps<"/book/[token]">) {
  const { token } = await params;
  const db = await readDb();
  const b = db.bookings.find((x) => x.token === token);
  const c = b ? db.candidates.find((x) => x.id === b.candidateId) : undefined;
  const job = c ? db.jobs.find((j) => j.slug === c.jobSlug) : undefined;

  if (!b || !c || b.status === "cancelled") {
    return (
      <ApplyShell title="Interview booking">
        <div className="card p-10 text-center text-slate-600">This booking link is no longer valid. Please reply to our email and we'll send you a new one.</div>
      </ApplyShell>
    );
  }

  const first = c.name.split(/\s+/)[0];
  const title = `Interview – ${job?.title ?? ""}`;
  return (
    <ApplyShell title={`Hi ${first}, pick your interview time`} subtitle={`${job?.title ?? ""} · ${b.mode} · ${b.durationMins} minutes`}>
      <div className="card p-6 sm:p-8">
        {b.status === "booked" && b.chosenSlot ? (
          <SlotPicker
            token={token}
            slots={b.slots}
            booked={b.chosenSlot}
            gcalLink={googleCalendarLink({ start: b.chosenSlot, durationMins: b.durationMins, title, description: `${b.mode} interview`, location: b.location })}
            location={b.location}
          />
        ) : (
          <SlotPicker token={token} slots={b.slots.filter((s) => Date.parse(s) > nowMs())} location={b.location} interviewers={b.interviewers} durationMins={b.durationMins} title={title} mode={b.mode} />
        )}
      </div>
    </ApplyShell>
  );
}
