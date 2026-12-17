import Link from "next/link";
import { readDb } from "@/lib/db";

const STYLE = { sent: "bg-emerald-50 text-emerald-700", simulated: "bg-sky-50 text-sky-700", failed: "bg-rose-50 text-rose-700" } as const;

export default async function OutboxPage() {
  const db = await readDb();
  const name = (id: string) => db.candidates.find((c) => c.id === id)?.name ?? "Deleted candidate";
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-6">
      <h1 className="text-2xl font-bold">Sent emails</h1>
      <p className="mb-6 text-sm text-slate-500">Every email sent from the app, to candidates and to previous employers.</p>
      <div className="card overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3">When</th>
              <th className="px-4 py-3">Candidate</th>
              <th className="px-4 py-3">To</th>
              <th className="px-4 py-3">Subject</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {db.emails.length === 0 && (
              <tr><td colSpan={5} className="px-4 py-10 text-center text-slate-500">Nothing sent yet. Open a candidate and use “Send via Gmail”.</td></tr>
            )}
            {db.emails.map((e) => (
              <tr key={e.id} className="hover:bg-slate-50">
                <td className="whitespace-nowrap px-4 py-3 text-slate-500">
                  {new Date(e.sentAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                </td>
                <td className="px-4 py-3"><Link className="font-medium text-indigo-600" href={`/candidates/${e.candidateId}`}>{name(e.candidateId)}</Link></td>
                <td className="px-4 py-3">
                  <div>{e.audience === "reference" ? "🏢" : "👤"} {e.toName}{e.company ? ` · ${e.company}` : ""}</div>
                  <div className="text-xs text-slate-500">{e.toEmail}</div>
                </td>
                <td className="px-4 py-3">{e.subject}<div className="text-xs text-slate-400">{e.templateName}</div></td>
                <td className="px-4 py-3"><span className={`chip ${STYLE[e.status]}`} title={e.error}>{e.status}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </main>
  );
}
