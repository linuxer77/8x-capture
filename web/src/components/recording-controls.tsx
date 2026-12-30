"use client";

import { Pause, Play, Square } from "lucide-react";
import { useEffect } from "react";
import { createPortal } from "react-dom";
import { BookmarkMark, bookmarkLabels } from "@/components/bookmark-mark";
import { Button } from "@/components/button";
import { Level } from "@/components/level";
import type { BookmarkLabel } from "@/lib/edits";
import { clock } from "@/lib/format";
import { pageKey } from "@/lib/keys";
import { recorder, type Session } from "@/lib/recorder/session";

export type Live = Extract<Session, { elapsedMs: number }>;

export function RecordingState({ live }: { live: Live }) {
  const paused = live.phase === "paused";
  return (
    <span className="flex items-center gap-2 text-small">
      <span
        aria-hidden
        className={`size-2.5 rounded-full ${paused ? "ring-2 ring-inset ring-record" : "bg-record"} ${
          live.phase === "recording" ? "recording-pulse" : ""
        }`}
      />
      {paused ? "Paused" : live.phase === "saving" ? "Saving…" : "Recording"}
    </span>
  );
}

export function Sound({ live }: { live: Live }) {
  if (live.mic === "none") return <span className="text-small text-text-2">Mic off</span>;
  if (live.mic === "lost") return <span className="text-small text-warning">Mic disconnected</span>;
  if (live.mic === "silent") return <span className="text-small text-warning">No sound from mic</span>;
  return <Level analyser={live.phase === "recording" ? live.analyser : undefined} />;
}

export function PauseButton({ live, small = false }: { live: Live; small?: boolean }) {
  const paused = live.phase === "paused";
  const Icon = paused ? Play : Pause;
  return (
    <Button
      onClick={paused ? recorder.resume : recorder.pause}
      disabled={live.phase === "saving"}
      aria-label={small ? (paused ? "Resume" : "Pause") : undefined}
      variant={small ? "icon" : "secondary"}
      className={small ? "" : "w-28"}
    >
      <Icon aria-hidden size={16} strokeWidth={1.5} />
      {!small && (paused ? "Resume" : "Pause")}
    </Button>
  );
}

export function StopButton({ live, onStop }: { live: Live; onStop?: () => void }) {
  return (
    <Button
      variant="primary"
      disabled={live.phase === "saving"}
      onClick={() => {
        onStop?.();
        recorder.stop();
      }}
    >
      <Square aria-hidden size={12} fill="currentColor" strokeWidth={0} />
      Stop
    </Button>
  );
}

const keys: Record<string, BookmarkLabel> = { b: "bug", c: "change", d: "decision" };

/** Marks this moment. B, C and D do the same while `target` has the focus. */
export function BookmarkButtons({ live, target = window }: { live: Live; target?: Window }) {
  useEffect(() => {
    const listener = (event: KeyboardEvent) => {
      const label = keys[pageKey(event) ?? ""];
      if (label && !event.repeat) recorder.mark(label);
    };
    target.document.addEventListener("keydown", listener);
    return () => target.document.removeEventListener("keydown", listener);
  }, [target]);

  return (
    <div className="grid w-full grid-cols-3 gap-2" role="group" aria-label="Bookmark this moment">
      {Object.entries(keys).map(([key, label]) => (
        <Button
          key={label}
          onClick={() => recorder.mark(label)}
          disabled={live.phase === "saving"}
          aria-keyshortcuts={key.toUpperCase()}
          title={`${bookmarkLabels[label]} (${key.toUpperCase()})`}
          className="gap-2! px-2! text-small!"
        >
          <BookmarkMark label={label} size={10} />
          {live.marked?.label === label ? `Saved ${clock(live.marked.at * 1000)}` : bookmarkLabels[label]}
        </Button>
      ))}
    </div>
  );
}

/** The same controls in a small window that stays above other apps. */
export function FloatingControls({ session, target }: { session: Session; target: Window }) {
  return createPortal(
    <div className="flex h-dvh flex-col justify-center gap-3 overflow-hidden bg-surface px-4 whitespace-nowrap">
      {"elapsedMs" in session ? (
        <>
          <div className="flex items-center justify-between gap-4">
          <RecordingState live={session} />
          <span className="font-mono text-small tabular-nums">{clock(session.elapsedMs)}</span>
          <Sound live={session} />
          <span className="flex gap-2">
            <PauseButton live={session} small />
            <StopButton live={session} onStop={() => window.focus()} />
          </span>
          </div>
          <BookmarkButtons live={session} target={target} />
        </>
      ) : (
        <p className="text-small text-text-2">Choose what to record in the browser window.</p>
      )}
    </div>,
    target.document.body,
  );
}
