"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { runAutomationsNow } from "@/app/actions";

/** While HR has the app open: check Gmail for replies and send due follow-ups every minute. */
export default function AutomationPoller({ gmail }: { gmail: boolean }) {
  const router = useRouter();
  const [toast, setToast] = useState("");
  const [checking, setChecking] = useState(false);
  const busy = useRef(false);

  const run = useCallback(
    async (force = false) => {
      if (busy.current) return;
      busy.current = true;
      setChecking(force);
      try {
        const r = await runAutomationsNow(force);
        const parts = [];
        if (r.repliesFound) parts.push(`${r.repliesFound} new repl${r.repliesFound === 1 ? "y" : "ies"}`);
        if (r.followUpsSent) parts.push(`${r.followUpsSent} automatic follow-up${r.followUpsSent === 1 ? "" : "s"} sent`);
        if (parts.length) {
          setToast(parts.join(" · "));
          router.refresh();
        } else if (force) {
          setToast(r.inboxError ? `Inbox check failed: ${r.inboxError}` : "No new replies");
        }
      } catch {
        // signed out or offline: try again next tick
      } finally {
        busy.current = false;
        setChecking(false);
      }
    },
    [router],
  );

  useEffect(() => {
    const first = setTimeout(() => run(), 1500);
    const id = setInterval(() => run(), 60000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [run]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 6000);
    return () => clearTimeout(t);
  }, [toast]);

  return (
    <>
      <button
        onClick={() => run(true)}
        className="text-slate-500 hover:text-slate-800"
        title={gmail ? "Check Gmail for replies now" : "Run follow-ups now (Gmail not connected, so no inbox to check)"}
        disabled={checking}
      >
        {checking ? "Checking…" : "↻ Check replies"}
      </button>
      {toast &&
        createPortal(
          <div className="fixed bottom-5 right-5 z-50 rounded-xl bg-slate-900 px-4 py-3 text-sm text-white shadow-lg">{toast}</div>,
          document.body,
        )}
    </>
  );
}
