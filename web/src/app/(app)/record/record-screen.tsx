"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/button";
import { Level } from "@/components/level";
import { LoadingMark } from "@/components/loading-mark";
import { Toggle } from "@/components/toggle";
import { Unfinished } from "@/components/unfinished";
import { clock } from "@/lib/format";
import { canRecord, canRecordTabs, LIMIT_MS, recorder, WARN_MS } from "@/lib/recorder/session";
import { minutesOfSpace } from "@/lib/recorder/store";
import { useDevice } from "@/lib/recorder/use-device";
import { type Live, RecordingState, Sound } from "@/components/recording-controls";
import { DeviceRow } from "./device-row";

const noChange = () => () => {};
const SAVE_FILE = "save-file";
const SHARE = "share-when-done";

export function RecordScreen() {
  const session = useSyncExternalStore(recorder.subscribe, recorder.get, recorder.getServer);
  const supported = useSyncExternalStore(noChange, canRecord, () => undefined);

  if (supported === undefined) return <LoadingMark />;
  if (!supported) return <Unsupported />;
  if ("elapsedMs" in session) return <Recording live={session} />;
  if (session.phase === "done") return null;
  return (
    <Setup choosing={session.phase === "choosing"} problem={"problem" in session ? session.problem : undefined} />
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

function Setup({ choosing, problem }: { choosing: boolean; problem?: string }) {
  const mic = useDevice("microphone");
  const camera = useDevice("camera");
  const tabs = canRecordTabs();
  const [tabAudio, setTabAudio] = useState(true);
  const [saveWhenDone, setSaveWhenDone] = useState(() => localStorage.getItem(SAVE_FILE) === "yes");
  const [shareWhenDone, setShareWhenDone] = useState(() => localStorage.getItem(SHARE) !== "no");
  const [minutes, setMinutes] = useState<number>();
  const { analyser, silent } = useMicCheck(mic.track);

  useEffect(() => {
    minutesOfSpace().then(setMinutes, () => {});
  }, []);

  const full = minutes !== undefined && minutes < 2;
  return (
    <div className="mx-auto w-full max-w-[27.5rem]">
      <Unfinished />
      <h1 className="page-title">New recording</h1>
      {camera.track && <CameraPreview track={camera.track} />}
      <div className="mt-6 divide-y divide-line border-y border-line">
        <DeviceRow
          label="Microphone"
          device={mic}
          live={mic.track && <Level analyser={analyser} />}
          warning={silent ? "We can’t hear anything from this mic. Try speaking, or choose another." : undefined}
        />
        <DeviceRow label="Camera" device={camera} />
        {tabs && (
        <label className="flex min-h-18 cursor-pointer items-center justify-between gap-4 py-4">
          <span>
            <span className="block text-small">Sound from the tab or screen</span>
            <span className="mt-0.5 block text-small font-normal text-text-2">
              Some browsers can’t record a window’s sound.
            </span>
          </span>
          <Toggle checked={tabAudio} onChange={setTabAudio} />
        </label>
        )}
        <label className="flex min-h-18 cursor-pointer items-center justify-between gap-4 py-4">
          <span>
            <span className="block text-small">Share when I stop</span>
            <span className="mt-0.5 block text-small font-normal text-text-2">
              {shareWhenDone
                ? "Makes a link anyone can open, then Deepgram and DeepSeek write up what you say and show. Needs an account. Turn off to edit first."
                : "You edit first, then share it yourself."}
            </span>
          </span>
          <Toggle
            checked={shareWhenDone}
            onChange={(on) => {
              setShareWhenDone(on);
              localStorage.setItem(SHARE, on ? "yes" : "no");
            }}
          />
        </label>
        <label className="flex min-h-18 cursor-pointer items-center justify-between gap-4 py-4">
          <span>
            <span className="block text-small">Save a file when I stop</span>
            <span className="mt-0.5 block text-small font-normal text-text-2">
              {shareWhenDone
                ? "An MP4 goes to your downloads."
                : "An MP4 goes to your downloads. Without it, the recording is only in this browser until you download or share it."}
            </span>
          </span>
          <Toggle
            checked={saveWhenDone}
            onChange={(on) => {
              setSaveWhenDone(on);
              localStorage.setItem(SAVE_FILE, on ? "yes" : "no");
            }}
          />
        </label>
      </div>

      {problem && (
        <p role="alert" className="mt-4 text-danger">
          {problem}
        </p>
      )}
      <Button
        variant="primary"
        className="mt-6 w-full"
        aria-disabled={choosing || full}
        onClick={() => {
          if (choosing || full) return;
          void recorder.start({
            mic: mic.track?.clone(),
            camera: camera.track?.clone(),
            tabAudio: tabs && tabAudio,
            whenDone: { save: saveWhenDone, share: shareWhenDone },
          });
        }}
      >
        {choosing ? "Choosing…" : "Choose what to record"}
      </Button>
      <p className="mt-3 text-center text-small font-normal text-text-2">
        {full ? (
          "This computer is almost out of space. Delete a recording or free some up first."
        ) : (
          <>
            {tabs
              ? "Next, pick a tab, a window or your screen."
              : "Next, pick a window or your screen. This browser can’t record a single tab, or the computer’s sound."}{" "}
            {minutes !== undefined && minutes < 30
              ? `There’s space for about ${Math.floor(minutes)} minutes.`
              : "Up to 30 minutes."}
          </>
        )}
      </p>
    </div>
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

function CameraPreview({ track }: { track: MediaStreamTrack }) {
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (video.current) video.current.srcObject = new MediaStream([track]);
  }, [track]);
  return (
    <video
      ref={video}
      autoPlay
      muted
      playsInline
      aria-label="Your camera"
      className="mt-6 aspect-video w-full -scale-x-100 rounded-panel bg-surface object-cover ring-1 ring-line"
    />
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
          Press B to mark a bug, C for a change, D for a decision.
        </p>
      )}
    </div>
  );
}
