import { COMPANY_NAME } from "@/lib/templates";

export default function ApplyShell({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <div className="flex-1">
      <header className="bg-gradient-to-br from-indigo-700 to-indigo-500 text-white">
        <div className="mx-auto max-w-3xl px-6 pb-16 pt-10">
          <p className="text-sm font-medium uppercase tracking-widest text-indigo-200">{COMPANY_NAME} · Careers</p>
          <h1 className="mt-2 text-3xl font-bold">{title}</h1>
          {subtitle && <p className="mt-2 text-indigo-100">{subtitle}</p>}
        </div>
      </header>
      <main className="mx-auto -mt-10 max-w-3xl px-4 pb-16 sm:px-6">{children}</main>
    </div>
  );
}
