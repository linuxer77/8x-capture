"use client";

import { type ReactNode, useState } from "react";
import { clock } from "@/lib/format";

export type Mark = {
  at_ms: number;
  /** Who or what it is, such as "Bug" or someone's name. */
  title: string;
  /** What was written there. */
  text: string;
  icon: ReactNode;
};
type Row = { plural: string; marks: Mark[] };

type MarkersProps = {
  /** Above the timeline. Their cards also open when the video gets there. */
  bookmarks: Mark[];
  /** Below it. Their cards open when they're pointed at or pressed. */
  comments: Mark[];
  durationMs: number;
  /** Where the video is, or nothing before it has started. */
  ms?: number;
  /** Leaves room for captions, which are at the bottom of the picture too. */
  high: boolean;
  onSeek: (to: number) => void;
};

/** Closer together than this share of the timeline, they'd overlap, so they become a number. */
const NEAR = 0.03;
/** Long enough to read a short note. */
const SHOWN_MS = 4000;
const MOST = 4;

function group(marks: Mark[], durationMs: number) {
  const groups: Mark[][] = [];
  for (const mark of marks) {
    const last = groups.at(-1);
    if (last && (mark.at_ms - last[0].at_ms) / durationMs < NEAR) last.push(mark);
    else groups.push([mark]);
  }
  return groups;
}

/** What's marked on the timeline, and a card with what was written there. */
export function Markers({ bookmarks, comments, durationMs, ms, high, onSeek }: MarkersProps) {
  /** Keys, because the marks are made again on every frame. */
  const [pointed, setPointed] = useState<string>();
  const [pressed, setPressed] = useState<string>();
  const rows: Row[] = [
    { plural: "bookmarks", marks: bookmarks },
    { plural: "comments", marks: comments },
  ];
  const all = rows.flatMap(({ plural, marks }) =>
    group(marks, durationMs).map((marks) => ({ key: `${plural}-${marks[0].at_ms}`, plural, marks, at: marks[0].at_ms })),
  );
  const near = ({ at, marks }: (typeof all)[number]) =>
    ms !== undefined && ms >= at && ms < marks[marks.length - 1].at_ms + SHOWN_MS;
  const open =
    all.find(({ key }) => key === pointed) ??
    all.find((one) => one.key === pressed && near(one)) ??
    all.findLast((one) => one.plural === "bookmarks" && near(one));
  const share = open && Math.min(100, (open.at / durationMs) * 100);

  return (
    <>
      {open && (
        // Moved back by the same share of its own width, so it never leaves the timeline.
        // The buttons already say all of this to screen readers.
        <div
          key={open.key}
          aria-hidden
          data-card
          style={{ left: `${share}%`, transform: `translateX(-${share}%)` }}
          className={`appear pointer-events-none absolute bottom-full z-10 grid w-max max-w-[min(22rem,100%)] gap-3 rounded-panel bg-raised px-4 py-3 text-small shadow-[0_12px_40px_rgb(0_0_0/0.5)] ring-1 ring-line-strong ${high ? "mb-20" : "mb-3"}`}
        >
          {open.marks.slice(0, MOST).map(({ at_ms, title, text, icon }, index) => (
            <div key={index} className="min-w-0">
              <p className="flex items-center gap-2 font-medium">
                {icon}
                <span className="truncate">{title}</span>
                <span className="font-mono font-normal text-text-2 tabular-nums">{clock(at_ms)}</span>
              </p>
              {text && <p className="mt-1 line-clamp-6 text-body whitespace-pre-line wrap-anywhere">{text}</p>}
            </div>
          ))}
          {open.marks.length > MOST && <p className="text-text-2">and {open.marks.length - MOST} more</p>}
        </div>
      )}
      {all.map(({ key, plural, marks, at }) => {
        const [{ title, text, icon }] = marks;
        const several = marks.length > 1;
        const below = plural === "comments";
        return (
          <button
            key={key}
            type="button"
            aria-label={
              several ? `${marks.length} ${plural} from ${clock(at)}` : `${title} at ${clock(at)}${text ? `: ${text}` : ""}`
            }
            onPointerEnter={(event) => event.pointerType === "mouse" && setPointed(key)}
            onPointerLeave={() => setPointed(undefined)}
            onFocus={(event) => event.currentTarget.matches(":focus-visible") && setPointed(key)}
            onBlur={() => setPointed(undefined)}
            onClick={() => {
              setPressed(key);
              onSeek(at / 1000);
            }}
            style={{ left: `${(at / durationMs) * 100}%` }}
            className={`absolute z-1 flex h-6 min-w-6 -translate-x-1/2 items-center justify-center gap-1 rounded-small px-1 font-mono text-[0.6875rem] ${below ? "-bottom-2" : "-top-2"} ${key === open?.key ? "bg-text text-canvas" : "hover:bg-raised"}`}
          >
            {(!several || below) && icon}
            {several && marks.length}
          </button>
        );
      })}
    </>
  );
}
