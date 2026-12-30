"use client";

import { useEffect, useRef } from "react";

const BARS = 5;

/** Moves with real sound. The words beside it carry the meaning, so it's hidden from screen readers. */
export function Level({ analyser }: { analyser?: AnalyserNode }) {
  const bars = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const element = bars.current;
    // The floating controls live in another window, whose frames keep coming
    // while this tab is in the background.
    const view = element?.ownerDocument.defaultView;
    if (!element || !view || !analyser) return;
    const samples = new Float32Array(1024);
    const all = new Float32Array(analyser.fftSize);
    let level = 0;
    let frame = 0;
    const draw = () => {
      analyser.getFloatTimeDomainData(all);
      samples.set(all.subarray(all.length - samples.length));
      const loudness = Math.sqrt(samples.reduce((sum, sample) => sum + sample * sample, 0) / samples.length);
      // -60 dB is an empty meter, -10 dB a full one.
      const now = (20 * Math.log10(loudness + 1e-6) + 60) / 50;
      level = Math.max(now, level - 0.03);
      Array.from(element.children).forEach((bar, index) =>
        bar.toggleAttribute("data-on", level * BARS > index + 0.25),
      );
      frame = view.requestAnimationFrame(draw);
    };
    draw();
    return () => view.cancelAnimationFrame(frame);
  }, [analyser]);

  return (
    <span ref={bars} aria-hidden className="flex shrink-0 gap-[3px]">
      {Array.from({ length: BARS }, (_, index) => (
        <span key={index} className="h-3.5 w-1.5 rounded-[2px] bg-line-strong data-on:bg-text" />
      ))}
    </span>
  );
}
