"use client";

import { useSyncExternalStore } from "react";
import { when } from "@/lib/format";

const never = () => () => {};

/** The visitor's own time zone, which the server doesn't know. */
export function LocalTime({ at }: { at: string }) {
  const text = useSyncExternalStore(
    never,
    () => when(Date.parse(at)),
    () => "\u00a0",
  );
  return <time dateTime={at}>{text}</time>;
}
