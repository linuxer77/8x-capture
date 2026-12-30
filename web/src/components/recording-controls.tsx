"use client";

import {
  Check,
  Eraser,
  EyeOff,
  MicOff,
  MoveUpRight,
  Pause,
  Pencil,
  PictureInPicture2,
  Play,
  RectangleHorizontal,
  Square,
  Undo2,
  X,
} from "lucide-react";
import { type ReactNode, useEffect, useReducer, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { BookmarkMark, bookmarkLabels } from "@/components/bookmark-mark";
import { Level } from "@/components/level";
import type { DrawingTool } from "@/lib/edits";
import { clock } from "@/lib/format";
import { pageKey } from "@/lib/keys";
import { paintDrawings } from "@/lib/paint";
import { CONTROLS, recorder, type Session } from "@/lib/recorder/session";

export type Live = Extract<Session, { elapsedMs: number }>;

function Dot({ live }: { live: Live }) {
  return (
    <span
      aria-hidden
      className={`size-2.5 shrink-0 rounded-full ${live.phase === "paused" ? "ring-2 ring-inset ring-record" : "bg-record"} ${
        live.phase === "recording" ? "recording-pulse" : ""
      }`}
    />
  );
}

export function RecordingState({ live }: { live: Live }) {
  return (
    <span className="flex items-center gap-2 text-small">
      <Dot live={live} />
      {live.phase === "paused" ? "Paused" : live.phase === "saving" ? "Saving…" : "Recording"}
    </span>
  );
}

export function Sound({ live }: { live: Live }) {
  if (live.mic === "none") return <span className="text-small text-text-2">Mic off</span>;
  const problem = micProblems[live.mic];
  if (problem) return <span className="text-small text-warning">{problem}</span>;
  return <Level analyser={live.phase === "recording" ? live.analyser : undefined} />;
}

const marks = [
  { key: "b", label: "bug" },
  { key: "c", label: "change" },
  { key: "d", label: "decision" },
] as const;
const tools = [
  { tool: "pen", name: "Pen", Icon: Pencil },
  { tool: "arrow", name: "Arrow", Icon: MoveUpRight },
  { tool: "box", name: "Box", Icon: RectangleHorizontal },
  { tool: "hide", name: "Hide", Icon: EyeOff },
] as const;
type Tool = DrawingTool | "hide";
const colors = { Red: "#ff3b30", Yellow: "#ffd60a", Blue: "#2f7bff" };
const icon = { "aria-hidden": true, size: 16, strokeWidth: 1.75 };

/** The controls in a small window that stays above other apps. */
export function FloatingControls({ session, target }: { session: Session; target: Window }) {
  return createPortal(
    // Some desktops ignore the size we ask for, so this works at whatever it gets.
    <div className="flex h-dvh flex-col overflow-hidden bg-canvas">
      {"elapsedMs" in session ? (
        <Controls live={session} target={target} />
      ) : (
        <p className="m-auto px-3 text-center text-small text-text-2">Choose what to record</p>
      )}
    </div>,
    target.document.body,
  );
}

/** The same controls at the bottom of our own page. */
export function PageControls({ live, keys }: { live: Live; keys: boolean }) {
  return <Controls live={live} target={window} keys={keys} />;
}

type ControlsProps = {
  live: Live;
  target: Window;
  /** Whether B, C and D mark a moment while `target` has the focus. */
  keys?: boolean;
};

function Controls({ live, target, keys = true }: ControlsProps) {
  const [tool, setTool] = useState<Tool>();
  const [color, setColor] = useState(colors.Red);
  const pen = recorder.pen();
  const cover = recorder.cover();
  const hidden = cover?.shown().length ?? 0;
  const hiding = tool === "hide";
  const last = hiding ? !hidden : !pen?.shown().length;
  const onPage = target === window;
  const saving = live.phase === "saving";
  const paused = live.phase === "paused";

  useEffect(() => {
    if (!keys) return;
    const listener = (event: KeyboardEvent) => {
      const mark = marks.find(({ key }) => key === pageKey(event));
      if (mark && !event.repeat) recorder.mark(mark.label);
    };
    target.document.addEventListener("keydown", listener);
    return () => target.document.removeEventListener("keydown", listener);
  }, [target, keys]);

  function choose(next?: Tool) {
    // Without the picture you can't see what you drew, so it doesn't stay behind.
    // What's hidden does: that's what it's for.
    if (!next) pen?.clear();
    setTool(next);
    if (onPage || (next && tool)) return;
    const [width, height] = next ? CONTROLS.drawing : CONTROLS.small;
    try {
      target.resizeTo(width + target.outerWidth - target.innerWidth, height + target.outerHeight - target.innerHeight);
    } catch {
      // It stays the size it was, and the picture fits in what's left.
    }
  }

  const place = onPage
    ? tool
      ? "fixed inset-0 z-40 flex flex-col bg-canvas"
      : "pointer-events-none fixed inset-x-0 bottom-0 z-40 max-sm:bottom-16"
    : "contents";
  return (
    <div className={place}>
      {tool && <DrawingSurface live={live} tool={tool} color={color} />}
      <div
        role="group"
        aria-label="Recording controls"
        className={`pointer-events-auto flex min-h-13 w-fit max-w-full shrink-0 flex-wrap items-center justify-center gap-0.5 px-2 whitespace-nowrap ${
          onPage ? "floating mx-auto my-4 rounded-[18px] ring-1 ring-line-strong" : "m-auto"
        } ${tool ? "my-1!" : ""}`}
      >
        <Status live={live} />
        <Divider />
        <DockButton
          name={paused ? "Resume" : "Pause"}
          disabled={saving}
          onClick={paused ? recorder.resume : recorder.pause}
        >
          {paused ? <Play {...icon} /> : <Pause {...icon} />}
        </DockButton>
        {marks.map(({ key, label }) => (
          <DockButton
            key={label}
            name={bookmarkLabels[label]}
            hint={keys ? key.toUpperCase() : undefined}
            disabled={saving}
            onClick={() => recorder.mark(label)}
          >
            <BookmarkMark label={label} size={11} />
          </DockButton>
        ))}
        {tool ? (
          <>
            <Divider />
            {tools.map(({ tool: name, name: label, Icon }) => (
              <DockButton
                key={name}
                name={label}
                pressed={tool === name}
                disabled={saving}
                onClick={() => choose(name)}
              >
                <Icon {...icon} />
              </DockButton>
            ))}
            <Divider />
            {Object.entries(colors).map(([name, value]) => (
              <DockButton
                key={name}
                name={name}
                pressed={!hiding && color === value}
                ring
                disabled={hiding}
                onClick={() => setColor(value)}
              >
                <span
                  className={`size-3.5 rounded-full ring-offset-2 ring-offset-canvas ${!hiding && color === value ? "ring-2 ring-text" : ""}`}
                  style={{ background: value }}
                />
              </DockButton>
            ))}
            <Divider />
            <DockButton
              name={hiding ? "Undo hiding" : "Undo drawing"}
              disabled={last}
              onClick={() => (hiding ? cover : pen)?.undo()}
            >
              <Undo2 {...icon} />
            </DockButton>
            <DockButton
              name={hiding ? "Show everything again" : "Clear drawings"}
              disabled={last}
              onClick={() => (hiding ? cover : pen)?.clear()}
            >
              <Eraser {...icon} />
            </DockButton>
            <DockButton name={hiding ? "Close, and keep it hidden" : "Finish drawing"} onClick={() => choose()}>
              <X {...icon} />
            </DockButton>
          </>
        ) : (
          <>
            <DockButton name="Draw" disabled={saving} onClick={() => choose("pen")}>
              <Pencil {...icon} />
            </DockButton>
            <DockButton
              name={hidden ? `Hide, ${hidden} hidden now` : "Hide"}
              pressed={!!hidden}
              disabled={saving}
              onClick={() => choose("hide")}
            >
              <EyeOff {...icon} />
            </DockButton>
          </>
        )}
        {onPage && !tool && !recorder.getControls() && "documentPictureInPicture" in window && (
          <DockButton
            name="Keep controls above other apps"
            disabled={saving}
            onClick={() => void recorder.openControls()}
          >
            <PictureInPicture2 {...icon} />
          </DockButton>
        )}
        <Divider />
        <button
          type="button"
          aria-label="Stop"
          title="Stop"
          disabled={saving}
          onClick={() => {
            if (!onPage) window.focus();
            recorder.stop();
          }}
          className="press grid size-8 place-items-center rounded-full bg-action text-on-action hover:bg-[#e4e4e6] disabled:opacity-60"
        >
          <Square aria-hidden size={11} fill="currentColor" strokeWidth={0} />
        </button>
      </div>
    </div>
  );
}

const micProblems: Partial<Record<Live["mic"], string>> = { lost: "Mic disconnected", silent: "No sound from mic" };

/** The time, or for a moment the bookmark that was just made. Always as wide, so nothing beside it moves. */
function Status({ live }: { live: Live }) {
  const problem = micProblems[live.mic];
  return (
    <span className="flex w-16 items-center justify-center gap-1.5 text-small" title={problem}>
      {live.marked ? (
        <Check aria-hidden size={12} strokeWidth={2.5} className="shrink-0" />
      ) : problem ? (
        <MicOff aria-hidden size={12} strokeWidth={2} className="shrink-0 text-warning" />
      ) : (
        <Dot live={live} />
      )}
      <span className="font-mono tabular-nums">
        {live.marked && <span className="sr-only">Saved </span>}
        {clock(live.marked ? live.marked.at * 1000 : live.elapsedMs)}
      </span>
      <span className="sr-only">
        {live.phase === "saving" ? "Saving…" : live.phase === "paused" ? "Paused" : problem}
      </span>
    </span>
  );
}

function Divider() {
  return <span aria-hidden className="mx-1.5 h-5 w-px shrink-0 bg-line-strong" />;
}

type DockButtonProps = {
  name: string;
  /** A key that does the same. */
  hint?: string;
  pressed?: boolean;
  /** Shows that it's pressed by itself. */
  ring?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
};

function DockButton({ name, hint, pressed, ring, disabled, onClick, children }: DockButtonProps) {
  return (
    <button
      type="button"
      aria-label={name}
      aria-pressed={pressed}
      aria-keyshortcuts={hint}
      title={hint ? `${name} (${hint})` : name}
      disabled={disabled}
      onClick={onClick}
      className={`press grid size-8 shrink-0 place-items-center rounded-control text-text hover:bg-white/10 disabled:opacity-40 ${
        ring ? "" : "aria-pressed:bg-text aria-pressed:text-canvas"
      }`}
    >
      {children}
    </button>
  );
}

/** The live picture, to draw on. Websites can't draw over other apps, so it happens here. */
function DrawingSurface({ live, tool, color }: { live: Live; tool: Tool; color: string }) {
  const [, refresh] = useReducer((count: number) => count + 1, 0);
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
          onResize={({ currentTarget: { videoWidth, videoHeight } }) =>
            videoHeight && setRatio(videoWidth / videoHeight)
          }
          className="size-full"
        />
        {recorder
          .cover()
          ?.shown()
          .map(({ id, x, y, width, height }) => (
            <span
              key={id}
              data-hidden
              className={`absolute bg-black/25 backdrop-blur-lg ${tool === "hide" ? "shadow-[0_0_0_2px_#fff,0_0_0_3px_#050505]" : ""}`}
              style={{ left: `${x * 100}%`, top: `${y * 100}%`, width: `${width * 100}%`, height: `${height * 100}%` }}
            />
          ))}
        <canvas
          ref={canvas}
          width={1280}
          height={Math.round(1280 / ratio)}
          role="img"
          aria-label={`What’s being recorded. ${tool === "hide" ? "Drag over what to hide" : "Draw on it"}`}
          className="absolute inset-0 size-full cursor-crosshair touch-none"
          onPointerDown={(event) => {
            if (event.button || live.phase === "saving") return;
            event.currentTarget.setPointerCapture(event.pointerId);
            if (tool === "hide") recorder.cover()?.begin(...place(event));
            else recorder.pen()?.begin(tool, color, ...place(event));
            refresh();
          }}
          onPointerMove={(event) => {
            if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
            if (tool === "hide") {
              recorder.cover()?.move(...place(event));
              return refresh();
            }
            const all = event.nativeEvent.getCoalescedEvents?.() ?? [];
            for (const each of all.length ? all : [event]) recorder.pen()?.move(...place(each));
            draw();
          }}
          onLostPointerCapture={() => {
            recorder.pen()?.lift();
            recorder.cover()?.lift();
          }}
        />
      </div>
    </div>
  );
}
