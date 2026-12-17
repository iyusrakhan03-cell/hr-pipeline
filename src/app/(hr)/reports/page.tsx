import { readDb } from "@/lib/db";
import { STAGE_LABELS, type Candidate, type Stage } from "@/lib/types";
import Bars from "./Bars";
import { nowMs } from "@/lib/time";

const DAY = 86400000;
const FUNNEL: Stage[] = ["applied", "screening", "interview", "reference_check", "offer", "hired"];

function reached(c: Candidate, s: Stage) {
  if (c.stageHistory.some((h) => h.stage === s)) return true;
  if (c.stage === "rejected") return s === "applied";
  return FUNNEL.indexOf(c.stage) >= FUNNEL.indexOf(s);
}

const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
const days = (ms: number) => Math.round((ms / DAY) * 10) / 10;

export default async function ReportsPage({ searchParams }: PageProps<"/reports">) {
  const sp = await searchParams;
  const range = typeof sp.range === "string" ? sp.range : "all";
  const db = await readDb();
  const since = range === "30" ? nowMs() - 30 * DAY : range === "90" ? nowMs() - 90 * DAY : 0;
  const cands = db.candidates.filter((c) => Date.parse(c.createdAt) >= since);
  const ids = new Set(cands.map((c) => c.id));
  const total = cands.length;

  // Funnel
  const funnel = FUNNEL.map((s) => {
    const n = cands.filter((c) => reached(c, s)).length;
    return { label: STAGE_LABELS[s], value: n, display: `${n} · ${pct(n, total)}%`, hint: `${pct(n, total)}% of applicants reached this stage` };
  });

  // Applicants per job
  const perJob = db.jobs
    .map((j) => {
      const list = cands.filter((c) => c.jobSlug === j.slug);
      return { label: j.title, value: list.length, hint: `${list.filter((c) => reached(c, "interview")).length} reached interview` };
    })
    .sort((a, b) => b.value - a.value);

  // Sources
  const sourceNames = [...new Set(cands.map((c) => c.source))];
  const sources = sourceNames
    .map((s) => {
      const list = cands.filter((c) => c.source === s);
      const interviews = list.filter((c) => reached(c, "interview")).length;
      const hired = list.filter((c) => c.stage === "hired").length;
      return { source: s, applicants: list.length, interviews, hired, rate: pct(interviews, list.length) };
    })
    .sort((a, b) => b.applicants - a.applicants);
  const maxSource = Math.max(1, ...sources.map((s) => s.applicants));

  // Time to hire
  const hires = cands.flatMap((c) => {
    const h = c.stageHistory.find((x) => x.stage === "hired");
    return h ? [days(Date.parse(h.at) - Date.parse(c.createdAt))] : [];
  });
  const avgHire = hires.length ? Math.round(hires.reduce((a, b) => a + b, 0) / hires.length) : null;

  // Average time spent in each stage
  const inStage = new Map<Stage, number[]>();
  for (const c of cands) {
    c.stageHistory.forEach((h, i) => {
      if (h.stage === "hired" || h.stage === "rejected") return;
      const end = c.stageHistory[i + 1]?.at ?? new Date().toISOString();
      const arr = inStage.get(h.stage) ?? [];
      arr.push(days(Date.parse(end) - Date.parse(h.at)));
      inStage.set(h.stage, arr);
    });
  }
  const stageTime = FUNNEL.filter((s) => s !== "hired").map((s) => {
    const arr = inStage.get(s) ?? [];
    const avg = arr.length ? Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 10) / 10 : 0;
    return { label: STAGE_LABELS[s], value: avg, display: `${avg} days`, hint: `average over ${arr.length} candidates` };
  });

  // References
  const refs = db.emails.filter((e) => ids.has(e.candidateId) && e.audience === "reference" && e.kind !== "followup");
  const answered = refs.filter((e) => e.repliedAt);
  const replyDays = answered.map((e) => days(Date.parse(e.repliedAt!) - Date.parse(e.sentAt)));
  const avgReply = replyDays.length ? Math.round((replyDays.reduce((a, b) => a + b, 0) / replyDays.length) * 10) / 10 : null;
  const followUpsSent = db.emails.filter((e) => ids.has(e.candidateId) && e.kind === "followup").length;

  // Interviews & email volume
  const bookings = db.bookings.filter((b) => ids.has(b.candidateId) && b.status !== "cancelled");
  const booked = bookings.filter((b) => b.status === "booked").length;
  const emailsSent = db.emails.filter((e) => ids.has(e.candidateId)).length;

  const tiles: [string, string, string][] = [
    ["Applicants", String(total), range === "all" ? "all time" : `last ${range} days`],
    ["Hired", String(cands.filter((c) => c.stage === "hired").length), `${pct(cands.filter((c) => c.stage === "hired").length, total)}% of applicants`],
    ["Avg. time to hire", avgHire === null ? "–" : `${avgHire} day${avgHire === 1 ? "" : "s"}`, "application → hired"],
    ["Reference reply rate", refs.length ? `${pct(answered.length, refs.length)}%` : "–", `${answered.length} of ${refs.length} replied`],
    ["Avg. reference reply time", avgReply === null ? "–" : `${avgReply} day${avgReply === 1 ? "" : "s"}`, `${followUpsSent} auto follow-ups sent`],
    ["Interviews booked", `${booked}`, `${bookings.length - booked} waiting for candidate`],
  ];

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-6">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Reports</h1>
          <p className="text-sm text-slate-500">How hiring is going: where candidates come from, where they drop out, and how long it takes.</p>
        </div>
        <nav className="flex gap-1 rounded-lg border border-slate-200 bg-white p-1 text-sm">
          {[["all", "All time"], ["90", "90 days"], ["30", "30 days"]].map(([v, l]) => (
            <a key={v} href={`/reports?range=${v}`} className={`rounded-md px-3 py-1.5 ${range === v ? "bg-indigo-600 font-semibold text-white" : "text-slate-600 hover:bg-slate-100"}`}>{l}</a>
          ))}
        </nav>
      </div>

      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        {tiles.map(([label, value, sub]) => (
          <div key={label} className="card p-4">
            <div className="text-xs text-slate-500">{label}</div>
            <div className="mt-1 text-2xl font-bold text-slate-900">{value}</div>
            <div className="mt-0.5 text-xs text-slate-500">{sub}</div>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card p-5">
          <h2 className="font-semibold">Hiring funnel</h2>
          <p className="mb-4 text-xs text-slate-500">How many applicants made it to each stage</p>
          <Bars rows={funnel} max={total} />
        </section>

        <section className="card p-5">
          <h2 className="font-semibold">Applicants per job</h2>
          <p className="mb-4 text-xs text-slate-500">Hover a bar to see how many reached interview</p>
          <Bars rows={perJob} />
        </section>

        <section className="card p-5 lg:col-span-2">
          <h2 className="font-semibold">Where the best candidates come from</h2>
          <p className="mb-4 text-xs text-slate-500">Which job sites and links bring applicants, and how many of them get to interview</p>
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="py-2">Source</th>
                <th className="py-2">Applicants</th>
                <th className="py-2 text-right">Reached interview</th>
                <th className="py-2 text-right">Interview rate</th>
                <th className="py-2 text-right">Hired</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sources.map((s) => (
                <tr key={s.source} className="hover:bg-slate-50" title={`${s.source}: ${s.applicants} applicants, ${s.interviews} reached interview, ${s.hired} hired`}>
                  <td className="py-2 font-medium">{s.source}</td>
                  <td className="py-2">
                    <span className="flex items-center gap-2">
                      <span className="h-4 rounded-r-[4px]" style={{ width: `${(s.applicants / maxSource) * 60}%`, minWidth: 4, background: "#257de0" }} />
                      <span className="text-slate-800">{s.applicants}</span>
                    </span>
                  </td>
                  <td className="py-2 text-right">{s.interviews}</td>
                  <td className="py-2 text-right font-medium">{s.rate}%</td>
                  <td className="py-2 text-right">{s.hired}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="card p-5">
          <h2 className="font-semibold">Average time in each stage</h2>
          <p className="mb-4 text-xs text-slate-500">Long bars show where candidates wait the longest</p>
          <Bars rows={stageTime} />
        </section>

        <section className="card p-5">
          <h2 className="font-semibold">Reference checks</h2>
          <p className="mb-4 text-xs text-slate-500">Reference requests sent to previous employers</p>
          <Bars
            rows={[
              { label: "Requests sent", value: refs.length },
              { label: "Replied", value: answered.length, hint: avgReply === null ? undefined : `average ${avgReply} days to reply` },
              { label: "Still waiting", value: refs.length - answered.length },
              { label: "Auto follow-ups", value: followUpsSent },
            ]}
          />
          <p className="mt-3 text-xs text-slate-500">{emailsSent} emails sent in total for these candidates.</p>
        </section>
      </div>
      <p className="mt-6 text-xs text-slate-400">Demo data: the demo candidates' stage dates are generated, so timings are illustrative.</p>
    </main>
  );
}
