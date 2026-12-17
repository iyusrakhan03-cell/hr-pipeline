"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/dashboard", label: "Pipeline" },
  { href: "/reports", label: "Reports" },
  { href: "/jobs", label: "Jobs & links" },
  { href: "/templates", label: "Templates" },
  { href: "/outbox", label: "Emails" },
  { href: "/settings", label: "Automations" },
];

export default function NavLinks() {
  const path = usePathname();
  return (
    <nav className="flex gap-1 text-sm">
      {LINKS.map((l) => {
        const active = path === l.href || (l.href === "/dashboard" && path.startsWith("/candidates"));
        return (
          <Link
            key={l.href}
            href={l.href}
            className={`rounded-lg px-3 py-1.5 font-medium ${active ? "bg-indigo-50 text-indigo-700" : "text-slate-600 hover:bg-slate-100"}`}
          >
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}
