"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { moveStage } from "@/app/actions";
import { STAGES, STAGE_LABELS, type EmailTemplate, type Stage } from "@/lib/types";
import QuickSendModal from "../QuickSendModal";
import BulkModal from "./BulkModal";

export type CardData = {
  id: string;
  name: string;
  stage: Stage;
  jobSlug: string;
  jobTitle: string;
  location: string;
  currentTitle: string;
  lastCompany: string;
  salary: string;
  workMode: string;
  createdAt: string;
  isNew: boolean;
  emails: number;
  unreadReplies: number;
  interview?: string;
  source: string;
};

const STAGE_COLORS: Record<Stage, string> = {
  applied: "bg-sky-500",
  screening: "bg-violet-500",
  interview: "bg-indigo-500",
  reference_check: "bg-amber-500",
  offer: "bg-emerald-500",
  hired: "bg-green-700",
  rejected: "bg-slate-400",
};

function ago(iso: string) {
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  if (d <= 0) return "today";
  if (d === 1) return "yesterday";
  return `${d}d ago`;
}

function initials(name: string) {
  return name.split(/\s+/).map((p) => p[0]).slice(0, 2).join("").toUpperCase();
}

export default function Board({
  cards: initial,
  jobs,
  templates,
}: {
  cards: CardData[];
  jobs: { slug: string; title: string }[];
  templates: EmailTemplate[];
}) {
  const router = useRouter();
  const [cards, setCards] = useState(initial);
  const [prevInitial, setPrevInitial] = useState(initial);
  if (initial !== prevInitial) {
    // Fresh data from the server (after a refresh): show it.
    setPrevInitial(initial);
    setCards(initial);
  }
  const [job, setJob] = useState("all");
  const [q, setQ] = useState("");
  const [dragId, setDragId] = useState<string | null>(null);
  const [overStage, setOverStage] = useState<Stage | null>(null);
  const [, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [ask, setAsk] = useState<{ id: string; name: string; templateId: string; stage: Stage } | null>(null);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkOpen, setBulkOpen] = useState(false);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 6000);
    return () => clearTimeout(t);
  }, [toast]);

  const visible = useMemo(() => {
    const term = q.trim().toLowerCase();
    return cards.filter(
      (c) =>
        (job === "all" || c.jobSlug === job) &&
        (!term || [c.name, c.lastCompany, c.currentTitle, c.location].some((s) => s.toLowerCase().includes(term))),
    );
  }, [cards, job, q]);

  function drop(stage: Stage) {
    const id = dragId;
    setDragId(null);
    setOverStage(null);
    if (!id) return;
    const card = cards.find((c) => c.id === id);
    if (!card || card.stage === stage) return;
    const prev = card.stage;
    setCards((cs) => cs.map((c) => (c.id === id ? { ...c, stage, isNew: false } : c)));
    startTransition(async () => {
      try {
        const r = await moveStage(id, stage);
        setError("");
        if (r.rule?.mode === "ask") setAsk({ id, name: card.name, templateId: r.rule.templateId, stage });
        if (r.autoMessage) {
          setToast(r.autoMessage);
          router.refresh();
        }
      } catch {
        setCards((cs) => cs.map((c) => (c.id === id ? { ...c, stage: prev } : c)));
        setError("Couldn't move that candidate. Please try again.");
      }
    });
  }

  function toggle(id: string) {
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  }

  function selectColumn(stage: Stage) {
    const ids = visible.filter((c) => c.stage === stage).map((c) => c.id);
    setSelected((s) => {
      const all = ids.every((id) => s.has(id));
      const n = new Set(s);
      ids.forEach((id) => (all ? n.delete(id) : n.add(id)));
      return n;
    });
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <input className="input max-w-xs" placeholder="Search name, company, location…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="input max-w-xs" value={job} onChange={(e) => setJob(e.target.value)}>
          <option value="all">All roles</option>
          {jobs.map((j) => (
            <option key={j.slug} value={j.slug}>{j.title}</option>
          ))}
        </select>
        <button
          className={selecting ? "btn-primary" : "btn-secondary"}
          onClick={() => {
            setSelecting((s) => !s);
            setSelected(new Set());
          }}
        >
          {selecting ? "Done selecting" : "☑ Select to email a group"}
        </button>
        {selecting && (
          <>
            <span className="text-sm text-slate-600">{selected.size} selected</span>
            <button className="btn-primary" disabled={selected.size === 0} onClick={() => setBulkOpen(true)}>
              ✉ Email selected
            </button>
          </>
        )}
        {error && <span className="text-sm text-rose-600">{error}</span>}
      </div>

      <div className="flex gap-4 overflow-x-auto pb-4">
        {STAGES.map((stage) => {
          const col = visible.filter((c) => c.stage === stage);
          return (
            <div
              key={stage}
              onDragOver={(e) => {
                e.preventDefault();
                setOverStage(stage);
              }}
              onDragLeave={() => setOverStage((s) => (s === stage ? null : s))}
              onDrop={() => drop(stage)}
              className={`flex w-72 shrink-0 flex-col rounded-xl border p-2 transition ${
                overStage === stage ? "border-indigo-400 bg-indigo-50" : "border-slate-200 bg-slate-100/70"
              }`}
            >
              <div className="mb-2 flex items-center gap-2 px-2 py-1">
                <span className={`h-2.5 w-2.5 rounded-full ${STAGE_COLORS[stage]}`} />
                <span className="text-sm font-semibold text-slate-700">{STAGE_LABELS[stage]}</span>
                {selecting && col.length > 0 && (
                  <button className="text-xs text-indigo-600 hover:underline" onClick={() => selectColumn(stage)}>select all</button>
                )}
                <span className="ml-auto rounded-full bg-white px-2 text-xs font-medium text-slate-500">{col.length}</span>
              </div>
              <div className="flex min-h-24 flex-col gap-2">
                {col.map((c) => {
                  const inner = (
                    <>
                      <div className="flex items-start gap-2">
                        {selecting ? (
                          <input type="checkbox" className="mt-2 h-4 w-4" checked={selected.has(c.id)} readOnly />
                        ) : (
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-700">
                            {initials(c.name)}
                          </span>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate font-semibold">{c.name}</span>
                            {c.isNew && <span className="chip bg-indigo-600 text-white">New</span>}
                          </div>
                          <div className="truncate text-xs text-slate-500">{c.jobTitle}</div>
                        </div>
                      </div>
                      <div className="mt-2 space-y-0.5 text-xs text-slate-600">
                        {c.lastCompany && <div className="truncate">🏢 {c.currentTitle ? `${c.currentTitle} · ` : ""}{c.lastCompany}</div>}
                        <div className="truncate">📍 {c.location} · {c.workMode}</div>
                        {c.salary && <div className="truncate">💰 {c.salary}</div>}
                        {c.interview && <div className="truncate font-medium text-indigo-700">📅 Interview {c.interview}</div>}
                      </div>
                      <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
                        <span>{c.source} · {ago(c.createdAt)}</span>
                        <span className="flex items-center gap-2">
                          {c.unreadReplies > 0 && (
                            <span className="chip bg-rose-500 text-white" title="Unread replies">💬 {c.unreadReplies} new</span>
                          )}
                          {c.emails > 0 && <span>✉ {c.emails}</span>}
                        </span>
                      </div>
                    </>
                  );
                  return selecting ? (
                    <button
                      key={c.id}
                      onClick={() => toggle(c.id)}
                      className={`card block p-3 text-left transition ${selected.has(c.id) ? "border-indigo-500 ring-2 ring-indigo-200" : "hover:border-indigo-300"}`}
                    >
                      {inner}
                    </button>
                  ) : (
                    <Link
                      key={c.id}
                      href={`/candidates/${c.id}`}
                      draggable
                      onDragStart={() => setDragId(c.id)}
                      onDragEnd={() => {
                        setDragId(null);
                        setOverStage(null);
                      }}
                      className={`card block cursor-grab p-3 transition hover:border-indigo-300 hover:shadow ${dragId === c.id ? "opacity-40" : ""}`}
                    >
                      {inner}
                    </Link>
                  );
                })}
                {col.length === 0 && <div className="px-2 py-6 text-center text-xs text-slate-400">Drop candidates here</div>}
              </div>
            </div>
          );
        })}
      </div>

      {ask && (
        <QuickSendModal
          candidateId={ask.id}
          candidateName={ask.name}
          templateId={ask.templateId}
          stageLabel={STAGE_LABELS[ask.stage]}
          onClose={(msg) => {
            setAsk(null);
            if (msg) {
              setToast(msg);
              router.refresh();
            }
          }}
        />
      )}
      {bulkOpen && (
        <BulkModal
          candidateIds={[...selected]}
          templates={templates}
          onClose={(done) => {
            setBulkOpen(false);
            if (done) {
              setSelecting(false);
              setSelected(new Set());
              router.refresh();
            }
          }}
        />
      )}
      {toast && <div className="fixed bottom-5 left-5 z-50 max-w-md rounded-xl bg-slate-900 px-4 py-3 text-sm text-white shadow-lg">{toast}</div>}
    </div>
  );
}
