"use client";

import { useSyncExternalStore } from "react";
import { LinkButton } from "@/components/link-button";
import { canRecord } from "@/lib/recorder/session";

const noChange = () => () => {};

/** The way in to recording, or why this browser can't, before anyone presses anything. */
export function StartRecording({ className = "" }: { className?: string }) {
  const able = useSyncExternalStore(noChange, canRecord, () => undefined);
  if (able === false) {
    return <p className="text-text-2">To record, open this site in Chrome, Edge or Firefox on a computer.</p>;
  }
  return (
    <LinkButton href="/record" variant="primary" className={`${className} ${able === undefined ? "invisible" : ""}`}>
      Start recording
    </LinkButton>
  );
}
