import Link from "next/link";
import { logout, resetDemo } from "@/app/actions";
import { gmailAddress, gmailConfigured } from "@/lib/mailer";
import { aiConfigured } from "@/lib/ai";
import NavLinks from "./NavLinks";
import AutomationPoller from "./AutomationPoller";

export const dynamic = "force-dynamic";

export default function HrLayout({ children }: { children: React.ReactNode }) {
  const gmail = gmailConfigured();
  const ai = aiConfigured();
  return (
    <div className="flex flex-1 flex-col">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-[1600px] items-center gap-5 px-6 py-3">
          <Link href="/dashboard" className="flex shrink-0 items-center gap-2 font-semibold">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">H</span>
            Hiring Pipeline
          </Link>
          <NavLinks />
          <div className="ml-auto flex shrink-0 items-center gap-3 text-sm">
            <span
              className={`chip ${gmail ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}
              title={gmail ? `Sending as ${gmailAddress()}` : "Add GMAIL_USER and GMAIL_APP_PASSWORD to send real emails"}
            >
              ● Gmail {gmail ? "connected" : "demo mode"}
            </span>
            <span
              className={`chip ${ai ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}
              title={ai ? "AI summaries and CV reading are on" : "Add ANTHROPIC_API_KEY for AI summaries and CV reading"}
            >
              ● AI {ai ? "on" : "off"}
            </span>
            <AutomationPoller gmail={gmail} />
            <form action={resetDemo}>
              <button className="text-slate-500 hover:text-slate-800" title="Put the demo candidates back and clear emails">Reset demo</button>
            </form>
            <form action={logout}>
              <button className="text-slate-500 hover:text-slate-800">Sign out</button>
            </form>
          </div>
        </div>
      </header>
      {children}
    </div>
  );
}
