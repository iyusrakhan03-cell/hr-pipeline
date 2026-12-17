"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { addNote, moveStage } from "@/app/actions";
import { STAGES, STAGE_LABELS, type Stage } from "@/lib/types";
import QuickSendModal from "../../QuickSendModal";

export function StageSelect({ id, name, stage }: { id: string; name: string; stage: Stage }) {
  const [value, setValue] = useState(stage);
  const [pending, start] = useTransition();
  const [ask, setAsk] = useState<{ templateId: string; stage: Stage } | null>(null);
  const [toast, setToast] = useState("");
  const router = useRouter();
  return (
    <>
      <select
        className="input w-auto font-semibold"
        value={value}
        disabled={pending}
        onChange={(e) => {
          const s = e.target.value as Stage;
          setValue(s);
          start(async () => {
            const r = await moveStage(id, s);
            if (r.rule?.mode === "ask") setAsk({ templateId: r.rule.templateId, stage: s });
            if (r.autoMessage) setToast(r.autoMessage);
            router.refresh();
          });
        }}
      >
        {STAGES.map((s) => (
          <option key={s} value={s}>{STAGE_LABELS[s]}</option>
        ))}
      </select>
      {ask && (
        <QuickSendModal
          candidateId={id}
          candidateName={name}
          templateId={ask.templateId}
          stageLabel={STAGE_LABELS[ask.stage]}
          onClose={(msg) => {
            setAsk(null);
            if (msg) setToast(msg);
            router.refresh();
          }}
        />
      )}
      {toast && (
        <div className="fixed bottom-5 left-5 z-50 max-w-md rounded-xl bg-slate-900 px-4 py-3 text-sm text-white shadow-lg" onClick={() => setToast("")}>
          {toast}
        </div>
      )}
    </>
  );
}

export function NoteBox({ id }: { id: string }) {
  const [text, setText] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  const save = () =>
    start(async () => {
      await addNote(id, text);
      setText("");
      router.refresh();
    });
  return (
    <div className="flex gap-2">
      <input
        className="input"
        placeholder="Add a note (e.g. 'Called referee, positive')"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && text.trim() && save()}
      />
      <button className="btn-secondary" disabled={pending || !text.trim()} onClick={save}>
        Add
      </button>
    </div>
  );
}
