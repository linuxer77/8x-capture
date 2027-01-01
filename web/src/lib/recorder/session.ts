import type { Bookmark, BookmarkLabel } from "@/lib/edits";
import { type Board, makeBoard } from "./board";
import { type Before, lookBack } from "./picture";
import {
  type ForIssue,
  holdRecording,
  minutesOfSpace,
  type LocalRecording,
  savePiece,
  saveRecording,
  type Track,
} from "./store";

export const LIMIT_MS = 30 * 60_000;
export const WARN_MS = 25 * 60_000;
const SILENCE_MS = 5_000;
const MARKED_MS = 1_500;

type Surface = "tab" | "window" | "screen" | "unknown";
export type MicState = "none" | "ok" | "silent" | "lost";

export type Session =
  | { phase: "idle"; problem?: string }
  | { phase: "choosing" }
  | {
      phase: "recording" | "paused" | "saving";
      elapsedMs: number;
      surface: Surface;
      mic: MicState;
      analyser?: AnalyserNode;
      /** What's being recorded, to freeze and draw on. */
      picture: MediaStreamTrack;
      /** The newest bookmark, for a moment after it's made. */
      marked?: Bookmark;
    }
  | { phase: "done"; id: string };

const idle: Session = { phase: "idle" };
let session: Session = idle;
let controls: Window | undefined;
let active:
  | {
      pause(): void;
      resume(): void;
      mark(label: BookmarkLabel): string | undefined;
      note(id: string, note: string): void;
      board: Board;
      /** The recorded screen, playing where nobody sees it. */
      watching: HTMLVideoElement;
      before(): Before | undefined;
      stop(by: LocalRecording["endedBy"]): void;
    }
  | undefined;

const listeners = new Set<() => void>();

function update(next: Session) {
  session = next;
  listeners.forEach((listener) => listener());
}

export const recorder = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  },
  get: () => session,
  getServer: () => idle,
  getControls: () => controls,
  start,
  openControls,
  pause: () => active?.pause(),
  resume: () => active?.resume(),
  /** Marks this moment, and returns its id. */
  mark: (label: BookmarkLabel) => active?.mark(label),
  note: (id: string, note: string) => active?.note(id, note),
  board: () => active?.board,
  watching: () => active?.watching,
  /** How the recorded screen looked before they came back to our page. */
  before: () => active?.before(),
  stop: () => active?.stop("person"),
  reset: () => update(idle),
};

export function canRecord() {
  return (
    typeof navigator.mediaDevices?.getDisplayMedia === "function" &&
    typeof MediaRecorder !== "undefined" &&
    codec() !== undefined &&
    typeof navigator.storage?.getDirectory === "function"
  );
}

/** H.264 can be shared without re-encoding, so it's first. Firefox only records VP8. */
function codec() {
  return (["h264", "vp8"] as const).find((name) =>
    MediaRecorder.isTypeSupported(`video/webm;codecs=${name},opus`),
  );
}

/** Firefox can share a window or a screen, but not a single tab, and never with sound. */
export function canRecordTabs() {
  const known = navigator.mediaDevices.getSupportedConstraints() as { suppressLocalAudioPlayback?: boolean };
  return !!known.suppressLocalAudioPlayback;
}

type PictureInPicture = {
  requestWindow(options: {
    width: number;
    height: number;
    preferInitialWindowPlacement: boolean;
    disallowReturnToOpener: boolean;
  }): Promise<Window>;
};

/** The small window's size, without and with the picture to draw on. Chrome allows nothing lower than 52. */
export const CONTROLS = { small: [416, 52], drawing: [960, 592] } as const;

async function openControls() {
  const api = (window as { documentPictureInPicture?: PictureInPicture }).documentPictureInPicture;
  if (!api || controls) return;
  try {
    const opened = await api.requestWindow({
      width: CONTROLS.small[0],
      height: CONTROLS.small[1],
      preferInitialWindowPlacement: true,
      disallowReturnToOpener: true,
    });
    opened.addEventListener("pagehide", () => {
      if (controls !== opened) return;
      controls = undefined;
      update({ ...session });
    });
    dress(opened.document);
    controls = opened;
    update({ ...session });
  } catch {
    // The page has the same controls.
  }
}

/** A new window starts blank, so it gets this page's fonts and styles. */
function dress(page: Document) {
  page.documentElement.lang = document.documentElement.lang;
  page.documentElement.className = document.documentElement.className;
  page.title = "8x Capture controls";
  for (const style of document.querySelectorAll('link[rel="stylesheet"], style')) {
    page.head.append(style.cloneNode(true));
  }
}

function closeControls() {
  const open = controls;
  controls = undefined;
  open?.close();
}

type Inputs = { mic?: MediaStreamTrack; camera?: MediaStreamTrack; tabAudio: boolean; whenDone: WhenDone };
type WhenDone = { save: boolean; share: boolean; issue?: ForIssue; title?: string };

/** Takes over the tracks it's given and stops them when it ends. */
async function start({ mic, camera, tabAudio, whenDone }: Inputs) {
  if (session.phase !== "idle") return;
  update({ phase: "choosing" });
  const release = () => {
    mic?.stop();
    camera?.stop();
    closeControls();
  };

  let screen: MediaStream;
  try {
    // Both need the same click, and the window goes first: once the picker has
    // been open for a few seconds, a new window is no longer allowed. In Firefox
    // the window is large and empty, so there it only opens when asked for.
    if (canRecordTabs()) await openControls();
    screen = await navigator.mediaDevices.getDisplayMedia({
      video: { frameRate: { ideal: 30, max: 30 }, width: { max: 1920 }, height: { max: 1080 } },
      // Left on, the browser treats this like a phone call: mono, with noise removal.
      audio: tabAudio && { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      selfBrowserSurface: "exclude",
      surfaceSwitching: "include",
      systemAudio: tabAudio ? "include" : "exclude",
    } as DisplayMediaStreamOptions);
  } catch (error) {
    release();
    update({ phase: "idle", problem: explainScreen(error) });
    return;
  }

  try {
    await record(screen, whenDone, mic, camera);
  } catch (error) {
    screen.getTracks().forEach((track) => track.stop());
    release();
    active = undefined;
    update({ phase: "idle", problem: explainStart(error) });
  }
}

function explainScreen(error: unknown) {
  if (error instanceof DOMException && error.name === "NotAllowedError") {
    return error.message.includes("system")
      ? "Your computer is blocking screen recording. Allow it for this browser in your system’s privacy settings, then try again."
      : undefined;
  }
  return "The screen couldn’t be captured. Nothing was recorded. Try again, or choose another tab or window.";
}

function explainStart(error: unknown) {
  return error instanceof DOMException && error.name === "QuotaExceededError"
    ? "There isn’t enough free space to record. Delete some recordings or free up space, then try again."
    : "Recording couldn’t start, and nothing was saved. Try again.";
}

const surfaces: Record<string, Surface> = { browser: "tab", window: "window", monitor: "screen" };

async function record(screen: MediaStream, whenDone: WhenDone, mic?: MediaStreamTrack, camera?: MediaStreamTrack) {
  const [picture] = screen.getVideoTracks();
  const surface = surfaces[picture.getSettings().displaySurface ?? ""] ?? "unknown";
  const format = codec();
  if (!format) throw new Error("This browser can't record");
  const sound = mixSound(mic, screen.getAudioTracks()[0]);

  const recording: LocalRecording = {
    id: crypto.randomUUID(),
    startedAt: Date.now(),
    state: "recording",
    durationMs: 0,
    size: 0,
    hasMic: !!mic,
    hasCamera: !!camera,
    cameraDelayMs: 0,
    codec: format,
    saveWhenDone: whenDone.save,
    issue: whenDone.issue,
    title: whenDone.title,
  };

  // Chrome decides quietly. Firefox would put a question over what's being recorded.
  if ("userAgentData" in navigator) void navigator.storage.persist?.();
  let unlock = () => {};
  const locked = new Promise<void>((ready) => {
    void holdRecording(recording.id, () => {
      ready();
      return new Promise<void>((resolve) => (unlock = resolve));
    });
  });
  await locked;

  try {
    await sound.context.resume();
    await saveRecording(recording);
  } catch (error) {
    unlock();
    void sound.context.close();
    throw error;
  }

  let counted = 0;
  let resumedAt: number | undefined;
  let micState: MicState = mic ? "ok" : "none";
  let heardAt = performance.now();
  let ending: LocalRecording["endedBy"];
  let writes: Promise<unknown> = Promise.resolve();
  let writeFailed = false;
  let pieceCount = 0;

  const bookmarks: Bookmark[] = [];
  let markedAt = -Infinity;

  const elapsed = () => counted + (resumedAt === undefined ? 0 : performance.now() - resumedAt);
  const justMarked = () => (performance.now() - markedAt < MARKED_MS ? bookmarks.at(-1) : undefined);
  // Saved together with the next second of video.
  const keepEdits = () => {
    recording.edits = { bookmarks: [...bookmarks], ...board.edits() };
    if (session.phase === "recording" || session.phase === "paused") show(session.phase);
  };
  const seconds = () => Math.round(elapsed()) / 1000;
  const board = makeBoard(seconds, keepEdits);
  const show = (phase: "recording" | "paused" | "saving") =>
    update({
      phase,
      elapsedMs: elapsed(),
      surface,
      mic: micState,
      analyser: sound.micAnalyser,
      picture,
      marked: justMarked(),
    });

  function save(track: Track, index: number, piece: Blob) {
    if (writeFailed || piece.size === 0) return;
    recording.size += piece.size;
    recording.durationMs = Math.round(elapsed());
    const snapshot = { ...recording };
    writes = writes
      .then(() => (writeFailed ? undefined : savePiece(snapshot, track, index, piece)))
      .catch((error) => {
        writeFailed = true;
        stop(error instanceof DOMException && error.name === "QuotaExceededError" ? "space" : "error");
      });
  }

  function makeRecorder(track: Track, stream: MediaStream, options: MediaRecorderOptions) {
    const media = new MediaRecorder(stream, {
      ...options,
      videoKeyFrameIntervalDuration: 3000,
    } as MediaRecorderOptions);
    let index = 0;
    const stopped = new Promise<void>((resolve) => (media.onstop = () => resolve()));
    media.ondataavailable = ({ data }) => {
      save(track, index++, data);
      // Timers in a background tab can stall for a minute, so the limits are
      // checked when data arrives.
      if (track === "screen") check();
    };
    media.onerror = () => stop("error");
    return { media, stopped };
  }

  const recorders = [
    makeRecorder("screen", new MediaStream([picture, sound.track]), {
      mimeType: `video/webm;codecs=${format},opus`,
      videoBitsPerSecond: 5_000_000,
      audioBitsPerSecond: 128_000,
    }),
  ];
  if (camera) {
    recorders.push(
      makeRecorder("camera", new MediaStream([camera]), {
        mimeType: `video/webm;codecs=${format}`,
        videoBitsPerSecond: 1_000_000,
      }),
    );
  }

  function check() {
    if (session.phase !== "recording") return;
    if (mic && micState !== "lost") {
      if (sound.heard()) heardAt = performance.now();
      micState = performance.now() - heardAt > SILENCE_MS ? "silent" : "ok";
    }
    if (elapsed() >= LIMIT_MS) return stop("limit");
    if (++pieceCount % 15 === 0) {
      void minutesOfSpace().then((minutes) => minutes < 1 && stop("space"));
    }
    show("recording");
  }

  function stop(by: LocalRecording["endedBy"]) {
    if (ending) return;
    ending = by;
    clearInterval(ticker);
    counted = elapsed();
    resumedAt = undefined;
    show("saving");
    void finish();
  }

  async function finish() {
    for (const { media } of recorders) if (media.state !== "inactive") media.stop();
    await Promise.all(recorders.map(({ stopped }) => stopped));
    await writes;
    [...screen.getTracks(), mic, camera].forEach((track) => track?.stop());
    void sound.context.close();
    recording.state = "stopped";
    recording.endedBy = ending;
    // After a crash or a problem, they should see it before anyone else does.
    recording.shareWhenDone = whenDone.share && ending !== "error" && ending !== "space";
    recording.durationMs = Math.round(counted);
    // If this fails the pieces are still there, and it opens as unfinished.
    await saveRecording(recording).catch(() => {});
    unlock();
    active = undefined;
    past?.end();
    watching.srcObject = null;
    closeControls();
    update({ phase: "done", id: recording.id });
  }

  // Kept running so there's always a last picture to freeze: a screen that isn't
  // moving may send nothing new to a video that starts later.
  const watching = document.createElement("video");
  watching.muted = true;
  watching.srcObject = new MediaStream([picture]);
  void watching.play().catch(() => {});
  // Only the whole screen can have our own page in it. Firefox doesn't always say what it is.
  const past = surface === "screen" || surface === "unknown" ? lookBack(watching, seconds) : undefined;

  const ticker = setInterval(() => session.phase === "recording" && show("recording"), 250);

  active = {
    pause() {
      if (session.phase !== "recording") return;
      recorders.forEach(({ media }) => media.pause());
      counted = elapsed();
      resumedAt = undefined;
      show("paused");
    },
    resume() {
      if (session.phase !== "paused") return;
      recorders.forEach(({ media }) => media.resume());
      resumedAt = heardAt = performance.now();
      show("recording");
    },
    mark(label) {
      if (session.phase !== "recording" && session.phase !== "paused") return;
      const at = Math.round(elapsed() / 100) / 10;
      const id = crypto.randomUUID();
      bookmarks.push({ id, at, label, note: "" });
      markedAt = performance.now();
      keepEdits();
      setTimeout(() => session.phase === "paused" && show("paused"), MARKED_MS + 50);
      return id;
    },
    note(id, note) {
      const at = bookmarks.findIndex((bookmark) => bookmark.id === id);
      if (at < 0) return;
      bookmarks[at] = { ...bookmarks[at], note };
      keepEdits();
    },
    board,
    watching,
    before: () => past?.get(),
    stop,
  };

  picture.addEventListener("ended", () => stop("sharing"));
  mic?.addEventListener("ended", () => {
    micState = "lost";
    if (session.phase === "recording" || session.phase === "paused") show(session.phase);
  });

  const startedAt = recorders.map(
    ({ media }) => new Promise<number>((resolve) => (media.onstart = () => resolve(performance.now()))),
  );
  recorders.forEach(({ media }) => media.start(1000));
  resumedAt = heardAt = performance.now();
  void Promise.all(startedAt).then(([screenAt, cameraAt]) => {
    if (cameraAt) recording.cameraDelayMs = Math.round(cameraAt - screenAt);
  });
  show("recording");
  if (picture.readyState === "ended") stop("sharing");
}

/**
 * One sound track from the mic and the tab. It exists even with neither, because
 * a silent track keeps the length right when nothing on screen moves.
 */
function mixSound(mic?: MediaStreamTrack, tab?: MediaStreamTrack) {
  // No speakers involved, so unplugging headphones can't disturb the recording.
  const context = new AudioContext({ sinkId: { type: "none" } } as AudioContextOptions);
  const output = context.createMediaStreamDestination();
  const silence = new ConstantSourceNode(context, { offset: 0 });
  silence.connect(output);
  silence.start();

  if (tab) context.createMediaStreamSource(new MediaStream([tab])).connect(output);
  let micAnalyser: AnalyserNode | undefined;
  let samples: Float32Array<ArrayBuffer> | undefined;
  if (mic) {
    micAnalyser = new AnalyserNode(context, { fftSize: 32768 });
    samples = new Float32Array(micAnalyser.fftSize);
    context.createMediaStreamSource(new MediaStream([mic])).connect(micAnalyser);
    micAnalyser.connect(output);
  }
  return {
    context,
    micAnalyser,
    track: output.stream.getAudioTracks()[0],
    heard() {
      if (!micAnalyser || !samples) return false;
      micAnalyser.getFloatTimeDomainData(samples);
      return samples.some((sample) => Math.abs(sample) > 0.002);
    },
  };
}
