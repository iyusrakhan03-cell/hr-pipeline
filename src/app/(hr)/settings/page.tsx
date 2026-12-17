import { readDb } from "@/lib/db";
import { gmailAddress, gmailConfigured } from "@/lib/mailer";
import { aiConfigured } from "@/lib/ai";
import SettingsForm from "./SettingsForm";

export default async function SettingsPage() {
  const db = await readDb();
  const s = db.settings;
  const gmail = gmailConfigured();
  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-6 py-6">
      <h1 className="text-2xl font-bold">Automations</h1>
      <p className="mb-6 text-sm text-slate-500">Choose what the app does by itself, so HR doesn't have to remember.</p>

      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <div className="card p-4 text-sm">
          <div className="font-semibold">Gmail</div>
          <div className={gmail ? "text-emerald-700" : "text-amber-700"}>{gmail ? `Connected as ${gmailAddress()}` : "Demo mode (not connected)"}</div>
        </div>
        <div className="card p-4 text-sm">
          <div className="font-semibold">Reply checking</div>
          <div className="text-slate-600">
            {!gmail
              ? "Needs Gmail. Use “Simulate a reply” on a candidate to try it."
              : s.lastInboxCheck
                ? `Last checked ${new Date(s.lastInboxCheck).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}`
                : "Not checked yet"}
          </div>
          {s.lastInboxError && <div className="text-xs text-rose-600">Last error: {s.lastInboxError}</div>}
        </div>
        <div className="card p-4 text-sm">
          <div className="font-semibold">AI (CV reading & summaries)</div>
          <div className={aiConfigured() ? "text-emerald-700" : "text-slate-600"}>{aiConfigured() ? "On" : "Off: add ANTHROPIC_API_KEY"}</div>
        </div>
      </div>

      <SettingsForm
        initial={{ followUpEnabled: s.followUpEnabled, followUpDays: s.followUpDays, autoAcknowledge: s.autoAcknowledge, stageRules: s.stageRules }}
        templates={db.templates.filter((t) => t.audience === "candidate").map((t) => ({ id: t.id, name: t.name }))}
      />

      <p className="mt-6 text-xs text-slate-500">
        Replies and follow-ups are checked every minute while someone has the app open. When the app goes online, a scheduled job
        (<code>/api/cron</code>) will run them around the clock.
      </p>
    </main>
  );
}
