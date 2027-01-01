import { useState } from "react";
import { type Edits, editsOf } from "@/lib/edits";
import { type LocalRecording, updateRecording } from "@/lib/recorder/store";

const MOST_STEPS = 100;

/** The edits to one recording, with undo. Each finished change is saved on this computer, except to a sample. */
export function useEdits(recording: LocalRecording) {
  const [history, setHistory] = useState(() => ({
    past: [] as Edits[],
    now: editsOf(recording),
    next: [] as Edits[],
  }));
  /** What's shown during a drag. It becomes one step when the drag ends. */
  const [draft, setDraft] = useState<Edits>();
  const [unsaved, setUnsaved] = useState(false);

  function show(next: typeof history) {
    setHistory(next);
    setDraft(undefined);
    if (recording.sample) return;
    updateRecording(recording.id, { edits: next.now }).then(
      () => setUnsaved(false),
      () => setUnsaved(true),
    );
  }

  const { past, now, next } = history;
  return {
    edits: draft ?? now,
    unsaved,
    preview: setDraft,
    commit(edits: Edits) {
      if (JSON.stringify(edits) === JSON.stringify(now)) return setDraft(undefined);
      show({ past: [...past, now].slice(-MOST_STEPS), now: edits, next: [] });
    },
    undo: past.length ? () => show({ past: past.slice(0, -1), now: past.at(-1)!, next: [now, ...next] }) : undefined,
    redo: next.length ? () => show({ past: [...past, now], now: next[0], next: next.slice(1) }) : undefined,
  };
}
