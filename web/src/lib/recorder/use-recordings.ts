"use client";

import { useEffect, useState } from "react";
import { listRecordings, onRecordingsChange, recordingsInUse, type LocalRecording } from "./store";

export type LocalLists = {
  unfinished: LocalRecording[];
  finished: LocalRecording[];
  /** Being recorded or prepared right now, here or in another tab. */
  busy: LocalRecording[];
};

/** Recordings kept in this browser. Undefined while loading, null if they can't be read. */
export function useRecordings() {
  const [lists, setLists] = useState<LocalLists | null>();

  useEffect(() => {
    let current = true;
    const load = async () => {
      try {
        const [all, inUse] = await Promise.all([listRecordings(), recordingsInUse()]);
        if (!current) return;
        const free = all.filter(({ id }) => !inUse.has(id));
        setLists({
          busy: all.filter(({ id }) => inUse.has(id)),
          unfinished: free.filter(({ state }) => state !== "ready"),
          finished: free.filter(({ state }) => state === "ready"),
        });
      } catch {
        if (current) setLists(null);
      }
    };
    void load();
    const stop = onRecordingsChange(load);
    window.addEventListener("focus", load);
    return () => {
      current = false;
      stop();
      window.removeEventListener("focus", load);
    };
  }, []);

  return lists;
}
