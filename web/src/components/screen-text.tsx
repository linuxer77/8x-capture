"use client";

import { type CSSProperties, type MouseEvent, useEffect, useMemo, useRef } from "react";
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

type ScreenTextProps = {
  /** What's on screen right now. */
  lines: ScreenLine[];
  /** Width divided by height of the picture. */
  ratio: number;
  /** Lines with this in them are outlined. */
  marked?: string;
  /** Plays the video, like a click beside the text does. */
  onToggle: () => void;
};

const isSelected = () => getSelection()?.isCollapsed === false;

/**
 * The text in a paused picture, laid over it without being seen, so that it can be selected
 * and copied. Each word is as wide as in the picture, so the selection lands on it.
 */
export function ScreenText({ lines, ratio, marked, onToggle }: ScreenTextProps) {
  const waiting = useRef<number>(undefined);
  const wasSelected = useRef(false);
  useEffect(() => () => clearTimeout(waiting.current), []);

  /** One click plays. Two select a word, a drag selects more, and a click beside a selection only clears it. */
  function click(event: MouseEvent) {
    clearTimeout(waiting.current);
    if (event.detail > 1 || wasSelected.current || isSelected()) return;
    const isTouch = (event.nativeEvent as PointerEvent).pointerType === "touch";
    waiting.current = window.setTimeout(onToggle, isTouch ? 0 : 250);
  }

  const wanted = marked?.trim().toLowerCase();
  const rows = useMemo(
    () =>
      lines.map((line) => {
        const texts = line.text.split(" ");
        const words = texts.map((text, at) => {
          const last = at === texts.length - 1;
          const wide = ((last ? line.x + line.w : line.words[at + 1]) - line.words[at]) * ratio;
          const shown = last ? text : `${text} `;
          return { text: shown, space: (wide / (line.h * SIZE) - widthOf(shown)) / shown.length };
        });
        return { line, words };
      }),
    [lines, ratio],
  );
  return (
    <div className="pointer-events-none absolute inset-0 grid place-items-center [container-type:size]">
      <div
        role="group"
        aria-label="Text in the picture"
        style={{ aspectRatio: ratio, width: `min(100cqw, 100cqh * ${ratio})`, fontFamily: FONT }}
        className="relative [container-type:size]"
      >
        {rows.map(({ line, words }, index) => (
          <div
            key={index}
            onPointerDown={() => (wasSelected.current = isSelected())}
            onClick={click}
            data-marked={(wanted && line.text.toLowerCase().includes(wanted)) || undefined}
            style={
              {
                left: `${line.x * 100}%`,
                top: `${line.y * 100}%`,
                width: `${line.w * 100}%`,
                height: `${line.h * 100}%`,
                fontSize: `${line.h * SIZE * 100}cqh`,
                lineHeight: `${line.h * 100}cqh`,
              } as CSSProperties
            }
            className="screen-text pointer-events-auto absolute cursor-text whitespace-pre text-transparent select-text"
          >
            {words.map(({ text, space }, at) => (
              <span key={at} style={{ letterSpacing: `${space}em` }}>
                {text}
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
