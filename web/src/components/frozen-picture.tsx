"use client";

import { ArrowCounterClockwiseIcon } from "@phosphor-icons/react/ssr";
import { type PointerEvent, type ReactNode, useEffect, useEffectEvent, useReducer, useRef, useState } from "react";
import { DrawTools, firstInk, Pick } from "@/components/editor/draw-tools";
import { paintDrawings } from "@/lib/paint";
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

/** The video's picture, unless it has none yet or it's all black. */
function copyOf(video: HTMLVideoElement, page: Document) {
  if (video.readyState < 2 || !video.videoWidth) return;
  const canvas = page.createElement("canvas");
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  canvas.getContext("2d")!.drawImage(video, 0, 0);
  const small = page.createElement("canvas");
  small.width = small.height = 32;
  const paper = small.getContext("2d")!;
  paper.drawImage(canvas, 0, 0, 32, 32);
  const { data } = paper.getImageData(0, 0, 32, 32);
  return data.some((value, at) => at % 4 !== 3 && value > 4) ? canvas : undefined;
}

type FrozenPictureProps = {
  picture: HTMLCanvasElement;
  onDone: () => void;
  /** Shown before the tools. */
  children: ReactNode;
};

/**
 * One still picture of the recorded screen, to draw on. It has to stand still: a live
 * picture of the whole screen would show itself, over and over.
 */
export function FrozenPicture({ picture, onDone, children }: FrozenPictureProps) {
  const [ink, setInk] = useState(firstInk);
  const [, refresh] = useReducer((count: number) => count + 1, 0);
  const canvas = useRef<HTMLCanvasElement>(null);
  const board = recorder.board();
  const ratio = picture.width / picture.height;

  function draw() {
    const paper = canvas.current?.getContext("2d");
    if (!paper) return;
    paper.drawImage(picture, 0, 0);
    paintDrawings(paper, board?.drawn() ?? []);
  }
  // The recording changes a few times a second, and after every undo.
  useEffect(draw);

  // The picture can be in the small window or in our tab.
  const onKey = useEffectEvent((event: KeyboardEvent) => event.key === "Escape" && onDone());
  useEffect(() => {
    const page = canvas.current!.ownerDocument;
    const listener = (event: KeyboardEvent) => onKey(event);
    page.addEventListener("keydown", listener);
    return () => page.removeEventListener("keydown", listener);
  }, []);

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
    <>
      <div className="grid min-h-0 flex-1 place-items-center [container-type:size]">
        <canvas
          ref={canvas}
          width={picture.width}
          height={picture.height}
          role="img"
          aria-label="The frozen screen. Draw on it"
          className="cursor-crosshair touch-none"
          style={{ width: `min(100cqw, ${100 * ratio}cqh)`, aspectRatio: ratio }}
          onPointerDown={(event) => {
            if (event.button) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            board?.begin(ink.tool, ink.color, ...place(event));
            refresh();
          }}
          onPointerMove={move}
          onLostPointerCapture={() => {
            board?.lift();
            refresh();
          }}
        />
      </div>
      <div className="flex min-h-13 shrink-0 flex-wrap items-center justify-center gap-2 px-2 py-1">
        {children}
        <div>
          <DrawTools ink={ink} onChange={(change) => setInk({ ...ink, ...change })} onDone={onDone}>
            <span aria-hidden className="mx-1.5 h-5 w-px bg-line-strong" />
            <Pick name="Undo" disabled={!board?.drawn().length} onClick={() => board?.undo()}>
              <ArrowCounterClockwiseIcon aria-hidden size={16} />
            </Pick>
          </DrawTools>
        </div>
      </div>
    </>
  );
}
