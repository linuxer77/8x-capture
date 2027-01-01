"use client";

import { ArrowCounterClockwiseIcon } from "@phosphor-icons/react/ssr";
import { type CSSProperties, type PointerEvent, type ReactNode, useEffect, useEffectEvent, useRef, useState } from "react";
import { DrawTools, firstInk, type Ink, Pick } from "@/components/editor/draw-tools";
import { paintDrawings } from "@/lib/paint";
import { copyOf } from "@/lib/recorder/picture";
import { recorder } from "@/lib/recorder/session";

/** How long to wait for a fresh picture before using the last one that came. */
const FRESH_MS = 800;

/** What's on the recorded screen right now. Fails rather than giving back an empty picture. */
export async function grabPicture(track: MediaStreamTrack, page: Document) {
  const video = page.createElement("video");
  video.muted = true;
  video.playsInline = true;
  // Browsers may not fill a video that isn't on a page.
  video.style.cssText = "position:fixed;width:1px;height:1px;opacity:0;pointer-events:none";
  page.body.append(video);
  try {
    video.srcObject = new MediaStream([track]);
    void video.play().catch(() => {});
    const until = performance.now() + FRESH_MS;
    while (performance.now() < until) {
      const fresh = copyOf(video, page);
      if (fresh) return fresh;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    const watching = recorder.watching();
    const last = watching && copyOf(watching, page);
    if (!last) throw new Error("No picture came");
    return last;
  } finally {
    video.srcObject = null;
    video.remove();
  }
}

type DrawOnProps = {
  picture: HTMLCanvasElement;
  /** Without it, this only shows the picture. */
  ink?: Ink;
  className?: string;
  style?: CSSProperties;
};

/** A still picture with what's drawn on it. */
export function DrawOn({ picture, ink, className = "", style }: DrawOnProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const board = recorder.board();

  function draw() {
    const paper = canvas.current?.getContext("2d");
    if (!paper) return;
    paper.drawImage(picture, 0, 0);
    paintDrawings(paper, board?.drawn() ?? []);
  }
  // The recording changes a few times a second, and after every change to the board.
  useEffect(draw);

  function place(event: { clientX: number; clientY: number }) {
    const box = canvas.current!.getBoundingClientRect();
    const share = (value: number) => Math.min(1, Math.max(0, value));
    return [share((event.clientX - box.left) / box.width), share((event.clientY - box.top) / box.height)] as const;
  }

  function move(event: PointerEvent<HTMLCanvasElement>) {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const all = event.nativeEvent.getCoalescedEvents?.() ?? [];
    for (const each of all.length ? all : [event]) board?.move(...place(each));
    draw();
  }

  return (
    <canvas
      ref={canvas}
      width={picture.width}
      height={picture.height}
      role="img"
      aria-label={ink ? "The frozen screen. Draw on it" : "How your screen looked before you came here"}
      className={`${ink ? "cursor-crosshair touch-none" : ""} ${className}`}
      style={style}
      onPointerDown={(event) => {
        if (event.button || !ink) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        board?.begin(ink.tool, ink.color, ...place(event));
        draw();
      }}
      onPointerMove={move}
      onLostPointerCapture={() => board?.lift()}
    />
  );
}

/** Pen, arrow, box, colours and undo, for the picture that's frozen now. */
export function BoardTools({ ink, onInk, onDone }: { ink: Ink; onInk: (ink: Ink) => void; onDone: () => void }) {
  const board = recorder.board();
  return (
    <DrawTools ink={ink} onChange={(change) => onInk({ ...ink, ...change })} onDone={onDone}>
      <span aria-hidden className="mx-1.5 h-5 w-px bg-line-strong" />
      <Pick name="Undo" disabled={!board?.drawn().length} onClick={() => board?.undo()}>
        <ArrowCounterClockwiseIcon aria-hidden size={16} />
      </Pick>
    </DrawTools>
  );
}

type FrozenPictureProps = {
  picture: HTMLCanvasElement;
  onDone: () => void;
  /** Shown before the tools. */
  children: ReactNode;
};

/** A still picture of the recorded screen that fills its window, to draw on. */
export function FrozenPicture({ picture, onDone, children }: FrozenPictureProps) {
  const [ink, setInk] = useState(firstInk);
  const frame = useRef<HTMLDivElement>(null);
  const ratio = picture.width / picture.height;

  // The picture can be in the small window or in our tab.
  const onKey = useEffectEvent((event: KeyboardEvent) => event.key === "Escape" && onDone());
  useEffect(() => {
    const page = frame.current!.ownerDocument;
    const listener = (event: KeyboardEvent) => onKey(event);
    page.addEventListener("keydown", listener);
    return () => page.removeEventListener("keydown", listener);
  }, []);

  return (
    <>
      <div ref={frame} className="grid min-h-0 flex-1 place-items-center [container-type:size]">
        <DrawOn picture={picture} ink={ink} style={{ width: `min(100cqw, ${100 * ratio}cqh)`, aspectRatio: ratio }} />
      </div>
      <div className="flex min-h-13 shrink-0 flex-wrap items-center justify-center gap-2 px-2 py-1">
        {children}
        <div>
          <BoardTools ink={ink} onInk={setInk} onDone={onDone} />
        </div>
      </div>
    </>
  );
}
