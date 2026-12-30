import { useEffect, useRef, useState } from "react";
import type { Edits } from "@/lib/edits";
import type { Found } from "@/lib/find/find";
import type { LocalRecording } from "@/lib/recorder/store";

export type Finding = { state: "looking"; share: number } | { state: "failed" } | { state: "done"; found: Found[] };

/**
 * Finds private details and hides all of them at once, as one step that can be undone. The
 * person then shows what's fine to show, so forgetting to check can't leave anything open.
 */
export function useFind(recording: LocalRecording, edits: Edits, commit: (edits: Edits) => void, locked: boolean) {
  const [finding, setFinding] = useState<Finding>();
  const search = useRef<AbortController>(undefined);
  const latest = useRef({ edits, commit });
  useEffect(() => {
    latest.current = { edits, commit };
  });
  useEffect(() => () => search.current?.abort(), []);
  useEffect(() => {
    if (locked) search.current?.abort();
  }, [locked]);

  async function start() {
    const control = new AbortController();
    search.current = control;
    setFinding({ state: "looking", share: 0 });
    try {
      const [{ findPrivate }, { notHidden }] = await Promise.all([
        import("@/lib/find/find"),
        import("@/lib/find/suggest"),
      ]);
      const all = await findPrivate(recording, control.signal, (share) => setFinding({ state: "looking", share }));
      control.signal.throwIfAborted();
      const { edits, commit } = latest.current;
      const found = notHidden(all, edits);
      if (found.length) commit({ ...edits, masks: [...edits.masks, ...found.flatMap(({ masks }) => masks)] });
      setFinding({ state: "done", found });
    } catch (error) {
      if (control.signal.aborted) return setFinding(undefined);
      console.error("Looking for private details failed:", error);
      setFinding({ state: "failed" });
    }
  }

  return {
    finding,
    start: () => void start(),
    cancel: () => search.current?.abort(),
    close: () => setFinding(undefined),
  };
}
