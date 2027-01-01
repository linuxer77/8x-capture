"use client";

import { EyeSlashIcon, PencilSimpleIcon, XIcon } from "@phosphor-icons/react/ssr";
import { type PointerEvent, useEffect, useEffectEvent, useRef, useState } from "react";
import { Button } from "@/components/button";
import { firstInk } from "@/components/editor/draw-tools";
import { BoardTools, DrawOn, grabPicture } from "@/components/frozen-picture";
import type { Live } from "@/components/recording-controls";
import { pageKey } from "@/lib/keys";
import { recorder } from "@/lib/recorder/session";

/** Long enough for our page to be gone from the screen that's recorded. */
const GONE_MS = 600;

type Place = { x: number; y: number; width: number; height: number };
const at = ({ x, y, width, height }: Place) => ({
  left: `${x * 100}%`,
  top: `${y * 100}%`,
  width: `${width * 100}%`,
  height: `${height * 100}%`,
});

/**
 * What's being recorded, to hide and draw on. A tab or a window is shown live. The whole
 * screen has this page in it, so that's shown as it was just before they came back.
 *
 * Anything private in this picture would be in the recording twice: where it was, and here.
 * So the shared video holds its own picture for as long as ours can be seen in it.
 */
export function Stage({ live }: { live: Live }) {
  const board = recorder.board();
  const whole = live.surface === "screen" || live.surface === "unknown";
  const [watch, setWatch] = useState(!whole);
  const [tool, setTool] = useState<"hide" | "draw">();
  const [ink, setInk] = useState(firstInk);
  /** A picture taken from the live view, while it's drawn on. */
  const [frozen, setFrozen] = useState<HTMLCanvasElement>();
  const [failed, setFailed] = useState(false);
  /** Nobody is looking at this page, so it shows nothing. */
  const [away, setAway] = useState(false);
  /** The freeze that was started here. The small window has its own. */
  const held = useRef<number>(undefined);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const before = recorder.before();
  const still = watch ? frozen : away ? undefined : before?.picture;
  const { width = 16, height = 9 } = still ?? live.picture.getSettings();
  const ratio = width / height;
  const nothing = !still && (!watch || away);
  const paused = live.phase === "paused";

  function hold(from?: number) {
    held.current = recorder.board()?.freeze(from) ?? held.current;
  }
  function release() {
    clearTimeout(timer.current);
    if (held.current) recorder.board()?.unfreeze(held.current);
    held.current = undefined;
  }
  function later(change: () => void) {
    clearTimeout(timer.current);
    timer.current = setTimeout(change, GONE_MS);
  }

  async function draw() {
    setFailed(false);
    try {
      if (watch) {
        const picture = await grabPicture(live.picture, document);
        release();
        hold();
        setFrozen(picture);
      }
      setTool("draw");
    } catch (error) {
      console.error("The picture couldn't be frozen:", error);
      setFailed(true);
    }
  }
  function done() {
    setTool(undefined);
    if (!watch) return;
    setFrozen(undefined);
    if (live.surface === "tab") release();
    else later(release);
  }
  function change() {
    setTool(undefined);
    setFrozen(undefined);
    setWatch(!watch);
    if (watch) {
      clearTimeout(timer.current);
      release();
      hold(before?.at);
    } else later(release);
  }

  const leave = useEffectEvent(() => {
    if (watch) {
      // A window can have this page in it, as another tab. The last picture would still be here when they're back.
      if (document.hidden && live.surface !== "tab") setAway(true);
      return;
    }
    setAway(true);
    setTool(undefined);
    later(release);
  });
  const comeBack = useEffectEvent(() => {
    if (document.hidden) return;
    if (watch) {
      if (away) later(() => setAway(false));
      return;
    }
    clearTimeout(timer.current);
    setAway(false);
    const seen = recorder.before();
    if (seen) hold(seen.at);
  });
  useEffect(() => {
    const left = () => leave();
    const back = () => comeBack();
    const turned = () => (document.hidden ? leave() : comeBack());
    window.addEventListener("blur", left);
    window.addEventListener("focus", back);
    document.addEventListener("visibilitychange", turned);
    return () => {
      window.removeEventListener("blur", left);
      window.removeEventListener("focus", back);
      document.removeEventListener("visibilitychange", turned);
      clearTimeout(timer.current);
      // They went to another of our pages, or it's over. Then it lasts until the end.
      const [board, which] = [recorder.board(), held.current];
      if (which) setTimeout(() => recorder.board() === board && board?.unfreeze(which), GONE_MS);
    };
  }, []);

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    const key = pageKey(event);
    if (key === "escape" && tool === "draw") done();
    else if (key === "escape") setTool(undefined);
    else if (key === "h" && !nothing && tool !== "draw") setTool(tool ? undefined : "hide");
    else if (key === "p" && !nothing && !paused && !tool) void draw();
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKey(event);
    document.addEventListener("keydown", listener);
    return () => document.removeEventListener("keydown", listener);
  }, []);

  return (
    <div className="grid w-full justify-items-center gap-3">
      <div
        className="relative overflow-hidden rounded-video bg-surface ring-1 ring-line"
        // As large as leaves the tools and the controls on the screen.
        style={{ width: `min(100%, ${ratio} * max(12rem, 100svh - 20rem))`, aspectRatio: ratio }}
      >
        {still ? (
          <DrawOn picture={still} ink={tool === "draw" ? ink : undefined} className="size-full" />
        ) : watch ? (
          !away && <LiveView track={live.picture} />
        ) : (
          <p className="absolute inset-0 m-auto h-fit max-w-[36ch] px-4 text-center text-text-2">
            Go to what you want to show. When you come back, it’s here to hide or draw on.
          </p>
        )}
        {!nothing && board?.hidden().map((mask) => (
          <div key={mask.id} data-hidden className="absolute bg-black/35 ring-1 ring-white/70 backdrop-blur-lg ring-inset" style={at(mask)}>
            <button
              type="button"
              aria-label="Stop hiding this"
              title="Stop hiding this"
              onClick={() => board.stopHiding(mask.id)}
              className="press absolute top-1/2 left-1/2 z-1 grid size-7 -translate-1/2 place-items-center rounded-full bg-black/80 hover:bg-black"
            >
              <XIcon aria-hidden size={14} />
            </button>
          </div>
        ))}
        {tool === "hide" && (
          <Drag
            onPlace={(place) => {
              board?.hide(place);
              setTool(undefined);
            }}
          />
        )}
      </div>
      <div className="flex min-h-11 flex-wrap items-center justify-center gap-2">
        {tool === "draw" ? (
          <div>
            <BoardTools ink={ink} onInk={setInk} onDone={done} />
          </div>
        ) : (
          <>
            <Button
              aria-pressed={tool === "hide"}
              aria-keyshortcuts="H"
              title="Hide (H)"
              disabled={nothing}
              className={tool === "hide" ? "ring-text!" : ""}
              onClick={() => setTool(tool ? undefined : "hide")}
            >
              <EyeSlashIcon aria-hidden size={16} />
              Hide
            </Button>
            <Button aria-keyshortcuts="P" title="Draw (P)" disabled={nothing || paused} onClick={() => void draw()}>
              <PencilSimpleIcon aria-hidden size={16} />
              Draw
            </Button>
            {whole && (
              <Button variant="quiet" onClick={change}>
                {watch ? "Show how it looked before" : "Show it live"}
              </Button>
            )}
          </>
        )}
      </div>
      {!watch && still && !tool && (
        <p className="text-small text-text-2">This page isn’t in your video. It holds this picture until you go back.</p>
      )}
      {(tool === "hide" || failed) && (
        <p role="status" className={`text-small ${failed ? "text-warning" : "text-text-2"}`}>
          {failed ? "The picture couldn’t be frozen. Try again." : "Drag over what’s private. That spot is hidden in the whole video."}
        </p>
      )}
    </div>
  );
}

function LiveView({ track }: { track: MediaStreamTrack }) {
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (video.current) video.current.srcObject = new MediaStream([track]);
  }, [track]);
  return <video ref={video} autoPlay muted playsInline aria-label="What’s being recorded" className="size-full bg-black object-contain" />;
}

/** One drag across the picture makes one place. */
function Drag({ onPlace }: { onPlace: (place: Place) => void }) {
  const [from, setFrom] = useState<[number, number]>();
  const [to, setTo] = useState<[number, number]>();
  const place = from &&
    to && {
      x: Math.min(from[0], to[0]),
      y: Math.min(from[1], to[1]),
      width: Math.abs(from[0] - to[0]),
      height: Math.abs(from[1] - to[1]),
    };
  const point = (event: PointerEvent<HTMLElement>): [number, number] => {
    const box = event.currentTarget.getBoundingClientRect();
    const share = (value: number) => Math.min(1, Math.max(0, value));
    return [share((event.clientX - box.left) / box.width), share((event.clientY - box.top) / box.height)];
  };
  return (
    <div
      data-drag
      className="absolute inset-0 z-2 cursor-crosshair touch-none"
      onPointerDown={(event) => {
        if (event.button) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        setFrom(point(event));
        setTo(undefined);
      }}
      onPointerMove={(event) => from && setTo(point(event))}
      onPointerUp={() => {
        // A click alone isn't a place.
        if (place && (place.width > 0.005 || place.height > 0.005)) onPlace(place);
        setFrom(undefined);
        setTo(undefined);
      }}
      onPointerCancel={() => setFrom(undefined)}
    >
      {place && <div className="absolute bg-black/35 ring-1 ring-white backdrop-blur-lg ring-inset" style={at(place)} />}
    </div>
  );
}
