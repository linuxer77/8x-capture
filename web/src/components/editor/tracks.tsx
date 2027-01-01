"use client";

import { Slider, SliderControl, SliderIndicator, SliderThumb, SliderTrack } from "@ui-sdk/react/slider";
import type { KeyboardEvent, PointerEvent, ReactNode } from "react";
import { BookmarkMark, bookmarkLabels } from "@/components/bookmark-mark";
import { startDrag } from "@/lib/drag";
import { type Bookmark, type Drawing, type Edits, type Mask, moveDrawing, SHORTEST, spanOf } from "@/lib/edits";
import { clock, exactTime } from "@/lib/format";

const between = (value: number, least: number, most: number) => Math.min(Math.max(value, least), most);
const tenth = (seconds: number) => Math.round(seconds * 10) / 10;

export type Span = { start: number; end: number };

/** Turns an arrow key into seconds: a tenth, or a second with Shift. */
function secondsFor(event: KeyboardEvent) {
  const way = event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0;
  if (!way || event.ctrlKey || event.metaKey || event.altKey) return 0;
  event.preventDefault();
  return way * (event.shiftKey ? 1 : 0.1);
}

type BarProps = {
  name: string;
  span: Span;
  duration: number;
  selected?: boolean;
  /** One of several in a row: its ends only show once it's selected. */
  part?: boolean;
  /** Without this, only the ends can be moved. */
  onSelect?: () => void;
  onDrag: (event: PointerEvent<HTMLElement>, change: (seconds: number) => Span) => void;
  onStep: (span: Span) => void;
  children: ReactNode;
};

/** A stretch of time with an end to pull on each side. */
function Bar({ name, span, duration, selected, part, onSelect, onDrag, onStep, children }: BarProps) {
  const { start, end } = span;
  const pull = {
    start: (by: number) => ({ start: tenth(between(start + by, 0, end - SHORTEST)), end }),
    end: (by: number) => ({
      start,
      // The very end isn't a round number, and has to stay reachable.
      end: end + by >= duration - 0.05 ? duration : tenth(Math.max(end + by, start + SHORTEST)),
    }),
  };
  const slide = (by: number) => {
    const from = tenth(between(start + by, 0, duration - (end - start)));
    return { start: from, end: Math.min(duration, from + end - start) };
  };
  const look = selected ? "bg-text text-canvas" : "bg-line-strong text-text hover:bg-control-line";

  const handle = (side: "start" | "end") => (
    <div
      role="slider"
      tabIndex={0}
      aria-label={`${name}, ${side}`}
      aria-valuemin={0}
      aria-valuemax={duration}
      aria-valuenow={span[side]}
      aria-valuetext={exactTime(span[side])}
      onPointerDown={(event) => {
        event.currentTarget.focus();
        onSelect?.();
        onDrag(event, pull[side]);
      }}
      onKeyDown={(event) => {
        const by = secondsFor(event);
        if (by) onStep(pull[side](by));
      }}
      className={`absolute inset-y-0 z-1 flex w-3 cursor-ew-resize touch-none items-center justify-center before:absolute before:-inset-x-1.5 before:inset-y-0 pointer-coarse:before:-inset-x-4 ${look} ${
        side === "start" ? "right-full rounded-l-small" : "left-full rounded-r-small"
      }`}
    >
      <span aria-hidden className="h-3 w-px bg-current" />
    </div>
  );

  const ends = !part || selected;
  return (
    <div
      className={`absolute inset-y-0 ${selected ? "z-1" : ""}`}
      style={{ left: `${(start / duration) * 100}%`, width: `${((end - start) / duration) * 100}%` }}
    >
      {ends && handle("start")}
      {onSelect ? (
        <button
          type="button"
          data-arrows
          data-bar
          aria-pressed={selected}
          aria-label={`${name}, ${exactTime(start)} to ${exactTime(end)}. Move with the arrow keys`}
          onFocus={onSelect}
          onPointerDown={(event) => {
            onSelect();
            onDrag(event, slide);
          }}
          onKeyDown={(event) => {
            const by = secondsFor(event);
            if (by) onStep(slide(by));
          }}
          className={`flex size-full cursor-grab touch-none items-center overflow-hidden px-1 text-small whitespace-nowrap active:cursor-grabbing ${look}`}
        >
          <span className="truncate">{children}</span>
        </button>
      ) : (
        <div className="flex size-full items-center overflow-hidden border-y-2 border-line-strong px-2 text-small whitespace-nowrap text-text-2">
          <span className="truncate">{children}</span>
        </div>
      )}
      {ends && handle("end")}
    </div>
  );
}

type TracksProps = {
  edits: Edits;
  duration: number;
  time: number;
  names: Map<string, string>;
  selected?: string;
  locked: boolean;
  onSelect: (id: string) => void;
  onSeek: (time: number) => void;
  preview: (edits: Edits | undefined) => void;
  commit: (edits: Edits) => void;
};

export function Tracks({ edits, duration, time, names, selected, locked, onSelect, onSeek, preview, commit }: TracksProps) {
  /** Changes edits while the pointer moves, and keeps them when it lets go. */
  function drag(event: PointerEvent<HTMLElement>, change: (seconds: number) => Edits, watch?: (edits: Edits) => number) {
    const width = event.currentTarget.closest("[data-scale]")!.getBoundingClientRect().width;
    const before = time;
    let last: Edits | undefined;
    startDrag(
      event,
      (dx) => {
        last = change((dx / width) * duration);
        preview(last);
        // The picture shows where the cut will be.
        if (watch) onSeek(watch(last));
      },
      (moved) => {
        if (moved && last) return commit(last);
        preview(undefined);
        if (last) onSeek(before);
      },
    );
  }

  const withMask = (mask: Mask, span: Span) => ({
    ...edits,
    masks: edits.masks.map((other) => (other.id === mask.id ? { ...mask, ...span } : other)),
  });
  const withDrawing = (drawing: Drawing, span: Span) => ({
    ...edits,
    drawings: edits.drawings.map((other) => (other.id === drawing.id ? moveDrawing(drawing, span) : other)),
  });
  const withBookmark = (bookmark: Bookmark, by: number) => ({
    ...edits,
    bookmarks: edits.bookmarks.map((other) =>
      other.id === bookmark.id ? { ...bookmark, at: tenth(between(bookmark.at + by, 0, duration)) } : other,
    ),
  });
  const trimEnd = (next: Edits) => (next.start !== edits.start ? next.start : Math.max(next.start, next.end - 0.05));

  /** Pressing an empty part of the timeline goes there, and dragging keeps going. */
  function scrub(event: PointerEvent<HTMLDivElement>) {
    if ((event.target as HTMLElement).closest("button, [role=slider], [data-position]")) return;
    const box = event.currentTarget.getBoundingClientRect();
    const at = (x: number) => between(((x - box.left) / box.width) * duration, 0, duration);
    const from = event.clientX;
    onSeek(at(from));
    startDrag(
      event,
      (dx) => onSeek(at(from + dx)),
      () => {},
    );
  }

  const share = (seconds: number) => `${(seconds / duration) * 100}%`;
  return (
    <div className="rounded-panel bg-surface px-5 pt-2 pb-4 ring-1 ring-line sm:px-6">
      <div data-scale className="relative touch-pan-y" onPointerDown={scrub}>
        {edits.bookmarks.length > 0 && (
          <div className="relative h-7" inert={locked}>
            {edits.bookmarks.map((bookmark) => (
              <button
                key={bookmark.id}
                type="button"
                data-arrows
                title={bookmark.note || bookmarkLabels[bookmark.label]}
                aria-label={`${bookmarkLabels[bookmark.label]} at ${exactTime(bookmark.at)}. Move with the arrow keys`}
                aria-pressed={selected === bookmark.id}
                onFocus={() => onSelect(bookmark.id)}
                onClick={() => onSeek(bookmark.at)}
                onPointerDown={(event) => {
                  onSelect(bookmark.id);
                  drag(event, (by) => withBookmark(bookmark, by));
                }}
                onKeyDown={(event) => {
                  const by = secondsFor(event);
                  if (by) commit(withBookmark(bookmark, by));
                }}
                style={{ left: share(bookmark.at) }}
                className={`absolute top-0.5 grid size-6 -translate-x-1/2 cursor-grab touch-none place-items-center rounded-small active:cursor-grabbing ${
                  selected === bookmark.id ? "bg-text text-canvas" : "hover:bg-raised"
                }`}
              >
                <BookmarkMark label={bookmark.label} size={14} />
              </button>
            ))}
          </div>
        )}
        <Slider
          value={between(time, 0, duration)}
          onValueChange={(value) => onSeek(value as number)}
          min={0}
          max={duration}
          step={0.1}
          largeStep={5}
          format={(value: number) => `${clock(value * 1000)} of ${clock(duration * 1000)}`}
        >
          <SliderControl data-position className="group flex h-9 cursor-pointer items-center">
            <SliderTrack className="relative h-1 w-full rounded-full bg-line-strong transition-[height] duration-(--dur-fast) group-hover:h-2">
              <SliderIndicator className="prism-line h-full rounded-full" />
              <SliderThumb
                aria-label="Position"
                className="h-5 w-0.5 rounded-full bg-text has-focus-visible:outline-2 has-focus-visible:outline-offset-4 has-focus-visible:outline-text"
              />
            </SliderTrack>
          </SliderControl>
        </Slider>
        <div className="relative grid gap-2 inert:opacity-60" inert={locked}>
          <div className="relative h-8 rounded-small bg-raised/60 pointer-coarse:h-11">
            <Bar
              name="Trim"
              span={edits}
              duration={duration}
              onDrag={(event, change) => drag(event, (by) => ({ ...edits, ...change(by) }), trimEnd)}
              onStep={(span) => {
                const next = { ...edits, ...span };
                commit(next);
                onSeek(trimEnd(next));
              }}
            >
              Keep {exactTime(edits.end - edits.start)}
            </Bar>
          </div>
          {edits.masks.length + edits.drawings.length > 0 && (
            // The ends of a row stick out a little. Half a row shows that there's more.
            <div className="-mx-3 grid max-h-58 gap-2 overflow-y-auto px-3 [scrollbar-width:none]">
              {[...Map.groupBy(edits.masks, ({ id, group }) => group ?? id)].map(([row, masks]) => (
                <div key={row} className="relative h-7 pointer-coarse:h-11">
                  {masks.map((mask) => (
                    <Bar
                      key={mask.id}
                      name={names.get(mask.id)!}
                      span={mask}
                      duration={duration}
                      selected={selected === mask.id}
                      part={masks.length > 1}
                      onSelect={() => onSelect(mask.id)}
                      onDrag={(event, change) => drag(event, (by) => withMask(mask, change(by)))}
                      onStep={(span) => commit(withMask(mask, span))}
                    >
                      {mask === masks[0] && names.get(mask.id)!.split(",")[0]}
                    </Bar>
                  ))}
                </div>
              ))}
              {edits.drawings.map((drawing) => (
                <div key={drawing.id} className="relative h-7 pointer-coarse:h-11">
                  <Bar
                    name={names.get(drawing.id)!}
                    span={spanOf(drawing, duration)}
                    duration={duration}
                    selected={selected === drawing.id}
                    onSelect={() => onSelect(drawing.id)}
                    onDrag={(event, change) => drag(event, (by) => withDrawing(drawing, change(by)))}
                    onStep={(span) => commit(withDrawing(drawing, span))}
                  >
                    {names.get(drawing.id)}
                  </Bar>
                </div>
              ))}
            </div>
          )}
          <span
            aria-hidden
            style={{ left: share(between(time, 0, duration)) }}
            className="pointer-events-none absolute -top-2 bottom-0 z-2 w-px -translate-x-1/2 bg-text/60"
          />
        </div>
      </div>
    </div>
  );
}
