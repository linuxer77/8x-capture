"use client";

import { Pause, Play, X } from "lucide-react";
import { type PointerEvent, useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/button";
import { LinkButton } from "@/components/link-button";
import { SplitLight } from "@/components/prism-light";
import { clock } from "@/lib/format";
import { canRecord } from "@/lib/recorder/session";
import { Glass } from "./glass";
import styles from "./hero.module.css";

/** Shares of the picture, from 0 to 1. */
type Cover = { id: number; x: number; y: number; w: number; h: number };

// A real recording made with this app, by design/demo/make.mjs. The app in it is invented.
const DEMO = { length: 21.1, bug: 14.3, width: 1280, height: 720 };
/** The email column and the key. */
const PRIVATE = [
  { x: 0.462, y: 0.332, w: 0.215, h: 0.578 },
  { x: 0.622, y: 0.128, w: 0.196, h: 0.066 },
];

const between = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
/** Follows the scroll closely, and lands softly. */
const ease = (value: number) => {
  const x = between(value, 0, 1);
  return x * x * (3 - 2 * x);
};
const isCalm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const noChange = () => () => {};
let lastId = 0;

/** The promise, and two triangles of glass. Scrolling opens them, and the recording plays and grows between them. */
export function Hero() {
  const track = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const rays = useRef<HTMLDivElement>(null);
  const glass = useRef<HTMLCanvasElement>(null);
  const view = useRef<HTMLCanvasElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const screen = useRef<HTMLDivElement>(null);
  const line = useRef<HTMLDivElement>(null);
  const seek = useRef<HTMLInputElement>(null);
  /** What the drawing loop reads: it runs outside React, once a frame. */
  const now = useRef({ covers: [] as Cover[], paused: false });

  const [light, setLight] = useState<"waiting" | "live" | "still">("waiting");
  /** Closed, opening, or open wide enough to use. */
  const [phase, setPhase] = useState<"closed" | "opening" | "open">("closed");
  const [playing, setPlaying] = useState(false);
  const [second, setSecond] = useState(0);
  const [covers, setCovers] = useState<Cover[]>([]);
  const [looking, setLooking] = useState(false);
  const [say, setSay] = useState<string>();
  const records = useSyncExternalStore(noChange, canRecord, () => undefined);

  useEffect(() => {
    now.current.covers = covers;
  }, [covers]);

  useEffect(() => {
    const [trackNow, stageNow, raysNow] = [track.current!, stage.current!, rays.current!];
    const [canvas, viewNow, videoNow, screenNow] = [glass.current!, view.current!, video.current!, screen.current!];
    const pen = viewNow.getContext("2d")!;
    const calm = isCalm();
    // Nothing starts by itself for people who asked for less motion.
    now.current.paused = calm;
    let stone: Glass | undefined;
    let [frame, last, amount, pointer, turn, slow, still, textured] = [0, 0, 0, 0, 0, 0, 0, 0];
    // Slower computers get a smaller picture instead of a jerky one. Scrolling costs more, so it has its own size.
    const quality = { closed: 1, open: 1 };
    let [tooSlow, crawling] = [false, 0];
    let [seen, gone, wanted] = [true, false, false];

    const make = () =>
      Glass.create(canvas).then(
        (made) => {
          if (gone) return;
          stone = made;
          still = 0;
          setLight("live");
        },
        () => !gone && setLight("still"),
      );
    void make();
    // Some computers restart their graphics when the first video plays. Preventing the default lets the glass return.
    const lost = (event: Event) => {
      event.preventDefault();
      stone = undefined;
      setLight("still");
    };
    const follow = (event: globalThis.PointerEvent) => {
      if (event.pointerType === "mouse") pointer = (event.clientX / innerWidth) * 2 - 1;
    };
    canvas.addEventListener("webglcontextlost", lost);
    canvas.addEventListener("webglcontextrestored", make);
    stageNow.addEventListener("pointermove", follow);
    const watcher = new IntersectionObserver(([entry]) => (seen = entry.isIntersecting));
    watcher.observe(stageNow);

    function paint() {
      if (videoNow.readyState < 2) return;
      pen.drawImage(videoNow, 0, 0, viewNow.width, viewNow.height);
      // These pixels are replaced, and rounded outwards so that no edge is left.
      pen.fillStyle = "#0b0b0c";
      for (const cover of now.current.covers) {
        const left = Math.floor(cover.x * viewNow.width) - 1;
        const top = Math.floor(cover.y * viewNow.height) - 1;
        const right = Math.ceil((cover.x + cover.w) * viewNow.width) + 1;
        const bottom = Math.ceil((cover.y + cover.h) * viewNow.height) + 1;
        pen.fillRect(left, top, right - left, bottom - top);
      }
      const at = videoNow.currentTime;
      line.current?.style.setProperty("--at", `${between(at / DEMO.length, 0, 1) * 100}%`);
      if (seek.current && document.activeElement !== seek.current) seek.current.value = String(at);
      setSecond(Math.floor(at));
    }

    /** How tall the glass's part of the first screen is. The same as --first in the styles. */
    const first = () => (innerWidth <= 760 ? 340 : between(innerHeight * 0.66, 420, 700));

    /** How far the page has scrolled towards the open recording, from 0 to 1. */
    function scrolled() {
      const pin = (innerHeight - stageNow.offsetHeight) / 2;
      const pinned = scrollY + trackNow.getBoundingClientRect().top - pin;
      return between(scrollY / (pinned + innerHeight * 0.5), 0, 1);
    }

    /** The recording starts small, where the glass is, and grows into the middle of the screen. */
    function grow(wide: number) {
      const middle = first() * 0.4;
      const rest = screenNow.parentElement!.offsetTop + screenNow.offsetTop + screenNow.offsetHeight / 2;
      const away = (middle - rest) * (1 - wide);
      screenNow.style.transform = `translateY(${away}px) scale(${0.46 + wide * 0.54})`;
      raysNow.style.transform = `translateY(${rest + away}px) scale(${1 + wide * 0.45})`;
      raysNow.style.opacity = String(1 - wide * 0.35);
    }

    function compose(made: Glass, time: number) {
      const box = stageNow.getBoundingClientRect();
      const player = screenNow.getBoundingClientRect();
      const most = Math.sqrt(1_100_000 / (box.width * box.height));
      const scale = Math.min(devicePixelRatio || 1, 1.5, most) * (amount > 0 ? quality.open : quality.closed);
      const [width, height] = [Math.round(box.width * scale), Math.round(box.height * scale)];
      if (Math.abs(width - made.width) > 2 || Math.abs(height - made.height) > 2) made.resize(width, height);

      const DISTANCE = 5.6;
      const wide = ease(amount);
      turn += ((calm ? 0 : pointer) - turn) * 0.06;
      // Closed, the X fits the first screen. Open, the glass is as tall as the recording.
      const closed = Math.min((first() * 0.52) / 1.09, (box.width * 0.82) / 2);
      const unit = closed + ((player.height ? player.height / 1.09 : closed) - closed) * wide;
      const lift = (player.top - box.top + player.height / 2 - box.height / 2) / unit;
      const deep = (DISTANCE + 0.42) / DISTANCE;
      const half = player.width / 2 / unit;
      const rise = ease(amount * 1.5);
      Object.assign(made.scene, {
        ...{ eye: [0, lift, DISTANCE], look: [0, lift, 0], zoom: (unit * DISTANCE) / (box.height / 2) },
        ...{ gap: wide * (half + 0.035), turn: turn * 0.16 + wide * 0.16 },
        lamp: (calm ? 0.3 : Math.sin(time / 5200) * 0.55) + turn * 0.5,
        ...{ power: 1 - wide * 0.45, star: Math.max(0, 1 - wide * 1.6), line: wide * 0.3 },
        screen: [
          lift * (1 - deep),
          half * deep * 0.995,
          Math.max(0.0001, ((rise * player.height) / 2 / unit) * deep * 0.995),
          rise > 0 ? 0.5 - wide * 0.22 : 0,
        ],
      });
    }

    function step(time: number) {
      const passed = Math.min(0.1, (time - last) / 1000);
      last = time;
      const goal = calm ? 1 : scrolled();
      const moving = amount !== goal;
      if (moving) {
        // Wheels move in steps. Closing part of the gap each frame makes that smooth.
        amount =
          calm || Math.abs(goal - amount) < 0.0005 ? goal : amount + (goal - amount) * (1 - Math.exp(-passed * 11));
        still = 0;
      }
      const play = amount > 0.004 && seen && !now.current.paused;
      if (play !== wanted) {
        wanted = play;
        if (play) void videoNow.play().catch(() => {});
        else videoNow.pause();
      }
      setPhase(amount === 0 ? "closed" : amount < 0.86 ? "opening" : "open");
      if (seen) {
        grow(ease(amount));
        screenNow.style.setProperty("--shut", `${50 - ease(amount * 1.5) * 50}%`);
        if (amount > 0) paint();
      }
      canvas.style.opacity = tooSlow && stone ? String(1 - ease(amount * 4)) : "";
      if (stone && seen && !(tooSlow && amount > 0.25)) {
        if (amount > 0 && time - textured > 160) {
          stone.setPicture(viewNow);
          textured = time;
        }
        compose(stone, time);
        if (!calm || moving) {
          stone.add(moving ? 0.35 : 0.84);
          stone.present();
        } else if (still < 60) {
          stone.add(still++ ? 1 : 0);
          stone.present();
        }
        // One long pause is nothing. Many in a row are a computer that can’t do this.
        crawling = passed > 0.09 ? crawling + 1 : Math.max(0, crawling - 1);
        slow = passed > 0.026 ? slow + 1 : Math.max(0, slow - 0.5);
        if (slow > (passed > 0.09 ? 8 : 40)) {
          const which = amount > 0 ? "open" : "closed";
          if (quality[which] > 0.45) quality[which] *= 0.8;
          else if (crawling > 12) {
            // Not even the smallest is smooth. While scrolling, the glass fades away. Closed, a still takes its place.
            if (amount > 0) tooSlow = true;
            else {
              stone = undefined;
              setLight("still");
            }
          }
          slow = 0;
        }
      }
      frame = requestAnimationFrame(step);
    }
    frame = requestAnimationFrame(step);
    return () => {
      gone = true;
      cancelAnimationFrame(frame);
      watcher.disconnect();
      canvas.removeEventListener("webglcontextlost", lost);
      canvas.removeEventListener("webglcontextrestored", make);
      stageNow.removeEventListener("pointermove", follow);
    };
  }, []);

  function toggle() {
    if (!video.current) return;
    now.current.paused = !video.current.paused;
    if (video.current.paused) void video.current.play();
    else video.current.pause();
  }

  const place = useCallback((event: PointerEvent, target: Element) => {
    const box = target.getBoundingClientRect();
    return [
      between((event.clientX - box.left) / box.width, 0, 1),
      between((event.clientY - box.top) / box.height, 0, 1),
    ];
  }, []);

  /** Draws a new cover from corner to corner. */
  function draw(event: PointerEvent<HTMLCanvasElement>) {
    // A finger on the recording scrolls the page.
    if (event.button || event.pointerType === "touch") return;
    const canvas = event.currentTarget;
    canvas.setPointerCapture(event.pointerId);
    const [x, y] = place(event, canvas);
    const id = ++lastId;
    let size = { w: 0, h: 0 };
    canvas.onpointermove = (move) => {
      const [u, v] = place(move as unknown as PointerEvent, canvas);
      size = { w: Math.abs(u - x), h: Math.abs(v - y) };
      const cover = { id, x: Math.min(x, u), y: Math.min(y, v), ...size };
      setCovers((all) => [...all.filter((other) => other.id !== id), cover]);
    };
    canvas.onpointerup = canvas.onpointercancel = () => {
      canvas.onpointermove = canvas.onpointerup = canvas.onpointercancel = null;
      if (size.w < 0.012 || size.h < 0.012) setCovers((all) => all.filter((other) => other.id !== id));
      else setSay("Covered. Drag it to move it, or try looking underneath.");
    };
  }

  const move = (cover: Cover, x: number, y: number) =>
    setCovers((all) =>
      all.map((other) =>
        other.id === cover.id ? { ...cover, x: between(x, 0, 1 - cover.w), y: between(y, 0, 1 - cover.h) } : other,
      ),
    );
  const remove = (cover: Cover) => setCovers((all) => all.filter((other) => other.id !== cover.id));

  function drag(event: PointerEvent<HTMLDivElement>, cover: Cover) {
    if ((event.target as Element).closest("button")) return;
    const element = event.currentTarget;
    element.setPointerCapture(event.pointerId);
    const box = view.current!.getBoundingClientRect();
    const [fromX, fromY] = [event.clientX, event.clientY];
    element.onpointermove = (to) =>
      move(cover, cover.x + (to.clientX - fromX) / box.width, cover.y + (to.clientY - fromY) / box.height);
    element.onpointerup = element.onpointercancel = () => (element.onpointermove = null);
  }

  function look() {
    setLooking(true);
    setSay("Nothing there. The pixels were replaced, not covered by a layer.");
    setTimeout(() => setLooking(false), 2600);
  }

  return (
    <>
      <div className="relative z-2 px-(--side) pt-[clamp(2rem,6vh,4.5rem)] text-center">
        <h1 className="text-[clamp(2.375rem,5.6vw,5rem)] leading-none font-semibold tracking-[-0.04em]">
          Show the bug. <br />
          Keep the rest private.
        </h1>
        <p className="mx-auto mt-5 max-w-[46ch] text-[1.1875rem] leading-[1.875rem] text-balance text-text-2">
          Record your screen in the browser and hide what’s private. The original never leaves your computer.
        </p>
        {records !== false && (
          <div className="mt-6">
            <LinkButton href="/record" variant="primary" className="h-12 px-6 text-[1.0625rem] pointer-coarse:h-12">
              Start recording
            </LinkButton>
          </div>
        )}
        <p className="mt-3 text-small font-normal text-text-2">
          {records === false
            ? "To record, open this page in Chrome, Edge or Firefox on a computer."
            : "Chrome, Edge and Firefox on a computer. No account needed to record."}
        </p>
      </div>

      <section ref={track} aria-label="Demo" className={styles.track}>
        <div ref={stage} data-phase={phase} className={styles.stage}>
          <div ref={rays} aria-hidden className={styles.rays}>
            <SplitLight className="top-0 left-1/2 [--long:max(860px,76vw)]" />
          </div>
          <canvas
            ref={glass}
            aria-hidden
            hidden={light === "still"}
            data-live={light === "live" ? "" : undefined}
            className={styles.glass}
          />
          {light === "still" && (
            // eslint-disable-next-line @next/next/no-img-element -- decoration, already the right size
            <img src="/demo/glass.webp" alt="" className={styles.glass} />
          )}
          <div className={styles.player}>
            <div ref={screen} className={`${styles.screen} ${looking ? styles.looking : ""}`}>
              <canvas
                ref={view}
                width={DEMO.width}
                height={DEMO.height}
                role="img"
                aria-label="A recording of an invented customer list, where an export comes out empty. Drag across it to cover something."
                onPointerDown={draw}
                className={styles.view}
              />
              {covers.map((cover, index) => (
                <div
                  key={cover.id}
                  role="group"
                  tabIndex={0}
                  aria-label={`Cover ${index + 1}. Arrow keys move it, Delete removes it.`}
                  onPointerDown={(event) => drag(event, cover)}
                  onKeyDown={(event) => {
                    const by = event.shiftKey ? 10 : 1;
                    const [dx, dy] =
                      { ArrowLeft: [-by, 0], ArrowRight: [by, 0], ArrowUp: [0, -by], ArrowDown: [0, by] }[event.key] ??
                      [];
                    if (dx !== undefined) {
                      event.preventDefault();
                      move(cover, cover.x + dx / DEMO.width, cover.y + dy! / DEMO.height);
                    } else if (event.key === "Delete" || event.key === "Backspace") remove(cover);
                  }}
                  className={styles.cover}
                  style={{
                    ...{ left: `${cover.x * 100}%`, top: `${cover.y * 100}%` },
                    ...{ width: `${cover.w * 100}%`, height: `${cover.h * 100}%` },
                  }}
                >
                  <span className={styles.none}>nothing here</span>
                  <span className={styles.pane} />
                  <button
                    type="button"
                    aria-label="Remove this cover"
                    onClick={() => remove(cover)}
                    className={styles.remove}
                  >
                    <X aria-hidden size={14} strokeWidth={1.5} />
                  </button>
                </div>
              ))}
            </div>
            <video
              ref={video}
              muted
              playsInline
              loop
              preload="auto"
              hidden
              onPlay={() => setPlaying(true)}
              onPause={() => setPlaying(false)}
            >
              <source src="/demo/recording-av1.mp4" type='video/mp4; codecs="av01.0.08M.08"' />
              <source src="/demo/recording.mp4" type="video/mp4" />
            </video>
            <div className={styles.controls}>
              <div className="mt-3 flex items-center gap-3">
                <Button variant="icon" aria-label={playing ? "Pause" : "Play"} onClick={toggle}>
                  {playing ? (
                    <Pause aria-hidden size={16} strokeWidth={1.5} />
                  ) : (
                    <Play aria-hidden size={16} strokeWidth={1.5} />
                  )}
                </Button>
                <span className="font-mono text-small text-text-2 tabular-nums">
                  <span className="text-text">{clock(second * 1000)}</span> / {clock(DEMO.length * 1000)}
                </span>
                <div ref={line} className={styles.line}>
                  <span className={styles.played} />
                  <span className={styles.head} />
                  <span
                    className={styles.bug}
                    style={{ left: `${(DEMO.bug / DEMO.length) * 100}%` }}
                    title={`Bug at ${clock(DEMO.bug * 1000)}`}
                  />
                  <input
                    ref={seek}
                    type="range"
                    min={0}
                    max={DEMO.length}
                    step={0.1}
                    defaultValue={0}
                    aria-label="Position"
                    aria-valuetext={`${clock(second * 1000)} of ${clock(DEMO.length * 1000)}`}
                    onChange={(event) => {
                      if (video.current) video.current.currentTime = Number(event.target.value);
                    }}
                  />
                </div>
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
                <p role="status" className="flex-[1_1_260px] text-text-2">
                  {say ?? (
                    <>
                      <span className="pointer-coarse:hidden">Drag across the recording to cover something.</span>
                      <span className="hidden pointer-coarse:inline">Try covering what’s private.</span>
                    </>
                  )}
                </p>
                {covers.length === 0 ? (
                  <Button
                    onClick={() => {
                      setCovers(PRIVATE.map((cover) => ({ ...cover, id: ++lastId })));
                      setSay("The emails and the key are covered. Try looking underneath.");
                    }}
                  >
                    Cover the private parts
                  </Button>
                ) : (
                  <Button onClick={look} disabled={looking}>
                    Look underneath
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
