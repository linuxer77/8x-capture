"use client";

import { PauseIcon, PlayIcon } from "@phosphor-icons/react/ssr";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/button";
import { SplitLight } from "@/components/prism-light";
import { StartRecording } from "@/components/start-recording";
import { clock } from "@/lib/format";
import { Glass } from "./glass";
import { useRecover } from "./recover";
import styles from "./hero.module.css";

// The app itself, filmed from a bug to its fix. These are the times of its parts.
const FILM = {
  length: 51.8,
  parts: [
    { name: "Record", from: 0 },
    { name: "Hide", from: 11.33 },
    { name: "Assign", from: 24.1 },
    { name: "Fix", from: 29.07 },
  ],
};

const between = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
/** Follows the scroll closely, and lands softly. */
const ease = (value: number) => {
  const x = between(value, 0, 1);
  return x * x * (3 - 2 * x);
};
const isCalm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** How big the film is before anyone scrolls. The same as --small in the styles. */
const small = () => (innerWidth <= 760 ? 0.9 : 0.62);
/** From the top of the stage to the film. The same as --above in the styles. */
const above = () => (innerWidth <= 760 ? 24 : 62);
/** How long the glass takes to open, and how long it waits for the graphics chip first. */
const [OPENS, WAITS] = [1100, 900];

/** The promise, and two triangles of glass that open on a film. Scrolling makes it bigger. */
export function Hero() {
  const track = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const rays = useRef<HTMLDivElement>(null);
  const glass = useRef<HTMLCanvasElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const screen = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const line = useRef<HTMLDivElement>(null);
  /** What the drawing loop reads: it runs outside React, once a frame. */
  const now = useRef({ paused: false });

  const [light, setLight] = useState<"waiting" | "live" | "still">("waiting");
  const [opened, setOpened] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [second, setSecond] = useState(0);
  const recover = useRecover(video, () => !now.current.paused);

  useEffect(() => {
    const [trackNow, stageNow, raysNow] = [track.current!, stage.current!, rays.current!];
    const [canvas, videoNow, screenNow, barNow] = [glass.current!, video.current!, screen.current!, bar.current!];
    const calm = isCalm();
    // Nothing starts by itself for people who asked for less motion.
    now.current.paused = calm;
    let stone: Glass | undefined;
    // `open` is how far apart the glass is, and `amount` how far the page has scrolled.
    let [frame, last, open, amount, pointer, turn, slow, still, textured] = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    const born = performance.now();
    let opensAt = calm ? 0 : born + WAITS;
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
          // A moment to see the X before it opens.
          opensAt = Math.min(opensAt, Math.max(performance.now() + 250, born + 450));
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

    /** How tall the glass's part of the first screen is. The same as --first in the styles. */
    const first = () => (innerWidth <= 760 ? 340 : between(innerHeight * 0.66, 420, 700));

    /** How far the page has scrolled towards the open recording, from 0 to 1. */
    function scrolled() {
      const pin = (innerHeight - stageNow.offsetHeight) / 2;
      const pinned = scrollY + trackNow.getBoundingClientRect().top - pin;
      return between(scrollY / (pinned + innerHeight * 0.2), 0, 1);
    }

    /** The film starts small, right under the button, and grows into the middle of the screen. */
    function grow(wide: number) {
      const size = small() + wide * (1 - small());
      const middle = above() + (screenNow.offsetHeight * small()) / 2;
      const rest = screenNow.parentElement!.offsetTop + screenNow.offsetTop + screenNow.offsetHeight / 2;
      const away = (middle - rest) * (1 - wide);
      screenNow.style.transform = `translateY(${away}px) scale(${size})`;
      barNow.style.transform = `translateY(${away - (screenNow.offsetHeight * (1 - size)) / 2}px)`;
      barNow.style.width = `${size * 100}%`;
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
      const wide = ease(open);
      turn += ((calm ? 0 : pointer) - turn) * 0.06;
      // Closed, the X fits the first screen. Open, the glass is as tall as the film.
      const closed = Math.min((first() * 0.52) / 1.09, (box.width * 0.82) / 2);
      const unit = closed + ((player.height ? player.height / 1.09 : closed) - closed) * wide;
      const lift = (player.top - box.top + player.height / 2 - box.height / 2) / unit;
      const deep = (DISTANCE + 0.42) / DISTANCE;
      const half = player.width / 2 / unit;
      const rise = ease(open * 1.5);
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
      const opening = open < 1 && time >= opensAt;
      if (opening) open = calm ? 1 : Math.min(1, open + (passed * 1000) / OPENS);
      const moving = opening || amount !== goal;
      if (moving) {
        // Wheels move in steps. Closing part of the gap each frame makes that smooth.
        amount =
          calm || Math.abs(goal - amount) < 0.0005 ? goal : amount + (goal - amount) * (1 - Math.exp(-passed * 11));
        still = 0;
      }
      const play = seen && !now.current.paused;
      if (play !== wanted) {
        wanted = play;
        if (play) void videoNow.play().catch(() => {});
        else videoNow.pause();
      }
      setOpened(open > 0);
      if (seen) {
        for (const bar of line.current?.querySelectorAll<HTMLElement>("[data-from]") ?? []) {
          const [from, to] = [Number(bar.dataset.from), Number(bar.dataset.to)];
          bar.style.transform = `scaleX(${between((videoNow.currentTime - from) / (to - from), 0, 1)})`;
        }
        grow(ease(amount));
        screenNow.style.setProperty("--shut", `${50 - ease(open * 1.5) * 50}%`);
      }
      canvas.style.opacity = tooSlow && stone ? String(1 - ease(amount * 4)) : "";
      if (stone && seen && !(tooSlow && amount > 0.25)) {
        if (open > 0 && videoNow.readyState >= 2 && time - textured > 160) {
          stone.setPicture(videoNow);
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

  function go(to: number) {
    if (!video.current) return;
    video.current.currentTime = to;
    now.current.paused = false;
    void video.current.play();
  }

  return (
    <>
      <div className="relative z-2 px-(--side) pt-[clamp(2rem,6vh,4.5rem)] text-center">
        <h1 className="text-[clamp(2.5rem,5.4vw,5rem)] leading-[1.05] font-semibold tracking-[-0.02em] text-balance">
          Bug reports you can watch
        </h1>
        <p className="mx-auto mt-5 max-w-[44ch] text-[1.1875rem] leading-[1.75rem] text-balance text-text-2">
          Record your screen, hide what’s private and send a link.
        </p>
        <div className="mt-7 flex justify-center">
          <StartRecording className="h-12 px-6 text-[1.0625rem]" />
        </div>
      </div>

      <section ref={track} aria-label="Demo" className={styles.track}>
        <div ref={stage} data-open={opened ? "" : undefined} className={styles.stage}>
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
          {/* The same X, so that it's there before the live one is. */}
          {/* eslint-disable-next-line @next/next/no-img-element -- decoration, already the right size */}
          <img src="/demo/glass.webp" alt="" data-live={light === "live" ? "" : undefined} className={styles.glass} />
          <div className={styles.player}>
            <div ref={screen} className={styles.screen}>
              <video
                ref={video}
                src="/demo/film.mp4"
                muted
                playsInline
                loop
                preload="auto"
                poster="/demo/film.webp"
                aria-label="8x Capture in use: a failing export is recorded, the private details are hidden, it’s assigned to Sam, and Sam records the fix."
                className="size-full"
                onPlay={() => setPlaying(true)}
                onPause={() => setPlaying(false)}
                onError={recover}
                onTimeUpdate={({ currentTarget }) => setSecond(Math.floor(currentTarget.currentTime))}
              />
            </div>
            <div ref={bar} className={styles.controls}>
              <Button variant="icon" aria-label={playing ? "Pause" : "Play"} onClick={toggle}>
                {playing ? (
                  <PauseIcon aria-hidden size={16} weight="fill" />
                ) : (
                  <PlayIcon aria-hidden size={16} weight="fill" />
                )}
              </Button>
              <div ref={line} className="flex min-w-0 flex-1 gap-1.5 sm:gap-2">
                {FILM.parts.map(({ name, from }, index) => {
                  const to = FILM.parts[index + 1]?.from ?? FILM.length;
                  return (
                    <button
                      key={name}
                      type="button"
                      aria-label={`${name}, at ${clock(from * 1000)}`}
                      aria-current={second >= Math.floor(from) && second < Math.floor(to) ? "step" : undefined}
                      onClick={() => go(from + 0.05)}
                      className={styles.part}
                      style={{ flexGrow: to - from }}
                    >
                      <span className={styles.bar}>
                        <span data-from={from} data-to={to} />
                      </span>
                      <span className="truncate">{name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
