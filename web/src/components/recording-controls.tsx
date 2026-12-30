"use client";

import { Eraser, MoveUpRight, Pause, Pencil, Play, RectangleHorizontal, Square, Undo2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { BookmarkMark, bookmarkLabels } from "@/components/bookmark-mark";
import { Button } from "@/components/button";
import { Level } from "@/components/level";
import type { BookmarkLabel, DrawingTool } from "@/lib/edits";
import { clock } from "@/lib/format";
import { pageKey } from "@/lib/keys";
import { paintDrawings } from "@/lib/paint";
import { CONTROLS, recorder, type Session } from "@/lib/recorder/session";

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
  // They wrap in the small window, so that they never push Stop out of it.
  const warning = "min-w-0 text-small text-balance whitespace-normal text-warning";
  if (live.mic === "lost") return <span className={warning}>Mic disconnected</span>;
  if (live.mic === "silent") return <span className={warning}>No sound from mic</span>;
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

/** The controls and drawing tools, in a small window that stays above other apps. */
export function FloatingControls({ session, target }: { session: Session; target: Window }) {
  // Some desktops ignore the size we ask for, so this works at whatever it gets.
  return createPortal(
    <div className="flex h-dvh flex-col overflow-hidden bg-surface">
      {"elapsedMs" in session ? (
        <LiveControls live={session} target={target} />
      ) : (
        <p className="m-auto max-w-[34ch] px-4 text-center text-text-2">
          Choose what to record. The controls and drawing tools will be here.
        </p>
      )}
    </div>,
    target.document.body,
  );
}

const tools = [
  { tool: "pen", name: "Pen", Icon: Pencil },
  { tool: "arrow", name: "Arrow", Icon: MoveUpRight },
  { tool: "box", name: "Box", Icon: RectangleHorizontal },
] as const;
const colors = { Red: "#ff3b30", Yellow: "#ffd60a", Blue: "#2f7bff" };

function LiveControls({ live, target }: { live: Live; target: Window }) {
  const [tool, setTool] = useState<DrawingTool>();
  const [color, setColor] = useState(colors.Red);
  const pen = recorder.pen();
  const drawn = !!pen?.shown().length;

  function choose(next: DrawingTool) {
    const off = next === tool;
    // Without the picture you can't see what you drew, so it doesn't stay behind.
    if (off) pen?.clear();
    setTool(off ? undefined : next);
    if (!off && tool) return;
    const [width, height] = off ? CONTROLS.small : CONTROLS.drawing;
    try {
      target.resizeTo(width + target.outerWidth - target.innerWidth, height + target.outerHeight - target.innerHeight);
    } catch {
      // It stays the size it was, and the picture fits in what's left.
    }
  }

  return (
    <>
      {tool && <DrawingSurface live={live} tool={tool} color={color} />}
      <div className={`shrink-0 p-3 whitespace-nowrap ${tool ? "" : "my-auto"}`}>
        <div className="mx-auto flex max-w-[480px] flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <RecordingState live={live} />
            <span className="font-mono text-small tabular-nums">{clock(live.elapsedMs)}</span>
            <Sound live={live} />
            <span className="flex shrink-0 gap-2">
              <PauseButton live={live} small />
              <StopButton live={live} onStop={() => window.focus()} />
            </span>
          </div>
          <div className="flex items-center justify-between gap-2" role="group" aria-label="Draw">
            <span className="flex gap-1">
              {tools.map(({ tool: name, name: label, Icon }) => (
                <Button
                  key={name}
                  variant="icon"
                  aria-label={label}
                  title={label}
                  aria-pressed={tool === name}
                  disabled={live.phase === "saving"}
                  onClick={() => choose(name)}
                  className="aria-pressed:bg-text aria-pressed:text-canvas"
                >
                  <Icon aria-hidden size={16} strokeWidth={1.5} />
                </Button>
              ))}
            </span>
            <span className="flex">
              {Object.entries(colors).map(([name, value]) => (
                <button
                  key={name}
                  type="button"
                  aria-label={name}
                  title={name}
                  aria-pressed={color === value}
                  onClick={() => setColor(value)}
                  className="press grid size-8 place-items-center rounded-small"
                >
                  <span
                    className={`size-4 rounded-full ring-offset-2 ring-offset-surface ${color === value ? "ring-2 ring-text" : ""}`}
                    style={{ background: value }}
                  />
                </button>
              ))}
            </span>
            <span className="flex gap-1">
              <Button variant="icon" aria-label="Undo drawing" title="Undo drawing" disabled={!drawn} onClick={() => pen?.undo()}>
                <Undo2 aria-hidden size={16} strokeWidth={1.5} />
              </Button>
              <Button variant="icon" aria-label="Clear drawings" title="Clear drawings" disabled={!drawn} onClick={() => pen?.clear()}>
                <Eraser aria-hidden size={16} strokeWidth={1.5} />
              </Button>
            </span>
          </div>
          <BookmarkButtons live={live} target={target} />
        </div>
      </div>
    </>
  );
}

/** The live picture, to draw on. Websites can't draw over other apps, so it happens here. */
function DrawingSurface({ live, tool, color }: { live: Live; tool: DrawingTool; color: string }) {
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [ratio, setRatio] = useState(() => {
    const { width = 16, height = 9 } = live.picture.getSettings();
    return width / height;
  });
  useEffect(() => {
    if (video.current) video.current.srcObject = new MediaStream([live.picture]);
  }, [live.picture]);

  function draw() {
    const paper = canvas.current?.getContext("2d");
    if (!paper) return;
    paper.clearRect(0, 0, paper.canvas.width, paper.canvas.height);
    paintDrawings(paper, recorder.pen()?.shown() ?? []);
  }
  // The recording changes a few times a second, and after every undo and clear.
  useEffect(draw);

  function place(event: { clientX: number; clientY: number }) {
    const box = canvas.current!.getBoundingClientRect();
    const share = (value: number) => Math.min(1, Math.max(0, value));
    return [share((event.clientX - box.left) / box.width), share((event.clientY - box.top) / box.height)] as const;
  }

  return (
    <div className="grid min-h-0 flex-1 place-items-center bg-canvas [container-type:size]">
      <div className="relative" style={{ width: `min(100cqw, ${100 * ratio}cqh)`, aspectRatio: ratio }}>
        <video
          ref={video}
          autoPlay
          muted
          playsInline
          aria-hidden
          onResize={({ currentTarget: { videoWidth, videoHeight } }) => videoHeight && setRatio(videoWidth / videoHeight)}
          className="size-full"
        />
        <canvas
          ref={canvas}
          width={1280}
          height={Math.round(1280 / ratio)}
          role="img"
          aria-label="What’s being recorded. Draw on it"
          className="absolute inset-0 size-full cursor-crosshair touch-none"
          onPointerDown={(event) => {
            if (event.button || live.phase === "saving") return;
            event.currentTarget.setPointerCapture(event.pointerId);
            recorder.pen()?.begin(tool, color, ...place(event));
            draw();
          }}
          onPointerMove={(event) => {
            if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
            const all = event.nativeEvent.getCoalescedEvents?.() ?? [];
            for (const each of all.length ? all : [event]) recorder.pen()?.move(...place(each));
            draw();
          }}
          onLostPointerCapture={() => recorder.pen()?.lift()}
        />
      </div>
    </div>
  );
}
