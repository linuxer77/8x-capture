import type { Edits } from "../edits";

export type Track = "screen" | "camera";

export type LocalRecording = {
  id: string;
  startedAt: number;
  /** recording: pieces are arriving. stopped: ended properly. ready: repacked into files. */
  state: "recording" | "stopped" | "ready";
  endedBy?: "person" | "sharing" | "limit" | "space" | "error";
  durationMs: number;
  size: number;
  hasMic: boolean;
  hasCamera: boolean;
  /** How long after the screen the camera started. */
  cameraDelayMs: number;
  /** What it was recorded in: H.264 is repacked as MP4, VP8 (Firefox) as WebM. */
  codec: "h264" | "vp8";
  title?: string;
  /** They asked for a file as soon as it's finished. */
  saveWhenDone?: boolean;
  /** They asked for a link, a transcript and a plan as soon as it's finished. */
  shareWhenDone?: boolean;
  /** The issue it's recorded for. */
  issue?: ForIssue;
  /** What to change in the shared copy. The recording itself is never changed. */
  edits?: Partial<Edits>;
  /** The finished copy waiting to be uploaded. Gone once the video is shared. */
  exported?: Exported;
  /** Comes with the site, for people to try the editor on. Nothing about it is saved. */
  sample?: string;
  /** The shared video made from this recording. */
  shared?: { id: string; shareId: string; ready: boolean };
};

/** A video becomes a new issue, or shows that an issue is fixed. */
export type ForIssue = {
  /** The project's name in an address. */
  project: string;
  projectName: string;
  areaId?: string;
  areaName?: string;
  title?: string;
  details?: string;
  assigneeId?: string;
  /** The issue's number, once there is one. */
  number?: number;
  /** It was sent, so it isn't sent again. */
  sent?: boolean;
};

export type Exported = {
  size: number;
  width: number;
  height: number;
  durationMs: number;
  hasPoster: boolean;
  /** The edits it was made with. */
  edits: string;
};

const LOCK = "recording:";
const channel = typeof BroadcastChannel === "undefined" ? undefined : new BroadcastChannel("recordings");
const listeners = new Set<() => void>();

function changed() {
  channel?.postMessage(null);
  listeners.forEach((listener) => listener());
}

/** Calls back when any tab adds, changes or deletes a recording. */
export function onRecordingsChange(listener: () => void) {
  listeners.add(listener);
  channel?.addEventListener("message", listener);
  return () => {
    listeners.delete(listener);
    channel?.removeEventListener("message", listener);
  };
}

let opening: Promise<IDBDatabase> | undefined;

function database() {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("capture", 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("recordings", { keyPath: "id" });
      request.result.createObjectStore("pieces");
    };
    request.onsuccess = () => {
      request.result.onclose = () => (opening = undefined);
      request.result.onversionchange = () => {
        request.result.close();
        opening = undefined;
      };
      resolve(request.result);
    };
    request.onerror = () => reject(request.error);
  }).catch((error) => {
    opening = undefined;
    throw error;
  });
  return opening;
}

function result<T>(request: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function write(change: (recordings: IDBObjectStore, pieces: IDBObjectStore) => void) {
  const transaction = (await database()).transaction(["recordings", "pieces"], "readwrite", {
    // Waits for the disk, so a power cut loses no more than a crash does.
    durability: "strict",
  });
  const done = new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () =>
      reject(transaction.error ?? new DOMException("The write was cancelled", "AbortError"));
  });
  // If the change itself throws, that's the error to report, not this one too.
  done.catch(() => {});
  change(transaction.objectStore("recordings"), transaction.objectStore("pieces"));
  await done;
}

const piecesOf = (id: string, track?: Track) =>
  track ? IDBKeyRange.bound([id, track, 0], [id, track, Infinity]) : IDBKeyRange.bound([id], [id, []]);

export async function saveRecording(recording: LocalRecording) {
  await write((recordings) => recordings.put(recording));
  changed();
}

export function savePiece(recording: LocalRecording, track: Track, index: number, piece: Blob) {
  return write((recordings, pieces) => {
    pieces.put(piece, [recording.id, track, index]);
    recordings.put(recording);
  });
}

export async function getRecording(id: string): Promise<LocalRecording | undefined> {
  const store = (await database()).transaction("recordings").objectStore("recordings");
  return result(store.get(id));
}

export async function listRecordings(): Promise<LocalRecording[]> {
  const store = (await database()).transaction("recordings").objectStore("recordings");
  const all: LocalRecording[] = await result(store.getAll());
  return all.sort((a, b) => b.startedAt - a.startedAt);
}

/** Held for as long as a tab is recording or repacking. The browser frees it if the tab dies. */
export function holdRecording<T>(id: string, work: () => Promise<T>) {
  return navigator.locks.request(LOCK + id, work);
}

export async function recordingsInUse(): Promise<Set<string>> {
  const { held = [] } = await navigator.locks.query();
  return new Set(held.flatMap(({ name }) => (name?.startsWith(LOCK) ? name.slice(LOCK.length) : [])));
}

/** Firefox lets a private window record, but not keep files. */
export const canKeepFiles = () =>
  navigator.storage.getDirectory().then(
    () => true,
    () => false,
  );

async function folder(id: string, create = false) {
  const root = await navigator.storage.getDirectory();
  const all = await root.getDirectoryHandle("recordings", { create });
  return all.getDirectoryHandle(id, { create });
}

const fileName = (track: Track, codec: LocalRecording["codec"]) =>
  `${track}.${codec === "vp8" ? "webm" : "mp4"}`;

export async function getFile({ id, codec, sample }: LocalRecording, track: Track): Promise<File> {
  if (sample) {
    const reply = await fetch(sample);
    if (!reply.ok) throw new Error(`The sample couldn't be loaded: ${reply.status}`);
    return new File([await reply.blob()], fileName(track, codec));
  }
  return (await (await folder(id)).getFileHandle(fileName(track, codec))).getFile();
}

/** Files made for sharing. The recording itself is never one of these. */
export type SharedFile = "export.mp4" | "poster.jpg";

export async function openShared(id: string, name: SharedFile) {
  return (await folder(id)).getFileHandle(name, { create: true });
}

/** A sample was never recorded, so it has nowhere to put its finished copy yet. */
export const makeRoom = (id: string) => folder(id, true);

export async function removeShared(id: string) {
  const directory = await folder(id);
  await directory.removeEntry("export.mp4").catch(() => {});
  await directory.removeEntry("poster.jpg").catch(() => {});
}

/** Changes a recording that's still here, and returns it. */
export async function updateRecording(id: string, change: Partial<LocalRecording>) {
  let next: LocalRecording | undefined;
  // Read and written in one go, so two changes at once can't undo each other.
  await write((recordings) => {
    const request: IDBRequest<LocalRecording | undefined> = recordings.get(id);
    request.onsuccess = () => {
      if (!request.result) return;
      next = { ...request.result, ...change };
      recordings.put(next);
    };
  });
  if (next) changed();
  return next;
}

export async function deleteRecording(id: string) {
  await write((recordings, pieces) => {
    recordings.delete(id);
    pieces.delete(piecesOf(id));
  });
  try {
    const root = await navigator.storage.getDirectory();
    await (await root.getDirectoryHandle("recordings")).removeEntry(id, { recursive: true });
  } catch (error) {
    // It never got as far as having files.
    if (!(error instanceof DOMException && error.name === "NotFoundError")) throw error;
  } finally {
    changed();
  }
}

/** Nothing usable was written before the crash. */
export class EmptyRecording extends Error {}

/**
 * Seconds our sound arrives after the picture in Chrome, because it goes through
 * the mixer in session.ts. Measured over 10 minutes with tests/tools/long-recording.mjs.
 */
const SOUND_DELAY = 0.05;

/**
 * Turns the saved pieces into one file per track that can be seeked. Picture and
 * sound are copied, not re-encoded. The pieces go only after the files are safe,
 * so this can be interrupted and run again.
 */
export function finishRecording(id: string, onProgress: (share: number) => void) {
  return holdRecording(id, async () => {
    const recording = await getRecording(id);
    if (!recording || recording.state === "ready") return recording;

    const directory = await folder(id, true);
    const screen = await repack(recording, "screen", directory, onProgress);
    if (!screen) throw new EmptyRecording();
    const camera = recording.hasCamera
      ? await repack(recording, "camera", directory, () => {})
      : undefined;

    const finished: LocalRecording = {
      ...recording,
      state: "ready",
      hasCamera: !!camera,
      durationMs: Math.round(screen.seconds * 1000),
      size: screen.size + (camera?.size ?? 0),
    };
    await write((recordings, pieces) => {
      recordings.put(finished);
      pieces.delete(piecesOf(id));
    });
    changed();
    return finished;
  });
}

/** A track the way the browser recorded it, for when no file can be made of it. */
export async function getPieces(id: string, track: Track) {
  const store = (await database()).transaction("pieces").objectStore("pieces");
  const pieces: Blob[] = await result(store.getAll(piecesOf(id, track)));
  return new Blob(pieces, { type: "video/webm" });
}

async function repack(
  { id, codec }: LocalRecording,
  track: Track,
  directory: FileSystemDirectoryHandle,
  onProgress: (share: number) => void,
) {
  const whole = await getPieces(id, track);
  if (whole.size === 0) return undefined;

  const {
    BlobSource,
    EncodedAudioPacketSource,
    EncodedPacketSink,
    EncodedVideoPacketSource,
    Input,
    MATROSKA,
    Mp4OutputFormat,
    Output,
    StreamTarget,
    WEBM,
    WebMOutputFormat,
  } = await import("mediabunny");
  const input = new Input({ source: new BlobSource(whole), formats: [WEBM, MATROSKA] });
  try {
    if (!(await input.canRead())) return undefined;
    const video = await input.getPrimaryVideoTrack();
    const picture = await video?.getDecoderConfig();
    if (!video?.codec || !picture) return undefined;
    const audio = await input.getPrimaryAudioTrack();
    const sound = await audio?.getDecoderConfig();

    const handle = await directory.getFileHandle(fileName(track, codec), { create: true });
    const output = new Output({
      format: codec === "vp8" ? new WebMOutputFormat() : new Mp4OutputFormat({ fastStart: false }),
      target: new StreamTarget(await handle.createWritable(), { chunked: true }),
    });
    const videoSource = new EncodedVideoPacketSource(video.codec);
    output.addVideoTrack(videoSource);
    const audioSource = audio?.codec && sound ? new EncodedAudioPacketSource(audio.codec) : undefined;
    if (audioSource) output.addAudioTrack(audioSource);

    try {
      await output.start();
      const start = await input.getFirstTimestamp();
      const seconds = await input.computeDuration();
      const early = codec === "h264" ? SOUND_DELAY : 0;
      const sounds = audio && audioSource ? new EncodedPacketSink(audio).packets() : undefined;
      let next = await sounds?.next();
      // Written in time order, so players never have to jump around in the file.
      const addSoundUntil = async (time: number) => {
        while (audioSource && next?.value && next.value.timestamp - start - early <= time) {
          const timestamp = next.value.timestamp - start - early;
          if (timestamp >= 0) {
            await audioSource.add(next.value.clone({ timestamp }), { decoderConfig: sound! });
          }
          next = await sounds!.next();
        }
      };
      for await (const packet of new EncodedPacketSink(video).packets()) {
        const timestamp = packet.timestamp - start;
        await addSoundUntil(timestamp);
        await videoSource.add(packet.clone({ timestamp }), { decoderConfig: picture });
        onProgress(Math.min(1, timestamp / (seconds - start)));
      }
      await addSoundUntil(Infinity);
      await output.finalize();
      return { seconds: seconds - start, size: (await handle.getFile()).size };
    } catch (error) {
      await output.cancel().catch(() => {});
      throw error;
    }
  } finally {
    input.dispose();
  }
}

const BITS_PER_MINUTE = 6_000_000 * 60;

/** Minutes of recording that fit, as far as the browser can tell. */
export async function minutesOfSpace(): Promise<number> {
  const { quota = 0, usage = 0 } = await navigator.storage.estimate();
  return ((quota - usage) * 8) / BITS_PER_MINUTE;
}
