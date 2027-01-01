"use client";

import { type CSSProperties, type PointerEvent, useEffect, useRef, useState } from "react";
import { StartRecording } from "@/components/start-recording";
import { Light, type LightScene } from "./light";
import { OneRecording } from "./one-recording";
import { Prism, type PrismView, silhouette } from "./prism";
import styles from "./spectrum.module.css";

const STEPS = [
  { name: "Record", tone: "#ff6b78", title: "Record what you see", text: "A tab, a window or the whole screen. Voice and camera are up to you." },
  { name: "Mark", tone: "#ff5fb4", title: "Mark the moment", text: "Press Bug while you talk, and everyone can jump straight to it." },
  { name: "Trim", tone: "#ee5ae6", title: "Cut the wait", text: "Drag the ends in. What you cut isn’t in the shared video." },
  { name: "Hide", tone: "#c768ff", title: "Hide what’s private", text: "Emails, keys and names are found and covered on your computer." },
  { name: "Share", tone: "#9b7dff", title: "Send one link", text: "Anyone can watch without an account. Add a password if you like." },
  { name: "Discuss", tone: "#6f93ff", title: "Talk in the video", text: "Every comment stays at the second it’s about." },
  { name: "Hand off", tone: "#4fb0ff", title: "Hand it over", text: "It becomes steps that a teammate or a coding agent can follow." },
];

/** How bright the other colours are while one is talked about. */
const DIM = 0.3;
/** And how much wider it gets, at the cost of the others. */
const WIDER = 1.7;

/** When each part happens, in screens scrolled since the stage stopped moving. The track's height fits it. */
const WHEN = {
  beam: [-0.6, 0.12],
  inside: [0.1, 0.22],
  reach: [0.2, 0.5],
  open: [0.26, 0.6],
  steps: 0.6,
  each: 0.2,
  end: 2,
} as const;

const between = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
const part = (at: number, [from, to]: readonly [number, number]) => between((at - from) / (to - from), 0, 1);
const ease = (x: number) => x * x * (3 - 2 * x);

/** One white beam, and the seven steps inside it. Scrolling sends the light through the prism. */
export function Spectrum() {
  const track = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const stone = useRef<HTMLDivElement>(null);
  const paper = useRef<HTMLCanvasElement>(null);
  const list = useRef<HTMLOListElement>(null);
  /** Shared with the prism, which draws itself. */
  const view = useRef<PrismView>({ turn: 0, lamp: 0, shown: Math.PI / 4 - 0.1 });

  /** The band under the pointer or the keyboard, until the page scrolls on. */
  const hand = useRef({ on: -1, x: 0, y: 0 });
  const [pointed, setPointed] = useState(-1);

  /** -1 before the first step, and 7 after the last. */
  const [step, setStep] = useState(-1);
  const [opened, setOpened] = useState(false);
  /** Without a graphics chip, the light is drawn with flat shapes. */
  const [flat, setFlat] = useState<LightScene>();

  useEffect(() => {
    const [trackNow, stageNow, stoneNow] = [track.current!, stage.current!, stone.current!];
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const [glow, widths] = [STEPS.map(() => 1), STEPS.map(() => 1)];
    let [touch, before] = [0, 0];
    let light: Light | undefined;
    let [frame, last, at, slow, share, drawn] = [0, 0, NaN, 0, 1, ""];
    let [seen, asked] = [false, false];

    function measure() {
      const [wide, tall, unit] = [stageNow.offsetWidth, stageNow.offsetHeight, stoneNow.offsetHeight];
      const [x, y] = [stoneNow.offsetLeft, stoneNow.offsetTop];
      const half = silhouette(view.current.shown) * unit;
      const phone = wide < 820;
      // The colours leave through a slit in the glass's right side, which leans.
      const [slit, lean] = [unit * 0.062, unit * 0.04];
      const at = [x + half * 0.98, y + unit * 0.02] as const;
      const ends = phone ? ([y - tall * 0.22, y + tall * 0.21] as const) : ([-tall * 0.1, tall * 0.98] as const);
      return {
        unit,
        ...{ from: [-2, y - Math.min(tall * 0.125, (x - half) * 0.7)], in: [x - half, y - unit * 0.01], out: at },
        ...{ top: [at[0] - lean, at[1] - slit], bottom: [at[0] + lean, at[1] + slit] },
        ends,
        foot: [x + unit * 0.5, y + unit * 0.36],
      } satisfies Partial<LightScene>;
    }

    /** Each button is the shape of its band, with the name along the middle. */
    function place({ top, bottom, ends }: ReturnType<typeof measure>, cuts: number[], open: number) {
      const wide = stageNow.offsetWidth;
      const slit = (bottom[1] - top[1]) / 2;
      const aim = (ends[0] + ends[1]) / 2;
      const [high, low] = [aim - slit + (ends[0] - aim + slit) * open, aim + slit + (ends[1] - aim - slit) * open];
      const edge = (share: number) => [
        ...[top[0] + (bottom[0] - top[0]) * share, top[1] + (bottom[1] - top[1]) * share],
        high + (low - high) * share,
      ];
      list.current!.querySelectorAll<HTMLElement>("button").forEach((band, index) => {
        const [x1, y1, end1] = edge(cuts[index]);
        const [x2, y2, end2] = edge(cuts[index + 1]);
        band.style.clipPath = `polygon(${x1}px ${y1}px, ${wide}px ${end1}px, ${wide}px ${end2}px, ${x2}px ${y2}px)`;
        const [x, y, end] = edge((cuts[index] + cuts[index + 1]) / 2);
        const far = wide < 820 ? 0.5 : 0.56;
        const name = band.querySelector<HTMLElement>("[data-name]")!;
        const lean = Math.atan2(end - y, wide - x);
        name.style.transform = `translate(${x + (wide - x) * far}px, ${y + (end - y) * far}px) rotate(${lean}rad) translateY(-50%)`;
      });
    }

    function draw(time: number) {
      frame = seen ? requestAnimationFrame(draw) : 0;
      const passed = Math.min(0.1, (time - last) / 1000);
      last = time;
      const goal = -trackNow.getBoundingClientRect().top / stageNow.offsetHeight;
      // Wheels move in steps. Closing part of the gap each frame makes that smooth.
      if (calm || Number.isNaN(at) || Math.abs(goal - at) < 0.0005) at = goal;
      else at += (goal - at) * (1 - Math.exp(-passed * 9));

      // With less motion the light is already there, and only the steps change.
      const when = (name: "beam" | "inside" | "reach" | "open") => (calm ? 1 : part(at, WHEN[name]));
      const [beam, inside, reach, open] = [when("beam"), when("inside"), when("reach"), ease(when("open"))];
      const now = at >= WHEN.end ? 7 : calm && at < WHEN.steps ? 0 : between(Math.floor((at - WHEN.steps) / WHEN.each), -1, 6);
      if (Math.abs(goal - before) > 0.004) hand.current.on = -1;
      before = goal;
      const on = now >= 0 && hand.current.on >= 0 ? hand.current.on : now;
      setStep(now);
      setPointed(on === now ? -1 : on);
      setOpened(open > 0.7);
      const closer = (rate: number) => (calm ? 1 : 1 - Math.exp(-passed * rate));
      touch += ((hand.current.on >= 0 ? 1 : 0) - touch) * closer(7);
      glow.forEach((old, index) => {
        const wanted = on < 0 || on > 6 || index === on ? 1 : DIM;
        glow[index] = old + (wanted - old) * closer(8);
        widths[index] += ((index === on ? WIDER : 1) - widths[index]) * closer(7);
      });

      const whole = widths.reduce((sum, width) => sum + width, 0);
      const cuts = [0];
      for (const width of widths) cuts.push(cuts[cuts.length - 1] + width / whole);

      // The glass is nearly black until the light comes close. It has no colour of its own: that's all in the light.
      const lit = ease(between((beam - 0.55) / 0.45, 0, 1));
      const flash = calm ? 0 : inside > 0 ? (1 - part(at, [WHEN.inside[0], 0.7])) ** 2 : 0;
      stoneNow.style.opacity = String(0.1 + lit * 0.9);
      stoneNow.style.filter = `grayscale(1) brightness(${1 + flash * 0.7})`;
      // It turns to meet the beam, then a little with every step.
      const met = ease(beam);
      view.current.turn = calm ? 0 : (1 - met) * -0.75 + between((at - WHEN.open[0]) / WHEN.each, 0, 9) * 0.025;
      view.current.lamp = calm ? 0 : (1 - met) * -0.5;

      const places = measure();
      place(places, cuts, open);
      const scene = { ...places, beam, inside, reach: reach * 1.17, open, flash, glow, cuts, hand: [hand.current.x, hand.current.y, touch] as const };
      if (!light) {
        const key = [stageNow.offsetWidth, stageNow.offsetHeight, on, beam > 0.5, open > 0.1].join();
        if (key !== drawn) setFlat({ ...scene, glow: [...glow] });
        drawn = key;
        return;
      }
      const size = [stageNow.offsetWidth, stageNow.offsetHeight] as const;
      const most = Math.min(devicePixelRatio || 1, 1.5, Math.sqrt(1_300_000 / (size[0] * size[1])));
      light.draw(scene, size, Math.max(0.6, most * share), calm ? 3 : time / 1000);
      // A slow computer gets fewer dots.
      slow = passed > 0.021 ? slow + 1 : Math.max(0, slow - 0.5);
      if (slow > 20 && share > 0.5) [slow, share] = [0, share * 0.82];
    }

    const canvas = paper.current!;
    const lost = (event: Event) => {
      event.preventDefault();
      light = undefined;
    };
    const make = () => {
      light = Light.create(canvas);
      drawn = "";
      if (light) setFlat(undefined);
    };
    canvas.addEventListener("webglcontextlost", lost);
    canvas.addEventListener("webglcontextrestored", make);
    const watcher = new IntersectionObserver(([entry]) => {
      seen = entry.isIntersecting;
      if (seen && !asked) {
        asked = true;
        make();
      }
      if (seen && !frame) frame = requestAnimationFrame(draw);
    });
    watcher.observe(stageNow);
    return () => {
      seen = false;
      cancelAnimationFrame(frame);
      watcher.disconnect();
      canvas.removeEventListener("webglcontextlost", lost);
      canvas.removeEventListener("webglcontextrestored", make);
    };
  }, []);

  function point(event: PointerEvent<HTMLButtonElement>, index: number) {
    if (event.pointerType !== "mouse") return;
    const { left, top } = stage.current!.getBoundingClientRect();
    const [x, y] = [event.clientX - left, event.clientY - top];
    // Scrolling under a resting pointer isn't pointing.
    if (x !== hand.current.x || y !== hand.current.y) Object.assign(hand.current, { on: index, x, y });
  }
  const leave = () => {
    hand.current.on = -1;
  };

  function go(index: number) {
    const top = scrollY + track.current!.getBoundingClientRect().top;
    const screens = WHEN.steps + WHEN.each * (index + 0.5);
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    scrollTo({ top: top + screens * stage.current!.offsetHeight, behavior: calm ? "instant" : "smooth" });
  }

  const shown = pointed < 0 ? step : pointed;
  const current = STEPS[between(shown, 0, 6)];
  const done = step > 6;
  const fades = (visible: boolean) => `${styles.fades} ${visible ? "" : styles.away}`;

  return (
    <section ref={track} aria-label="How it works" className={`${styles.track} mt-16 sm:mt-24`}>
      <div ref={stage} className={styles.stage}>
        <div ref={stone} className={styles.prism}>
          <Prism view={view} />
        </div>
        <canvas ref={paper} aria-hidden hidden={!!flat} className={styles.light} />
        {flat && (
          <svg aria-hidden className={styles.light} fill="none" stroke="#fff" >
            {flat.beam > 0.5 &&
              [0.045, 0.02, 0.006].map((wide) => (
                <path
                  key={wide}
                  d={`M${flat.from} L${flat.in} L${flat.out}`}
                  strokeWidth={flat.unit * wide}
                  opacity={wide > 0.01 ? 0.18 : 1}
                />
              ))}
          </svg>
        )}

        <h2 className={`${styles.title} ${fades(!done)}`}>
          One recording.
          <span className="block text-text-2">Seven steps.</span>
        </h2>
        <h2 className={`${styles.title} max-w-[9em] ${fades(done)}`}>Show someone the bug</h2>

        {/* The list below says the same to screen readers. */}
        <div aria-hidden className={`${styles.now} ${fades(opened && !done)}`} style={{ "--tone": current.tone } as CSSProperties}>
          <OneRecording step={shown} />
          <p className="mt-4 text-[1.25rem] leading-7 font-semibold tracking-[-0.015em]">{current.title}</p>
          <p className="mt-1 min-h-11 text-body text-text-2">{current.text}</p>
        </div>

        <ol ref={list} data-flat={flat ? "" : undefined} data-step={shown >= 0 && shown < 7 ? "" : undefined} className={`${styles.bands} ${fades(opened)}`}>
          {STEPS.map(({ name, tone, title, text }, index) => (
            <li key={name}>
              <button
                type="button"
                aria-current={index === step ? "step" : undefined}
                data-on={index === shown ? "" : undefined}
                onClick={() => go(index)}
                onPointerMove={(event) => point(event, index)}
                onPointerLeave={leave}
                onFocus={({ currentTarget }) => {
                  if (currentTarget.matches(":focus-visible")) hand.current.on = index;
                }}
                onBlur={leave}
                className={styles.band}
                style={{ "--tone": tone } as CSSProperties}
              >
                <span data-name className={styles.name}>
                  <span className={styles.number}>{index + 1}</span> {name}
                </span>
                <span className="sr-only">
                  : {title}. {text}
                </span>
              </button>
            </li>
          ))}
        </ol>

        <div className={`${styles.land} ${fades(done)}`}>
          <StartRecording className="h-12 px-5 text-[1.0625rem] sm:px-6" />
        </div>
      </div>
    </section>
  );
}
