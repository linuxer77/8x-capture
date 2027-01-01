"use client";

import { PauseIcon, PlayIcon } from "@phosphor-icons/react/ssr";
import { useEffect, useRef, useState } from "react";
import { useRecover } from "./recover";

type DemoProps = { src: string; label: string };

/** A film of one tool. It plays while it's on the screen, unless someone paused it or asked for less motion. */
export function Demo({ src, label }: DemoProps) {
  const video = useRef<HTMLVideoElement>(null);
  const stopped = useRef(false);
  const recover = useRecover(video, () => !stopped.current);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const now = video.current!;
    stopped.current = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const watcher = new IntersectionObserver(
      ([{ isIntersecting }]) => {
        if (!isIntersecting) now.pause();
        else if (!stopped.current) now.play().catch(() => {});
      },
      { threshold: 0.35 },
    );
    watcher.observe(now);
    return () => watcher.disconnect();
  }, []);

  function toggle() {
    const now = video.current!;
    stopped.current = !now.paused;
    if (now.paused) now.play().catch(() => {});
    else now.pause();
  }

  return (
    <div className="group relative overflow-hidden rounded-[clamp(0.75rem,1.6vw,1.25rem)] bg-surface ring-1 ring-line-strong">
      <video
        ref={video}
        src={`/demo/${src}.mp4`}
        poster={`/demo/${src}.webp`}
        aria-label={label}
        width={1600}
        height={900}
        muted
        loop
        playsInline
        preload="none"
        className="h-auto w-full"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onError={recover}
      />
      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? "Pause" : "Play"}
        className={`press absolute right-3 bottom-3 grid size-11 place-items-center rounded-control bg-black/70 text-white ring-1 ring-white/20 transition-opacity focus-visible:opacity-100 pointer-fine:group-hover:opacity-100 ${playing ? "pointer-fine:opacity-0" : ""}`}
      >
        {playing ? <PauseIcon aria-hidden size={16} weight="fill" /> : <PlayIcon aria-hidden size={16} weight="fill" />}
      </button>
    </div>
  );
}
