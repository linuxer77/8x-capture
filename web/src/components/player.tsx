"use client";

import { Slider, SliderControl, SliderIndicator, SliderThumb, SliderTrack } from "@ui-sdk/react/slider";
import { Pause, Play } from "lucide-react";
import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import { clock } from "@/lib/format";

type PlayerProps = {
  screen: string;
  camera?: string;
  /** How long after the screen the camera started. */
  cameraDelayMs?: number;
  durationMs: number;
};

export function Player({ screen, camera, cameraDelayMs = 0, durationMs }: PlayerProps) {
  const video = useRef<HTMLVideoElement>(null);
  const face = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [failed, setFailed] = useState(false);
  const duration = durationMs / 1000;

  // The camera is its own video, so it's kept in step with the screen.
  function matchCamera(force = false) {
    const main = video.current;
    const small = face.current;
    if (!main || !small) return;
    const target = Math.max(0, main.currentTime - cameraDelayMs / 1000);
    if (force || Math.abs(small.currentTime - target) > 0.15) small.currentTime = target;
    if (main.paused === small.paused) return;
    if (main.paused) small.pause();
    else small.play().catch(() => {});
  }

  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    const follow = () => {
      if (video.current) setTime(video.current.currentTime);
      frame = requestAnimationFrame(follow);
    };
    follow();
    return () => cancelAnimationFrame(frame);
  }, [playing]);

  function toggle() {
    const main = video.current;
    if (!main) return;
    if (main.paused) main.play().catch(() => setFailed(true));
    else main.pause();
  }

  function seek(to: number) {
    if (!video.current) return;
    const next = Math.min(Math.max(to, 0), duration);
    video.current.currentTime = next;
    setTime(next);
  }

  function onKeyDown(event: KeyboardEvent) {
    const onButton = (event.target as HTMLElement).closest("button");
    if (event.key === " " && !onButton) toggle();
    else return;
    event.preventDefault();
  }

  if (failed) {
    return (
      <p role="alert" className="rounded-video bg-surface p-8 text-danger ring-1 ring-line">
        This video can’t be played here. The recording is still on this computer. Reload the page to
        try again.
      </p>
    );
  }

  return (
    <section aria-label="Video" onKeyDown={onKeyDown}>
      <div className="relative overflow-hidden rounded-video bg-black ring-1 ring-line">
        <video
          ref={video}
          src={screen}
          playsInline
          preload="auto"
          onClick={toggle}
          onPlay={() => {
            setPlaying(true);
            matchCamera();
          }}
          onPause={() => {
            setPlaying(false);
            matchCamera();
          }}
          onSeeked={() => matchCamera(true)}
          onTimeUpdate={() => matchCamera()}
          onEnded={() => setTime(duration)}
          onError={() => setFailed(true)}
          className="mx-auto max-h-[70dvh] w-full"
        />
        {camera && (
          <video
            ref={face}
            src={camera}
            muted
            playsInline
            preload="auto"
            aria-label="Camera"
            className="pointer-events-none absolute bottom-[4%] left-[2.5%] aspect-square w-[16%] rounded-full object-cover shadow-[0_8px_32px_rgb(0_0_0/0.4)]"
          />
        )}
      </div>
      <div className="mt-2 flex items-center gap-3">
        <button
          type="button"
          onClick={toggle}
          aria-label={playing ? "Pause" : "Play"}
          className="press grid size-11 shrink-0 place-items-center rounded-control hover:bg-raised"
        >
          {playing ? (
            <Pause aria-hidden size={20} strokeWidth={1.5} />
          ) : (
            <Play aria-hidden size={20} strokeWidth={1.5} />
          )}
        </button>
        <span className="font-mono text-small whitespace-nowrap tabular-nums">
          {clock(time * 1000)} <span className="text-text-2">/ {clock(durationMs)}</span>
        </span>
        <Slider
          value={Math.min(time, duration)}
          onValueChange={(value) => seek(value as number)}
          min={0}
          max={duration}
          step={0.1}
          largeStep={5}
          format={(value: number) => `${clock(value * 1000)} of ${clock(durationMs)}`}
          className="min-w-0 flex-1"
        >
          <SliderControl className="group flex h-11 cursor-pointer items-center">
            <SliderTrack className="relative h-1 w-full rounded-full bg-line-strong transition-[height] duration-(--dur-fast) group-hover:h-2">
              <SliderIndicator className="h-full rounded-full bg-(image:--spectrum)" />
              <SliderThumb
                aria-label="Position"
                className="h-5 w-0.5 rounded-full bg-text has-focus-visible:outline-2 has-focus-visible:outline-offset-4 has-focus-visible:outline-text"
              />
            </SliderTrack>
          </SliderControl>
        </Slider>
      </div>
    </section>
  );
}
