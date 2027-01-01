"use client";

import { type PointerEvent, type RefObject, useEffect, useRef, useState } from "react";
import { Glass } from "./glass";

/** What the page adds to what the hand does, and where the two end up. */
export type PrismView = { turn: number; lamp: number; shown: number };

const EYE = [0, 0.62, 5.6];
const ZOOM = 6.6;

/** Half the prism's width in the middle of its picture, as a share of the picture's height. It changes as it turns. */
export const silhouette = (turn: number) =>
  (0.352 * (Math.abs(Math.cos(turn)) + Math.abs(Math.sin(turn))) * ZOOM) / Math.hypot(0.64, EYE[2]) / 2;

/** While it moves, from best to fastest: rays through each dot, and the share of the full size. */
const LEVELS = [
  { rays: 2, share: 1 },
  { rays: 1, share: 1 },
  { rays: 1, share: 0.8 },
  { rays: 1, share: 0.7 },
];

/** A drag has short pauses, so it's only at rest after this many frames. */
const PAUSE = 8;

/** At rest, this many pictures are averaged into one clean one. */
const PICTURES = 64;

/**
 * A glass pyramid to turn by dragging. The light follows the pointer. It's sharpest at rest, so it always
 * comes to rest. Without a graphics chip it's a picture.
 */
export function Prism({ view }: { view: RefObject<PrismView> }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  /** What the drawing loop reads: it runs outside React, once a frame. */
  const hand = useRef({ turn: Math.PI / 4 - 0.1, speed: 0, lamp: 0, held: false });
  const [light, setLight] = useState<"waiting" | "live" | "still">("waiting");

  useEffect(() => {
    const paper = canvas.current!;
    const now = hand.current;
    let stone: Glass | undefined;
    let [frame, last, lamp, still, slow, level, before] = [0, 0, 0, 0, 0, 0, NaN];
    let [seen, gone, asked] = [false, false, false];

    function make() {
      asked = true;
      Glass.create(paper, "prism").then(
        (made) => {
          if (gone) return;
          stone = made;
          setLight("live");
        },
        () => !gone && setLight("still"),
      );
    }
    const lost = (event: Event) => {
      event.preventDefault();
      stone = undefined;
      setLight("still");
    };
    paper.addEventListener("webglcontextlost", lost);
    paper.addEventListener("webglcontextrestored", make);
    // It's at the end of the page, so nothing is built until someone is close.
    const watcher = new IntersectionObserver(
      ([entry]) => {
        seen = entry.isIntersecting;
        if (seen && !asked) make();
        if (seen && !frame) frame = requestAnimationFrame(step);
      },
      { rootMargin: "300px" },
    );
    watcher.observe(paper.parentElement!);

    function step(time: number) {
      frame = seen ? requestAnimationFrame(step) : 0;
      const passed = Math.min(0.1, (time - last) / 1000);
      last = time;
      if (!stone) return;
      if (!now.held) {
        now.speed *= Math.exp(-passed * 1.6);
        if (Math.abs(now.speed) < 0.01) now.speed = 0;
        now.turn += now.speed * passed;
      }
      lamp += (now.lamp - lamp) * (1 - Math.exp(-passed * 5));
      if (Math.abs(now.lamp - lamp) < 0.002) lamp = now.lamp;

      const turn = now.turn + view.current.turn;
      view.current.shown = turn;
      const place = turn + (lamp + view.current.lamp) * 3;
      const moved = Math.abs(place - before);
      const moving = moved !== 0;
      before = place;
      // Something else may have kept the computer busy last time, so each move tries a little better.
      if (moving && still > PAUSE) [slow, level] = [0, Math.max(0, level - 1)];
      still = moving ? 0 : still + 1;
      if (still > PAUSE + PICTURES) return;
      const resting = still > PAUSE;

      const box = paper.getBoundingClientRect();
      const { rays, share } = LEVELS[level];
      const fit = (most: number, dots: number) =>
        Math.min(devicePixelRatio || 1, most, Math.sqrt(dots / (box.width * box.height)));
      const scale = resting ? fit(2, 2_400_000) : fit(1.5, 900_000) * share;
      const [width, height] = [Math.round(box.width * scale), Math.round(box.height * scale)];
      const resized = width !== stone.width || height !== stone.height;
      if (resized) stone.resize(width, height);
      Object.assign(stone.scene, {
        ...{ eye: EYE, look: [0, -0.02, 0], zoom: ZOOM, turn },
        ...{ lamp: lamp + view.current.lamp, star: 0, power: 1.05 },
      });
      if (moving) {
        // Older frames hide the grain, but smear the edges, so they only count when it's slow.
        const dots = moved * 200 * scale;
        stone.add(0.8 * Math.exp(-dots * 1.5));
        for (let ray = 1; ray < rays; ray++) stone.add(1);
      } else {
        stone.add(1);
        // The first one at full size has nothing before it, so it gets a few rays at once.
        if (resized) for (let ray = 0; ray < 3; ray++) stone.add(1);
      }
      stone.present();

      // A slow computer gets fewer rays while it moves, then a smaller picture.
      if (moving) slow = passed > 0.024 ? slow + 1 : Math.max(0, slow - 0.5);
      if (slow > 12 && level < LEVELS.length - 1) [slow, level] = [0, level + 1];
    }
    return () => {
      gone = true;
      seen = false;
      cancelAnimationFrame(frame);
      watcher.disconnect();
      paper.removeEventListener("webglcontextlost", lost);
      paper.removeEventListener("webglcontextrestored", make);
    };
  }, [view]);

  function grab(event: PointerEvent<HTMLCanvasElement>) {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    Object.assign(hand.current, { held: true, speed: 0 });
  }
  function follow(event: PointerEvent<HTMLCanvasElement>) {
    const { width, left } = event.currentTarget.getBoundingClientRect();
    hand.current.lamp = ((event.clientX - left) / width - 0.5) * 1.6;
    if (!hand.current.held) return;
    const by = (event.movementX / width) * 5;
    hand.current.turn += by;
    // How fast it was going when it's let go. It keeps turning, and slows down.
    hand.current.speed = hand.current.speed * 0.6 + by * 60 * 0.4;
  }
  const release = () => {
    hand.current.held = false;
  };

  return (
    <div className="relative size-full">
      {light !== "live" && (
        // eslint-disable-next-line @next/next/no-img-element -- it picks its own size
        <img
          src="/art/prism.webp"
          srcSet="/art/prism-small.webp 900w, /art/prism.webp 1504w"
          sizes="(max-width: 960px) 100vw, 960px"
          alt=""
          loading="lazy"
          hidden={light === "waiting"}
          className="pointer-events-none absolute inset-0 size-full object-contain mask-x-from-70% mask-b-from-85% mix-blend-lighten"
        />
      )}
      <canvas
        ref={canvas}
        role="img"
        aria-label="A glass prism. Drag to turn it."
        hidden={light === "still"}
        onPointerDown={grab}
        onPointerMove={follow}
        onPointerUp={release}
        onPointerCancel={release}
        className={`absolute inset-0 size-full cursor-grab touch-pan-y mask-x-from-80% mask-b-from-80% transition-opacity duration-700 select-none active:cursor-grabbing ${light === "live" ? "" : "opacity-0"}`}
      />
    </div>
  );
}
