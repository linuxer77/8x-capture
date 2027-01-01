"use client";

import { EyeSlashIcon, FlashlightIcon, PencilSimpleIcon, TrashIcon } from "@phosphor-icons/react/ssr";
import { type ReactNode, useState } from "react";
import { BookmarkMark, bookmarkLabels } from "@/components/bookmark-mark";
import { Button } from "@/components/button";
import { Choice } from "@/components/choice";
import { Toggle } from "@/components/toggle";
import { type Bookmark, type BookmarkLabel, CAMERA_SIZES, type Edits, type Mask, moveDrawing, SHORTEST, spanOf } from "@/lib/edits";
import { exactTime, parseTime } from "@/lib/format";
import { DrawingIcon } from "./draw-tools";

type PanelProps = {
  edits: Edits;
  duration: number;
  hasCamera: boolean;
  names: Map<string, string>;
  selected?: string;
  privateDetails: ReactNode;
  onAddMask: (kind: "blur" | "highlight") => void;
  /** Whether the picture can be drawn on now. */
  drawing: boolean;
  onDraw: () => void;
  onAddBookmark: (label: BookmarkLabel) => void;
  onSelect: (id: string) => void;
  onSeek: (time: number) => void;
  onRemove: (id: string) => void;
  commit: (edits: Edits) => void;
};

const LABELS = Object.keys(bookmarkLabels) as BookmarkLabel[];
const field =
  "w-full rounded-control bg-canvas px-3 text-base ring-1 ring-inset ring-control-line hover:ring-text-2 focus:outline-none focus:ring-2 focus:ring-text aria-invalid:ring-danger sm:text-body";

export function Panel(props: PanelProps) {
  const { edits, duration, hasCamera, names, selected, onAddMask, onAddBookmark, onSeek, commit } = props;
  const mask = edits.masks.find(({ id }) => id === selected);
  const bookmark = edits.bookmarks.find(({ id }) => id === selected);
  const drawing = edits.drawings.find(({ id }) => id === selected);
  const size = (Object.keys(CAMERA_SIZES) as (keyof typeof CAMERA_SIZES)[]).find(
    (name) => CAMERA_SIZES[name] === edits.camera.size,
  );

  return (
    <aside aria-label="Edit" className="grid content-start gap-6 sm:grid-cols-2 lg:grid-cols-1">
      <Section title="Add">
        <div className="grid grid-cols-2 gap-2">
          <Button onClick={() => onAddMask("blur")}>
            <EyeSlashIcon aria-hidden size={16} />
            Hide
          </Button>
          <Button onClick={() => onAddMask("highlight")}>
            <FlashlightIcon aria-hidden size={16} />
            Highlight
          </Button>
          <Button
            aria-pressed={props.drawing}
            onClick={props.onDraw}
            className={`col-span-2 ${props.drawing ? "ring-text!" : ""}`}
          >
            <PencilSimpleIcon aria-hidden size={16} />
            {props.drawing ? "Finish drawing" : "Draw"}
          </Button>
        </div>
        <div className="mt-2 grid grid-cols-3 gap-2" role="group" aria-label="Bookmark this moment">
          {LABELS.map((label) => (
            <Button key={label} className="gap-1.5! px-1! text-small!" onClick={() => onAddBookmark(label)}>
              <BookmarkMark label={label} size={14} />
              {bookmarkLabels[label]}
            </Button>
          ))}
        </div>
      </Section>

      <Section title="Private details">{props.privateDetails}</Section>

      {mask && (
        <Section title={names.get(mask.id)!}>
          <MaskSettings
            key={mask.id}
            mask={mask}
            duration={duration}
            onChange={(next) =>
              commit({ ...edits, masks: edits.masks.map((other) => (other.id === next.id ? next : other)) })
            }
            onRemove={() => props.onRemove(mask.id)}
          />
        </Section>
      )}
      {bookmark && (
        <Section title="Bookmark">
          <BookmarkSettings
            key={bookmark.id}
            bookmark={bookmark}
            duration={duration}
            onChange={(next) =>
              commit({ ...edits, bookmarks: edits.bookmarks.map((other) => (other.id === next.id ? next : other)) })
            }
            onRemove={() => props.onRemove(bookmark.id)}
          />
        </Section>
      )}
      {drawing && (
        <Section title={names.get(drawing.id)!}>
          <div className="grid gap-4">
            <Times
              {...spanOf(drawing, duration)}
              duration={duration}
              onChange={(span) =>
                commit({
                  ...edits,
                  drawings: edits.drawings.map((other) => (other.id === drawing.id ? moveDrawing(drawing, span) : other)),
                })
              }
            />
            <RemoveButton onRemove={() => props.onRemove(drawing.id)} />
          </div>
        </Section>
      )}
      {!mask && !bookmark && !drawing && (
        <>
          <Section title="Trim">
            <Times
              start={edits.start}
              end={edits.end}
              duration={duration}
              onChange={(span) => {
                commit({ ...edits, ...span });
                onSeek(span.start !== edits.start ? span.start : span.end - 0.05);
              }}
            />
            {(edits.start > 0 || edits.end < duration) && (
              <button
                type="button"
                className="text-link mt-3 text-small text-text-2"
                onClick={() => commit({ ...edits, start: 0, end: duration })}
              >
                Keep everything
              </button>
            )}
          </Section>
          {edits.drawings.length > 0 && (
            <Section title="Drawings">
              <ul className="-mt-1 max-h-60 overflow-y-auto">
                {edits.drawings.map((drawing) => {
                  const name = names.get(drawing.id)!;
                  return (
                    <li key={drawing.id} className="flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => props.onSelect(drawing.id)}
                        className="flex min-h-10 flex-1 items-center gap-3 text-left hover:text-text-2 pointer-coarse:min-h-11"
                      >
                        <span aria-hidden style={{ color: drawing.color }}>
                          <DrawingIcon tool={drawing.tool} />
                        </span>
                        {name}
                        <span className="font-mono text-small text-text-2">{exactTime(drawing.points[0][2])}</span>
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove ${name}`}
                        onClick={() => props.onRemove(drawing.id)}
                        className="press grid size-10 place-items-center rounded-control text-text-2 hover:bg-raised hover:text-text pointer-coarse:size-11"
                      >
                        <TrashIcon aria-hidden size={16} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </Section>
          )}
          {hasCamera && (
            <Section title="Camera">
              <label className="flex items-center justify-between gap-4">
                Show my camera
                <Toggle
                  checked={edits.camera.shown}
                  onChange={(shown) => commit({ ...edits, camera: { ...edits.camera, shown } })}
                />
              </label>
              {edits.camera.shown && (
                <div className="mt-3 flex items-center justify-between gap-4">
                  Size
                  <Choice
                    label="Camera size"
                    value={size ?? "medium"}
                    items={[
                      { value: "small", label: "Small" },
                      { value: "medium", label: "Medium" },
                      { value: "large", label: "Large" },
                    ]}
                    onChange={(name) =>
                      commit({ ...edits, camera: { ...edits.camera, size: CAMERA_SIZES[name] } })
                    }
                  />
                </div>
              )}
            </Section>
          )}
        </>
      )}
    </aside>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-3 text-title-3">{title}</h2>
      {children}
    </section>
  );
}

type MaskSettingsProps = { mask: Mask; duration: number; onChange: (mask: Mask) => void; onRemove: () => void };

function MaskSettings({ mask, duration, onChange, onRemove }: MaskSettingsProps) {
  const hides = mask.kind !== "highlight";
  return (
    <div className="grid gap-4">
      {hides && (
        <Choice
          label="Hide with"
          value={mask.kind}
          items={[
            { value: "blur", label: "Blur" },
            { value: "box", label: "Solid box" },
          ]}
          onChange={(kind) => onChange({ ...mask, kind })}
        />
      )}
      <Times start={mask.start} end={mask.end} duration={duration} onChange={(span) => onChange({ ...mask, ...span })} />
      <p className="text-small font-normal text-text-2">
        The box stays where you put it. If what’s under it moves or scrolls, make the box larger.
        {hides && " It covers what’s on screen, not what you say."}
      </p>
      <RemoveButton onRemove={onRemove} />
    </div>
  );
}

type BookmarkSettingsProps = {
  bookmark: Bookmark;
  duration: number;
  onChange: (bookmark: Bookmark) => void;
  onRemove: () => void;
};

function BookmarkSettings({ bookmark, duration, onChange, onRemove }: BookmarkSettingsProps) {
  return (
    <div className="grid gap-4">
      <Choice
        label="Kind"
        value={bookmark.label}
        icon={<BookmarkMark label={bookmark.label} />}
        items={LABELS.map((value) => ({ value, label: bookmarkLabels[value] }))}
        onChange={(label) => onChange({ ...bookmark, label })}
      />
      <TimeField
        label="Time"
        value={bookmark.at}
        least={0}
        most={duration}
        onChange={(at) => onChange({ ...bookmark, at })}
      />
      <label className="block">
        <span className="mb-2 block text-small">Note</span>
        <textarea
          rows={3}
          maxLength={500}
          defaultValue={bookmark.note}
          onBlur={(event) => onChange({ ...bookmark, note: event.target.value.trim() })}
          className={`${field} block resize-y py-2`}
        />
      </label>
      <RemoveButton onRemove={onRemove} />
    </div>
  );
}

function RemoveButton({ onRemove }: { onRemove: () => void }) {
  return (
    <Button onClick={onRemove} className="justify-self-start">
      <TrashIcon aria-hidden size={16} />
      Remove
    </Button>
  );
}

type TimesProps = {
  start: number;
  end: number;
  duration: number;
  onChange: (span: { start: number; end: number }) => void;
};

function Times({ start, end, duration, onChange }: TimesProps) {
  return (
    <div className="grid grid-cols-2 gap-2">
      <TimeField
        label="Start"
        value={start}
        least={0}
        most={end - SHORTEST}
        onChange={(start) => onChange({ start, end })}
      />
      <TimeField
        label="End"
        value={end}
        least={start + SHORTEST}
        most={duration}
        onChange={(end) => onChange({ start, end })}
      />
    </div>
  );
}

type TimeFieldProps = {
  label: string;
  value: number;
  least: number;
  most: number;
  onChange: (value: number) => void;
};

/** Takes effect on Enter or when it loses focus. */
function TimeField({ label, value, least, most, onChange }: TimeFieldProps) {
  const [typed, setTyped] = useState<string>();
  const [wrong, setWrong] = useState(false);

  function finish() {
    if (typed === undefined) return;
    const time = parseTime(typed);
    if (time === undefined) return setWrong(true);
    setTyped(undefined);
    setWrong(false);
    // The end is shown rounded, so typing what's shown means the very end.
    const within = time >= most - 0.05 ? most : Math.max(least, time);
    if (Math.abs(within - value) > 0.001) onChange(within);
  }

  return (
    <label className="block">
      <span className="mb-2 block text-small">{label}</span>
      <input
        inputMode="decimal"
        autoComplete="off"
        value={typed ?? exactTime(value)}
        aria-invalid={wrong || undefined}
        onChange={(event) => setTyped(event.target.value)}
        onBlur={finish}
        onKeyDown={(event) => {
          if (event.key === "Enter") finish();
          if (event.key === "Escape") {
            setTyped(undefined);
            setWrong(false);
          }
        }}
        className={`${field} h-10 font-mono text-small! tabular-nums`}
      />
      {wrong && (
        <span role="alert" className="mt-1 block text-small text-danger">
          Type a time like 1:23.4
        </span>
      )}
    </label>
  );
}
