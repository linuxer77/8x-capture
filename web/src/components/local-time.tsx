"use client";

import { useSyncExternalStore } from "react";
import { when } from "@/lib/format";

const never = () => () => {};

/** Text in the visitor's own time zone, which the server doesn't know. */
export function useLocal(text: () => string) {
  return useSyncExternalStore(never, text, () => "\u00a0");
}

export function LocalTime({ at }: { at: string }) {
  const text = useLocal(() => when(Date.parse(at)));
  return <time dateTime={at}>{text}</time>;
}
