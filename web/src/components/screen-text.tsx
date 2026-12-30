"use client";

import { X } from "lucide-react";
import { type CSSProperties, type KeyboardEvent, type MouseEvent, type ReactNode, useId, useMemo, useState } from "react";
import type { ScreenLine } from "@/lib/api";

const FONT = "Arial, sans-serif";
/** The letters' size in a line's box, which has room around them. */
const SIZE = 0.62;
let pen: CanvasRenderingContext2D | null | undefined;

/** How wide a text is in this font, in letters' sizes. */
function widthOf(text: string) {
  pen ??= document.createElement("canvas").getContext("2d");
  if (!pen) return text.length / 2;
  pen.font = `100px ${FONT}`;
  return pen.measureText(text).width / 100;
}

/** Above and below a line, so that tall letters fit. */
const ROOM = 0.14;
const placeOf = ({ x, y, w, h }: ScreenLine) =>
  ({
    left: `${x * 100}%`,
    top: `${(y - h * ROOM) * 100}%`,
    width: `${w * 100}%`,
    height: `${h * (1 + 2 * ROOM) * 100}%`,
  }) satisfies CSSProperties;

/** Exactly over the picture, also when there are black bars beside it. */
function OverPicture({ ratio, above, children }: { ratio: number; above?: string; children: ReactNode }) {
  return (
    <div className={`pointer-events-none absolute inset-0 grid place-items-center [container-type:size] ${above ?? ""}`}>
      <div
        style={{ aspectRatio: ratio, width: `min(100cqw, 100cqh * ${ratio})` }}
        className="relative [container-type:size]"
      >
        {children}
      </div>
    </div>
  );
}

/** Outlines what a search found in the picture. */
export function FoundText({ lines, ratio }: { lines: ScreenLine[]; ratio: number }) {
  return (
    <OverPicture ratio={ratio}>
      {lines.map((line, index) => (
        <div key={index} data-found={line.text} className="text-found absolute -ml-[3px] box-content px-[3px]" style={placeOf(line)} />
      ))}
    </OverPicture>
  );
}

export type Looked = {
  lines?: ScreenLine[];
  failed?: boolean;
  /** It was only paused. The picture stays as it is, and a click beside the text still plays it. */
  quiet?: boolean;
};
type CopyFromPictureProps = { looked: Looked; ratio: number; full: boolean; onClose: () => void };

/**
 * The picture goes dark except for its text. A tap copies a line, and a drag copies part of it.
 * The letters themselves are there too, without being seen. Each word is as wide as in the
 * picture, so a selection lands on it.
 */
export function CopyFromPicture({ looked: { lines, failed, quiet }, ratio, full, onClose }: CopyFromPictureProps) {
  const hole = useId();
  const [copied, setCopied] = useState<{ text: string; line?: number; failed?: boolean }>();
  const rows = useMemo(
    () =>
      lines?.map((line) => {
        const texts = line.text.split(" ");
        return texts.map((text, at) => {
          const last = at === texts.length - 1;
          const wide = ((last ? line.x + line.w : line.words[at + 1]) - line.words[at]) * ratio;
          const shown = last ? text : `${text} `;
          return { text: shown, space: (wide / (line.h * SIZE) - widthOf(shown)) / shown.length };
        });
      }),
    [lines, ratio],
  );

  async function copy(text: string, line?: number) {
    const worked = await navigator.clipboard.writeText(text).then(() => true, () => false);
    setCopied({ text, line, failed: !worked });
  }

  const lineAt = (target: EventTarget) => {
    const line = (target as HTMLElement).closest<HTMLElement>("[data-line]");
    return line ? Number(line.dataset.line) : undefined;
  };

  function click(event: MouseEvent) {
    const selected = getSelection()?.toString().trim();
    if (selected) return void copy(selected);
    const line = lineAt(event.target);
    if (line !== undefined && lines) void copy(lines[line].text, line);
  }

  function press(event: KeyboardEvent) {
    const line = lineAt(event.target);
    if (line === undefined || !lines || (event.key !== "Enter" && event.key !== " ")) return;
    event.preventDefault();
    event.stopPropagation();
    void copy(lines[line].text, line);
  }

  const none = failed || lines?.length === 0;
  if (quiet && !lines?.length) return null;
  const over = full || quiet;
  return (
    <>
      <OverPicture ratio={ratio} above={over ? undefined : "max-sm:bottom-12"}>
        {!quiet && <svg aria-hidden viewBox="0 0 1 1" preserveAspectRatio="none" className="text-lit absolute inset-0 size-full">
          <mask id={hole}>
            <rect width="1" height="1" fill="#fff" />
            {lines?.map(({ x, y, w, h }, index) => (
              <rect key={index} x={x - 0.003} y={y - h * ROOM} width={w + 0.006} height={h * (1 + 2 * ROOM)} fill="#000" />
            ))}
          </mask>
          <rect width="1" height="1" fill="#000" fillOpacity={none ? 0.4 : 0.62} mask={lines ? `url(#${hole})` : undefined} />
        </svg>}
        {!lines && !failed && <span aria-hidden className="looking absolute inset-0" />}
        {lines && rows && (
          <div
            role="group"
            aria-label="Text in the picture"
            style={{ fontFamily: FONT }}
            className={`absolute inset-0 *:pointer-events-auto ${quiet ? "" : "pointer-events-auto"}`}
            onClick={click}
            onKeyDown={press}
          >
            {lines.map((line, index) => (
              <div
                key={index}
                role="button"
                tabIndex={0}
                aria-label={`Copy “${line.text}”`}
                data-line={index}
                data-copied={copied?.line === index && !copied.failed ? true : undefined}
                style={{ ...placeOf(line), fontSize: `${line.h * SIZE * 100}cqh`, lineHeight: `${line.h * (1 + 2 * ROOM) * 100}cqh` }}
                className="screen-text absolute -ml-[3px] box-content cursor-text px-[3px] whitespace-pre text-transparent select-text"
              >
                {rows[index].map(({ text, space }, at) => (
                  <span key={at} style={{ letterSpacing: `${space}em` }}>
                    {text}
                  </span>
                ))}
              </div>
            ))}
          </div>
        )}
      </OverPicture>
      {/* Under the picture on a phone, where it would cover too much of it. */}
      <div
        className={`pointer-events-none flex justify-center ${quiet && !copied ? "max-sm:hidden" : ""} ${over ? "absolute inset-x-2 bottom-4" : "max-sm:h-12 max-sm:border-t max-sm:border-line sm:absolute sm:inset-x-2 sm:bottom-4"}`}
      >
        <div
          className={`pointer-events-auto flex min-h-11 max-w-full items-center gap-1 text-small ${over ? "" : "max-sm:w-full max-sm:bg-transparent max-sm:ring-0"} rounded-control bg-black/85 pl-4 ring-1 ring-white/20`}
        >
          <p role="status" className="min-w-0 flex-1 truncate py-2 pr-2">
            {failed
              ? "The text couldn’t be read. Check your connection, then try again."
              : !lines
                ? "Looking for text…"
                : !lines.length
                  ? "No readable text here. Try another moment."
                  : copied?.failed
                    ? "Couldn’t copy. Your browser didn’t allow it."
                    : copied
                      ? `Copied “${copied.text.replace(/\s+/g, " ")}”`
                      : "Tap a line to copy it, or drag over a part"}
          </p>
          {!!lines?.length && (
            <button
              type="button"
              onClick={() => void copy(lines.map(({ text }) => text).join("\n"))}
              className="press h-11 shrink-0 rounded-control px-3 font-medium hover:bg-raised"
            >
              Copy all
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Stop copying text"
            className="press grid size-11 shrink-0 place-items-center rounded-control hover:bg-raised"
          >
            <X aria-hidden size={16} strokeWidth={1.5} />
          </button>
        </div>
      </div>
    </>
  );
}
