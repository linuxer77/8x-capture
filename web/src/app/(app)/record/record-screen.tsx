"use client";

import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@ui-sdk/react/popover";
import { MonitorArrowUpIcon, SlidersHorizontalIcon } from "@phosphor-icons/react/ssr";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/button";
import { Level } from "@/components/level";
import { LoadingMark } from "@/components/loading-mark";
import { menu } from "@/components/menu";
import { Toggle } from "@/components/toggle";
import { Unfinished } from "@/components/unfinished";
import { clock } from "@/lib/format";
import { canRecord, canRecordTabs, LIMIT_MS, recorder, WARN_MS } from "@/lib/recorder/session";
import { canKeepFiles, minutesOfSpace } from "@/lib/recorder/store";
import { useDevice } from "@/lib/recorder/use-device";
import { type Live, RecordingState, Sound } from "@/components/recording-controls";
import { DeviceControl, DeviceMessage } from "./device-control";
import { emptyDraft, forIssue, NewIssue, type Target, UseVideo } from "./report";

const noChange = () => () => {};
const SAVE_FILE = "save-file";
const SHARE = "share-when-done";

export function RecordScreen({ target }: { target?: Target }) {
  const session = useSyncExternalStore(recorder.subscribe, recorder.get, recorder.getServer);
  const supported = useSyncExternalStore(noChange, canRecord, () => undefined);

  if (supported === undefined) return <LoadingMark />;
  if (!supported) return target && !target.fixes ? <Write target={target} /> : <Unsupported />;
  if ("elapsedMs" in session) return <Recording live={session} />;
  if (session.phase === "done") return null;
  return (
    <Setup target={target} choosing={session.phase === "choosing"} problem={"problem" in session ? session.problem : undefined} />
  );
}

function Unsupported() {
  return (
    <div className="m-auto max-w-[27.5rem] text-center">
      <h1 className="text-title-2">Recording needs Chrome, Edge or Firefox on a computer</h1>
      <p className="mt-3 text-text-2">
        This browser can’t record the screen in a way we can keep safe. Open this page in Chrome,
        Edge or Firefox on a laptop or desktop.
      </p>
    </div>
  );
}

/** An issue in words only, where the screen can't be recorded. */
function Write({ target }: { target: Target }) {
  const [draft, setDraft] = useState(() => emptyDraft(target));
  return <NewIssue target={target} draft={draft} onChange={setDraft} />;
}

type SetupProps = { target?: Target; choosing: boolean; problem?: string };

function Setup({ target, choosing, problem }: SetupProps) {
  const [draft, setDraft] = useState(() => emptyDraft(target));
  const mic = useDevice("microphone");
  const camera = useDevice("camera");
  const tabs = canRecordTabs();
  const [tabAudio, setTabAudio] = useState(true);
  const [saveWhenDone, setSaveWhenDone] = useState(() => localStorage.getItem(SAVE_FILE) === "yes");
  const [shareWhenDone, setShareWhenDone] = useState(() => localStorage.getItem(SHARE) !== "no");
  const [minutes, setMinutes] = useState<number>();
  const [kept, setKept] = useState(true);
  const { analyser, silent } = useMicCheck(mic.track);

  useEffect(() => {
    minutesOfSpace().then(setMinutes, () => {});
    void canKeepFiles().then(setKept);
  }, []);

  const full = minutes !== undefined && minutes < 2;
  const begin = () => {
    if (choosing || full || !kept) return;
    void recorder.start({
      mic: mic.track?.clone(),
      camera: camera.track?.clone(),
      tabAudio: tabs && tabAudio,
      whenDone: {
        save: saveWhenDone && !target,
        share: shareWhenDone,
        issue: target && forIssue(target, draft),
        title: target?.fixes ? `Fix: ${target.fixes.title}`.slice(0, 200) : draft.title.trim() || undefined,
      },
    });
  };
  const start = (
    <Button variant="primary" aria-disabled={choosing || full || !kept} onClick={begin}>
      {choosing ? "Choosing…" : "Choose what to record"}
    </Button>
  );
  const notes = (
    <>
      {problem && (
        <p role="alert" className="text-danger">
          {problem}
        </p>
      )}
      {!kept && (
        <p role="alert" className="text-warning">
          Private windows can’t keep recordings in this browser. Open this page in a normal window.
        </p>
      )}
      {kept && (full || !tabs || (minutes !== undefined && minutes < 30)) && (
        <p className="text-small font-normal text-text-2">
          {full
            ? "This computer is almost out of space. Delete a recording or free some up first."
            : [
                !tabs && "This browser can’t record a single tab, or the computer’s sound.",
                minutes !== undefined && minutes < 30 && `There’s space for about ${Math.floor(minutes)} minutes.`,
              ]
                .filter(Boolean)
                .join(" ")}
        </p>
      )}
    </>
  );
  const controls = (
    <div className="flex min-w-0 flex-wrap items-center gap-2 sm:flex-nowrap">
      <DeviceControl name="microphone" device={mic} live={mic.track && <Level analyser={analyser} />} />
      <DeviceControl name="camera" device={camera} />
      <Popover>
        <PopoverTrigger render={<Button className="shrink-0" />}>
          <SlidersHorizontalIcon aria-hidden size={16} />
          Options
        </PopoverTrigger>
        <PopoverContent align="start" className={`${menu} w-[min(21rem,calc(100vw-2rem))] px-4! py-1!`}>
          <PopoverTitle className="sr-only">Options</PopoverTitle>
          {tabs && <Setting name="Sound from the tab" checked={tabAudio} onChange={setTabAudio} />}
          <Setting
            name={target ? "Send when I stop" : "Share when I stop"}
            checked={shareWhenDone}
            onChange={(on) => {
              setShareWhenDone(on);
              localStorage.setItem(SHARE, on ? "yes" : "no");
            }}
          />
          {!target && (
            <Setting
              name="Save a file when I stop"
              checked={saveWhenDone}
              onChange={(on) => {
                setSaveWhenDone(on);
                localStorage.setItem(SAVE_FILE, on ? "yes" : "no");
              }}
            />
          )}
        </PopoverContent>
      </Popover>
    </div>
  );
  const messages = (
    <>
      <DeviceMessage
        name="microphone"
        device={mic}
        warning={silent ? "We can’t hear anything from this mic. Try speaking, or choose another." : undefined}
      />
      <DeviceMessage name="camera" device={camera} />
      {notes}
    </>
  );
  const after = shareWhenDone
    ? target
      ? "When you stop, it goes to the project."
      : "When you stop, you get a link."
    : "When you stop, you can edit it first.";

  if (target && !target.fixes) {
    return (
      <>
        <Unfinished />
        <NewIssue
          target={target}
          draft={draft}
          onChange={setDraft}
          recording={
            <>
              {camera.track && <Preview track={camera.track} className="aspect-video" />}
              {controls}
              {messages}
            </>
          }
          start={start}
        />
      </>
    );
  }
  return (
    <div className="mx-auto grid w-full max-w-3xl gap-4">
      <Unfinished />
      <div className="mb-1">
        <h1 className="page-title">{target?.fixes ? "Show that it’s fixed" : "New recording"}</h1>
        {target?.fixes && <p className="mt-1.5 text-text-2 wrap-anywhere">{target.fixes.title}</p>}
      </div>
      {/* As tall as leaves the button on the screen. A project has its own header above this. */}
      <Preview track={camera.track} className={target ? "h-[clamp(12rem,100svh-28rem,27rem)]" : "h-[clamp(12rem,100svh-19rem,27rem)]"} />
      <div className="flex flex-wrap items-start justify-between gap-3 sm:flex-nowrap [&>button]:shrink-0">
        {controls}
        {start}
      </div>
      {messages}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="text-small font-normal text-text-2">{after} Up to 30 minutes.</p>
        {target && <UseVideo target={target} draft={draft} />}
      </div>
    </div>
  );
}

type SettingProps = { name: string; checked: boolean; onChange: (on: boolean) => void };

function Setting({ name, checked, onChange }: SettingProps) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center justify-between gap-4">
      {name}
      <Toggle checked={checked} onChange={onChange} />
    </label>
  );
}

function useMicCheck(track?: MediaStreamTrack) {
  const [check, setCheck] = useState<{ track: MediaStreamTrack; analyser: AnalyserNode; silent: boolean }>();

  useEffect(() => {
    if (!track) return;
    const context = new AudioContext();
    const analyser = new AnalyserNode(context, { fftSize: 16384 });
    context.createMediaStreamSource(new MediaStream([track])).connect(analyser);
    const samples = new Float32Array(analyser.fftSize);
    let heardAt = performance.now();
    const listen = () => {
      if (context.state !== "running") {
        void context.resume();
        heardAt = performance.now();
      }
      analyser.getFloatTimeDomainData(samples);
      if (samples.some((sample) => Math.abs(sample) > 0.01)) heardAt = performance.now();
      setCheck({ track, analyser, silent: performance.now() - heardAt > 3000 });
    };
    const timer = setInterval(listen, 250);
    return () => {
      clearInterval(timer);
      void context.close();
    };
  }, [track]);

  return check && check.track === track ? check : { analyser: undefined, silent: false };
}

/** How the camera looks, or that it's off. */
function Preview({ track, className }: { track?: MediaStreamTrack; className: string }) {
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (video.current && track) video.current.srcObject = new MediaStream([track]);
  }, [track]);
  return (
    <div className={`card grid place-items-center overflow-hidden ${className}`}>
      {track ? (
        <video
          ref={video}
          autoPlay
          muted
          playsInline
          aria-label="Your camera"
          className="size-full -scale-x-100 bg-black object-cover"
        />
      ) : (
        <div className="grid justify-items-center gap-3 text-center">
          <MonitorArrowUpIcon aria-hidden size={28} className="text-text-2" />
          <p className="font-medium">Only your screen</p>
          <p className="-mt-2 text-text-2">Turn on the camera to be in it too.</p>
        </div>
      )}
    </div>
  );
}

const surfaceNames = { tab: "a tab", window: "a window", screen: "your whole screen", unknown: "what you chose" };

function Recording({ live }: { live: Live }) {
  const saving = live.phase === "saving";
  const time = clock(live.elapsedMs);

  return (
    <div className="m-auto flex w-full max-w-[27.5rem] flex-col items-center text-center">
      <h1 className="sr-only">Recording {surfaceNames[live.surface]}</h1>
      <RecordingState live={live} />
      <p className="mt-4 font-mono text-[4rem] leading-none font-medium tracking-[-0.04em] tabular-nums" role="timer">
        {time}
      </p>
      <div className="mt-6 flex h-5 items-center">
        <Sound live={live} />
      </div>
      <p className="mt-8 max-w-[42ch] text-text-2" role="status">
        {saving
          ? "Keep this tab open for a moment."
          : live.elapsedMs >= WARN_MS
            ? `This recording stops by itself at ${clock(LIMIT_MS)}. Everything is kept.`
            : live.surface === "screen"
              ? "You’re sharing your whole screen, so the controls appear in the recording too."
              : `You’re recording ${surfaceNames[live.surface]}. It’s saved on this computer every second.`}
      </p>
      {!saving && (
        <p className="mt-3 max-w-[42ch] text-text-2">
          Press B to mark a bug, C for a change, and D for a decision.
        </p>
      )}
    </div>
  );
}
