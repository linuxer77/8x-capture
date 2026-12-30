"use client";

import { Slider, SliderControl, SliderIndicator, SliderThumb, SliderTrack } from "@ui-sdk/react/slider";
import { Captions, Maximize, MessageSquare, Minimize, Pause, Play, ScanText, Volume2, VolumeX } from "lucide-react";
import { type ReactNode, type Ref, useEffect, useEffectEvent, useImperativeHandle, useMemo, useRef, useState } from "react";
import { BookmarkMark, bookmarkLabels } from "@/components/bookmark-mark";
import { Choice } from "@/components/choice";
import { CopyFromPicture, FoundText, type Looked } from "@/components/screen-text";
import type { Bookmark, Comment, ScreenLine } from "@/lib/api";
import { clock } from "@/lib/format";
import { pageKey } from "@/lib/keys";
import { lookAt, prepareToLook } from "@/lib/screen/look";

export type PlayerHandle = {
  /** Goes to a moment, in seconds. */
  seek: (to: number) => void;
  /** Goes there and stops, to look at it. */
  show: (at: number) => void;
};

type PlayerProps = {
  ref?: Ref<PlayerHandle>;
  bookmarks?: Bookmark[];
  comments?: Comment[];
  /** What's said, as WebVTT. */
  captions?: string;
  /** The text on screen, as far as it was read before. */
  screen?: ScreenLine[];
  /** Text on screen with this in it is outlined while the video is paused. */
  marked?: string;
  /** Hears the position, in seconds. */
  onTime?: (time: number) => void;
  src: string;
  /** Gets a new address when the old one has expired. */
  refresh?: () => Promise<string | undefined>;
  /** Without this, the browser's own "Save video as" is hidden. */
  savable?: boolean;
  poster?: string;
  durationMs: number;
  /** Width divided by height, so that the page doesn't jump when the video loads. */
  ratio?: number;
  startAt?: number;
  /** Shown if the video can't be played. */
  failure: string;
};

const SPEEDS = ["0.75", "1", "1.25", "1.5", "2"].map((value) => ({ value, label: `${value}×` }));

const isSavingData = () => (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;

export function Player({
  ref,
  bookmarks = [],
  comments = [],
  captions,
  screen,
  marked,
  onTime,
  src: firstSrc,
  refresh,
  savable = true,
  poster,
  durationMs,
  ratio,
  startAt = 0,
  failure,
}: PlayerProps) {
  const frame = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const duration = durationMs / 1000;
  const start = startAt < duration ? startAt : 0;
  const [src, setSrc] = useState(firstSrc);
  /** Where to carry on once a new address has loaded. */
  const resume = useRef({ at: start, play: false });
  const refreshedAt = useRef(-Infinity);
  const [playing, setPlaying] = useState(false);
  const [started, setStarted] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [time, setTime] = useState(start);
  const [speed, setSpeed] = useState("1");
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [captioned, setCaptioned] = useState(false);
  const words = useRef<HTMLTrackElement>(null);
  const [full, setFull] = useState(false);
  const [failed, setFailed] = useState(false);
  /** While text is copied from the picture. */
  const [looked, setLooked] = useState<Looked>();
  const look = useRef(0);
  const silent = muted || volume === 0;

  useEffect(() => {
    if (!playing) return;
    let next = 0;
    const follow = () => {
      if (video.current) setTime(video.current.currentTime);
      next = requestAnimationFrame(follow);
    };
    follow();
    return () => cancelAnimationFrame(next);
  }, [playing]);

  useEffect(() => onTime?.(time), [onTime, time]);

  useEffect(() => {
    if (words.current) words.current.track.mode = captioned ? "showing" : "disabled";
  }, [captioned, captions]);

  useEffect(() => {
    const change = () => setFull(document.fullscreenElement === frame.current);
    document.addEventListener("fullscreenchange", change);
    return () => document.removeEventListener("fullscreenchange", change);
  }, []);

  function toggle() {
    const main = video.current;
    if (!main) return;
    if (!main.paused) return main.pause();
    // Anything really wrong with the file arrives through `onError`.
    main.play().catch(() => {});
  }

  function seek(to: number) {
    const main = video.current;
    if (!main) return;
    const next = Math.min(Math.max(to, 0), duration);
    resume.current.at = next;
    main.currentTime = next;
    setTime(next);
  }

  function show(at: number) {
    video.current?.pause();
    resume.current.play = false;
    seek(at);
  }

  useImperativeHandle(ref, () => ({ seek, show }));

  const paused = !playing && (started || time > 0);
  const ms = Math.round(time * 1000);

  /** The picture changes, so the text found in it is no longer there. */
  function stopLooking() {
    look.current++;
    setLooked(undefined);
  }

  async function startLooking(quiet = false) {
    const main = video.current;
    if (!main) return;
    if (!quiet && looked?.quiet && looked.lines) return setLooked({ lines: looked.lines });
    if (looked && !looked.quiet && !looked.failed) return stopLooking();
    main.pause();
    // A step this small shows the video itself, instead of its preview image.
    if (!main.currentTime) main.currentTime = 0.001;
    const mine = ++look.current;
    setLooked({ quiet });
    const found = await lookAt(main).then(
      (lines): Looked => ({ lines, quiet }),
      (): Looked => ({ failed: true, quiet }),
    );
    if (mine === look.current) setLooked(found);
  }

  // Pausing is enough to copy what's in the picture. It waits a moment, for someone who is still searching.
  const glance = useEffectEvent(() => {
    if (ratio && !looked && !isSavingData()) void startLooking(true);
  });
  useEffect(() => {
    if (!paused) return;
    const timer = setTimeout(glance, 300);
    return () => clearTimeout(timer);
  }, [paused, ms]);

  const wanted = marked?.trim().toLowerCase();
  const found = useMemo(
    () =>
      paused && screen && wanted
        ? screen.filter(
            ({ text, start_ms, end_ms }) =>
              text.toLowerCase().includes(wanted) && start_ms <= ms && (ms < end_ms || end_ms >= durationMs - 100),
          )
        : [],
    [paused, screen, wanted, ms, durationMs],
  );

  function changeVolume(next: number) {
    setVolume(next);
    setMuted(false);
    if (video.current) Object.assign(video.current, { volume: next, muted: false });
  }

  function toggleSound() {
    if (volume === 0) return changeVolume(1);
    setMuted(!muted);
    if (video.current) video.current.muted = !muted;
  }

  function toggleFull() {
    if (document.fullscreenElement) return void document.exitFullscreen();
    if (frame.current?.requestFullscreen) return void frame.current.requestFullscreen().catch(() => {});
    // iPhones only allow this on the video itself.
    const phone = video.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null;
    phone?.webkitEnterFullscreen?.();
  }

  async function recover() {
    // A second failure right after a new address isn't about the address.
    if (!refresh || performance.now() - refreshedAt.current < 5000) return setFailed(true);
    refreshedAt.current = performance.now();
    resume.current = { at: time, play: playing };
    const next = await refresh().catch(() => undefined);
    if (next) setSrc(next);
    else setFailed(true);
  }

  function begin() {
    const main = video.current;
    if (!main) return;
    const { at, play } = resume.current;
    Object.assign(main, { playbackRate: Number(speed), volume, muted });
    if (at) main.currentTime = at;
    if (play) main.play().catch(() => {});
  }

  // The page arrives with the video in it, which can load, or fail, before
  // there's anything here to hear about it.
  const catchUp = useEffectEvent(() => {
    if (video.current?.error) void recover();
    else if (video.current?.readyState) begin();
  });
  useEffect(() => catchUp(), []);

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    const key = pageKey(event);
    const now = video.current?.currentTime ?? 0;
    if (key === " " || key === "k") toggle();
    else if (key === "arrowleft") seek(now - 5);
    else if (key === "arrowright") seek(now + 5);
    else if (key === "arrowup") changeVolume(Math.min(1, volume + 0.1));
    else if (key === "arrowdown") changeVolume(Math.max(0, volume - 0.1));
    else if (key === "f") toggleFull();
    else if (key === "m") toggleSound();
    else if (key === "t" && ratio) void startLooking();
    else if (key === "escape" && looked) stopLooking();
    else if (key === "c" && captions) setCaptioned(!captioned);
    else return;
    event.preventDefault();
  });

  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKey(event);
    document.addEventListener("keydown", listener);
    return () => document.removeEventListener("keydown", listener);
  }, []);

  if (failed) {
    return (
      <p role="alert" className="rounded-video bg-surface p-8 text-danger ring-1 ring-line">
        {failure}
      </p>
    );
  }

  return (
    <section
      ref={frame}
      aria-label="Video"
      className={full ? "flex h-full flex-col justify-center bg-black" : undefined}
    >
      <div
        className={`relative overflow-hidden bg-black ${full ? "min-h-0 flex-1" : "rounded-video ring-1 ring-line"}`}
      >
        <video
          ref={video}
          src={src}
          // So that the page may look at the picture, to copy text from it.
          crossOrigin="anonymous"
          poster={poster}
          playsInline
          preload="auto"
          onClick={toggle}
          onContextMenu={(event) => !savable && event.preventDefault()}
          onLoadedMetadata={begin}
          onSeeking={(event) => event.currentTarget.currentTime > 0.01 && stopLooking()}
          onPlay={() => {
            stopLooking();
            // By the time it's paused, the reader is ready.
            if (ratio && !isSavingData()) prepareToLook();
            setStarted(true);
            setPlaying(true);
          }}
          onPause={() => {
            setPlaying(false);
          }}
          onWaiting={() => setWaiting(true)}
          onPlaying={() => setWaiting(false)}
          onSeeked={() => {
            setWaiting(false);
          }}
          onEnded={() => setTime(duration)}
          onError={() => void recover()}
          style={ratio && !full ? { aspectRatio: ratio } : undefined}
          className={full ? "size-full object-contain" : `mx-auto w-full ${ratio ? "" : "max-h-[70dvh]"}`}
        >
          {captions && (
            <track
              key={captions}
              ref={words}
              kind="captions"
              label="Captions"
              src={`data:text/vtt;charset=utf-8,${encodeURIComponent(captions)}`}
            />
          )}
        </video>
        {ratio && (!looked || looked.quiet) && found.length > 0 && <FoundText lines={found} ratio={ratio} />}
        {ratio && looked && <CopyFromPicture looked={looked} ratio={ratio} full={full} onClose={stopLooking} />}
        {!started && !looked && !found.length && (
          <span
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-1/2 grid size-16 -translate-1/2 place-items-center rounded-full bg-black/60 ring-1 ring-white/20 backdrop-blur-md"
          >
            <Play size={24} strokeWidth={1.5} className="translate-x-0.5 fill-text" />
          </span>
        )}
        {waiting && (
          <span
            role="status"
            className="appear-late pointer-events-none absolute top-1/2 left-1/2 -translate-1/2 rounded-control bg-black/70 px-3 py-2 text-small"
          >
            Loading…
          </span>
        )}
      </div>
      <div className={`flex flex-wrap items-center gap-1 sm:flex-nowrap sm:gap-2 ${full ? "px-4 py-2" : "mt-2"}`}>
        <IconButton label={playing ? "Pause" : "Play"} onClick={toggle}>
          {playing ? <Pause aria-hidden size={20} strokeWidth={1.5} /> : <Play aria-hidden size={20} strokeWidth={1.5} />}
        </IconButton>
        <span className="mr-auto font-mono sm:mr-2 text-small whitespace-nowrap tabular-nums">
          {clock(time * 1000)} <span className="text-text-2">/ {clock(durationMs)}</span>
        </span>
        {/* On phones it gets a row of its own, so it's long enough to aim at. */}
        <div className="relative order-first min-w-0 basis-full sm:order-none sm:flex-1 sm:basis-0">
          <Markers
            plural="bookmarks"
            marks={bookmarks.map(({ at_ms, label, note }) => ({
              at_ms,
              name: `${bookmarkLabels[label]} at ${clock(at_ms)}${note ? `: ${note}` : ""}`,
              icon: <BookmarkMark label={label} size={10} />,
            }))}
            durationMs={durationMs}
            onSeek={seek}
          />
          <Markers
            below
            plural="comments"
            marks={comments.map(({ at_ms, kind, body, author }) => ({
              at_ms,
              name: `${author ?? "A guest"} at ${clock(at_ms)}: ${body.slice(0, 100)}`,
              icon: kind === "reaction" ? body : <MessageSquare aria-hidden size={12} strokeWidth={1.5} />,
            }))}
            durationMs={durationMs}
            onSeek={seek}
          />
          <Slider
          value={Math.min(time, duration)}
          onValueChange={(value) => seek(value as number)}
          min={0}
          max={duration}
          step={0.1}
          largeStep={5}
          format={(value: number) => `${clock(value * 1000)} of ${clock(durationMs)}`}
        >
          <SliderControl className="group flex h-11 cursor-pointer items-center">
            <SliderTrack className="relative h-1 w-full rounded-full bg-line-strong transition-[height] duration-(--dur-fast) group-hover:h-2">
              <SliderIndicator className="h-full rounded-full bg-text" />
              <SliderThumb
                aria-label="Position"
                className="h-5 w-0.5 rounded-full bg-text has-focus-visible:outline-2 has-focus-visible:outline-offset-4 has-focus-visible:outline-text"
              />
            </SliderTrack>
          </SliderControl>
          </Slider>
        </div>
        <IconButton label={silent ? "Turn sound on" : "Turn sound off"} onClick={toggleSound}>
          {silent ? <VolumeX aria-hidden size={20} strokeWidth={1.5} /> : <Volume2 aria-hidden size={20} strokeWidth={1.5} />}
        </IconButton>
        {/* Phones have buttons for this, and iPhones ignore it. */}
        <Slider
          value={silent ? 0 : volume}
          onValueChange={(value) => changeVolume(value as number)}
          min={0}
          max={1}
          step={0.05}
          format={(value: number) => `${Math.round(value * 100)}%`}
          className="hidden w-16 pointer-fine:sm:block"
        >
          <SliderControl className="flex h-11 cursor-pointer items-center">
            <SliderTrack className="relative h-1 w-full rounded-full bg-line-strong">
              <SliderIndicator className="h-full rounded-full bg-text-2" />
              <SliderThumb
                aria-label="Volume"
                className="size-3 rounded-full bg-text has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-text"
              />
            </SliderTrack>
          </SliderControl>
        </Slider>
        {ratio && (
          <button
            type="button"
            aria-pressed={Boolean(looked && !looked.quiet)}
            onPointerEnter={prepareToLook}
            onClick={() => void startLooking()}
            title="Copy text from the picture"
            className={`press flex h-11 shrink-0 items-center gap-2 rounded-control px-3 text-small font-medium whitespace-nowrap hover:bg-raised ${looked && !looked.quiet ? "bg-raised" : ""}`}
          >
            <ScanText aria-hidden size={20} strokeWidth={1.5} />
            <span className="max-sm:sr-only">Copy text</span>
          </button>
        )}
        {captions && (
          <IconButton
            label={captioned ? "Turn captions off" : "Turn captions on"}
            pressed={captioned}
            onClick={() => setCaptioned(!captioned)}
          >
            <Captions aria-hidden size={20} strokeWidth={1.5} />
          </IconButton>
        )}
        {/* Menus open outside the frame, where full screen would hide them. */}
        {!full && (
          <Choice
            quiet
            label="Speed"
            value={speed}
            items={SPEEDS}
            onChange={(next) => {
              setSpeed(next);
              if (video.current) video.current.playbackRate = Number(next);
              }}
          />
        )}
        <IconButton label={full ? "Leave full screen" : "Full screen"} onClick={toggleFull}>
          {full ? <Minimize aria-hidden size={20} strokeWidth={1.5} /> : <Maximize aria-hidden size={20} strokeWidth={1.5} />}
        </IconButton>
      </div>
    </section>
  );
}

type IconButtonProps = { label: string; pressed?: boolean; onClick: () => void; children: ReactNode };

function IconButton({ label, pressed, onClick, children }: IconButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`press grid size-11 shrink-0 place-items-center rounded-control hover:bg-raised ${pressed ? "bg-raised" : ""}`}
    >
      {children}
    </button>
  );
}

type Mark = { at_ms: number; name: string; icon: ReactNode };
type MarkersProps = {
  marks: Mark[];
  /** What several of them are called. */
  plural: string;
  below?: boolean;
  durationMs: number;
  onSeek: (to: number) => void;
};

/** Closer together than this share of the timeline, they'd overlap, so they become a number. */
const NEAR = 0.03;

function Markers({ marks, plural, below, durationMs, onSeek }: MarkersProps) {
  const groups: Mark[][] = [];
  for (const mark of marks) {
    const last = groups.at(-1);
    if (last && (mark.at_ms - last[0].at_ms) / durationMs < NEAR) last.push(mark);
    else groups.push([mark]);
  }
  return groups.map((group) => {
    const [{ at_ms, name: only, icon }] = group;
    const name = group.length > 1 ? `${group.length} ${plural} from ${clock(at_ms)}` : only;
    return (
      <button
        key={at_ms}
        type="button"
        title={name}
        aria-label={name}
        onClick={() => onSeek(at_ms / 1000)}
        style={{ left: `${(at_ms / durationMs) * 100}%` }}
        className={`absolute z-1 grid h-5 min-w-5 -translate-x-1/2 place-items-center rounded-small px-1 font-mono text-[0.6875rem] hover:bg-raised ${below ? "-bottom-1" : "-top-1"}`}
      >
        {group.length > 1 && below ? (
          <span className="flex items-center gap-1">
            {icon}
            {group.length}
          </span>
        ) : group.length > 1 ? (
          group.length
        ) : (
          icon
        )}
      </button>
    );
  });
}
