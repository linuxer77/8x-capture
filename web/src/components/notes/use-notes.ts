import { useCallback, useEffect, useState } from "react";
import { api, type Notes } from "@/lib/api";

const NONE: Notes = { lines: [], can_ask: false };

async function getNotes(shareId?: string) {
  if (!shareId) return;
  const { data } = await api
    .GET("/v1/share/{share_id}/notes", { params: { path: { share_id: shareId } } })
    .catch(() => ({ data: undefined }));
  return data;
}

/** A video's transcript and plan. Looks again by itself while one is being made. */
export function useNotes(shareId?: string) {
  const [notes, setNotes] = useState<Notes>();
  const working = notes?.transcript === "working" || notes?.plan === "working";

  const load = useCallback(
    () =>
      getNotes(shareId).then((next) => {
        // If it can't be reached, what's already shown is still right.
        setNotes((before) => next ?? before ?? NONE);
      }),
    [shareId],
  );

  useEffect(() => void load(), [load]);

  useEffect(() => {
    if (!working) return;
    const timer = setInterval(() => void load(), 2000);
    return () => clearInterval(timer);
  }, [load, working]);

  return { notes, load };
}
