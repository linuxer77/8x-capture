"use client";

import { useSyncExternalStore } from "react";
import { api, type OwnVideo, type Visibility } from "@/lib/api";
import {
  type Exported,
  type ForIssue,
  getRecording,
  makeRoom,
  type LocalRecording,
  openShared,
  removeShared,
  updateRecording,
} from "@/lib/recorder/store";
import { editsOf, fingerprint, keptBookmarks } from "@/lib/edits";
import { transcribe } from "@/lib/notes/transcribe";
import { canRead, readScreen } from "@/lib/screen/read";
import type { ExportMessage } from "./export.worker";

/** One recording being turned into a shared video. */
export type Sharing =
  | { phase: "preparing"; share: number; toSave?: boolean }
  | { phase: "uploading"; share: number; video: OwnVideo; offline: boolean }
  /** The video is online. Its screen and sound are being read, for the transcript and the plan. */
  | { phase: "notes"; share: number; video: OwnVideo; issue?: string }
  | { phase: "stopped"; reason: Stop; message: string; share?: number; video?: OwnVideo; toSave?: boolean }
  /** `issue` is where it went. `open`: they asked for everything at once, so show them the result. */
  | { phase: "ready"; video: OwnVideo; open?: boolean; issue?: string };

/** What to offer next: sign in, try again, or nothing until something is deleted. */
type Stop = "signed-out" | "retry" | "limit" | "busy";

class Stopped extends Error {
  constructor(
    readonly reason: Stop,
    message: string,
  ) {
    super(message);
  }
}

const AT_ONCE = 3;
const RETRY_AFTER = [1000, 2000, 4000, 8000, 16_000];

const active = new Map<string, AbortController>();
const states = new Map<string, Sharing>();
const listeners = new Set<() => void>();

function set(id: string, state: Sharing | undefined) {
  if (state) states.set(id, state);
  else states.delete(id);
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function useSharing(id: string) {
  return useSyncExternalStore(
    subscribe,
    () => states.get(id),
    () => undefined,
  );
}

/** How far the screen and sound of a shared video have been read, while that happens in this tab. */
export function useReading(shareId?: string) {
  return useSyncExternalStore(
    subscribe,
    () => {
      for (const state of states.values()) {
        if (state.phase === "notes" && state.video.share_id === shareId) return state.share;
      }
    },
    () => undefined,
  );
}

export const isSharing = (id: string) => active.has(id);

/** Starts sharing, or carries on from wherever it stopped. */
export async function share(id: string, choice: { title: string; visibility: Visibility }) {
  if (active.has(id)) return;
  const stop = new AbortController();
  active.set(id, stop);
  if (active.size === 1) window.addEventListener("beforeunload", warn);
  try {
    await navigator.locks.request(`sharing:${id}`, { ifAvailable: true }, async (lock) => {
      if (!lock) throw new Stopped("busy", "This is already being shared in another tab.");
      const open = (await getRecording(id))?.shareWhenDone;
      set(id, { phase: "ready", ...(await run(id, choice, stop.signal)), open });
    });
  } catch (error) {
    if (stop.signal.aborted) set(id, undefined);
    else set(id, describe(error, states.get(id)));
  } finally {
    active.delete(id);
    if (active.size === 0) window.removeEventListener("beforeunload", warn);
  }
}

/** Makes the finished video, with every edit, and saves it as a file. Nothing is uploaded. False if it was cancelled. */
export async function saveFile(id: string, title: string, sample?: LocalRecording) {
  if (active.has(id)) return false;
  const stop = new AbortController();
  active.set(id, stop);
  if (active.size === 1) window.addEventListener("beforeunload", warn);
  try {
    await navigator.locks.request(`sharing:${id}`, { ifAvailable: true }, async (lock) => {
      if (!lock) throw new Stopped("busy", "This is already being prepared in another tab.");
      set(id, { phase: "preparing", share: 0, toSave: true });
      if (sample) await makeRoom(id);
      let recording = sample ?? (await getRecording(id));
      if (!recording) return;
      if (recording.exported && recording.exported.edits !== fingerprint(editsOf(recording))) {
        await discard(recording);
        recording = { ...recording, exported: undefined, shared: undefined };
      }
      const made = async () => (await openShared(id, "export.mp4")).getFile();
      let file = recording.exported && (await made());
      if (!file || file.size !== recording.exported?.size) {
        const exported = await prepare(recording, stop.signal, (share) =>
          set(id, { phase: "preparing", share, toSave: true }),
        );
        await updateRecording(id, { exported });
        file = await made();
      }
      const link = document.createElement("a");
      link.href = URL.createObjectURL(file);
      link.download = `${title}.mp4`;
      link.click();
      // The browser may still be copying a large file from it.
      setTimeout(() => URL.revokeObjectURL(link.href), 10 * 60_000);
      await updateRecording(id, { saveWhenDone: undefined });
      set(id, undefined);
    });
  } catch (error) {
    if (stop.signal.aborted) set(id, undefined);
    else set(id, { ...describe(error), toSave: true } as Sharing);
  } finally {
    active.delete(id);
    if (active.size === 0) window.removeEventListener("beforeunload", warn);
  }
  return !stop.signal.aborted;
}

/** Stops, takes back anything already uploaded, and leaves only the original. */
export async function cancelSharing(id: string) {
  active.get(id)?.abort();
  set(id, undefined);
  // What was asked for on Stop is cancelled too.
  const recording = await updateRecording(id, { saveWhenDone: undefined, shareWhenDone: undefined });
  if (recording && !recording.shared?.ready) await discard(recording);
}

/** Lets go of the shared video, which stays online, so this recording can be changed again. */
export async function editAgain(id: string) {
  await updateRecording(id, { shared: undefined, issue: undefined });
  set(id, undefined);
}

async function discard({ id, shared }: LocalRecording) {
  // Forgotten here first, so a lost connection can't leave a copy on the disk.
  await updateRecording(id, { shared: undefined, exported: undefined });
  await removeShared(id);
  if (!shared) return;
  await api.DELETE("/v1/videos/{id}", { params: { path: { id: shared.id } } });
}

function warn(event: BeforeUnloadEvent) {
  event.preventDefault();
}

function describe(error: unknown, before?: Sharing): Sharing {
  const share = before?.phase === "uploading" ? before.share : undefined;
  const video = before?.phase === "uploading" ? before.video : undefined;
  if (error instanceof Stopped) {
    return { phase: "stopped", reason: error.reason, message: error.message, share, video };
  }
  const full = error instanceof Error && error.name === "QuotaExceededError";
  const message = full
    ? "There isn’t enough free space on this computer to prepare the video. Free some up, then try again."
    : video
      ? "Your recording is safe on this computer. What’s already uploaded won’t be sent again."
      : "Your recording is safe on this computer. Check your connection, then try again.";
  return { phase: "stopped", reason: "retry", message, share, video };
}

async function run(
  id: string,
  choice: { title: string; visibility: Visibility },
  signal: AbortSignal,
): Promise<{ video: OwnVideo; issue?: string }> {
  let recording = await getRecording(id);
  if (!recording) throw new Stopped("limit", "This recording isn’t in this browser any more.");

  // Edited since it was prepared, so that copy and its half upload are out of date.
  if (recording.exported && recording.exported.edits !== fingerprint(editsOf(recording))) {
    await discard(recording);
    recording = { ...recording, exported: undefined, shared: undefined };
  }

  if (!recording.exported) {
    set(id, { phase: "preparing", share: 0 });
    // Asked first, so that nobody waits for a video they then can't share.
    await checked(api.GET("/v1/auth/me", { signal }));
    const exported = await prepare(recording, signal, (share) =>
      set(id, { phase: "preparing", share }),
    );
    recording = await updateRecording(id, { exported });
    if (!recording) throw new Stopped("limit", "This recording was deleted.");
  }
  const { exported } = recording;
  const file = await (await openShared(id, "export.mp4")).getFile();
  if (!exported || file.size !== exported.size) {
    // The prepared copy is damaged or gone, so it's made again.
    await updateRecording(id, { exported: undefined });
    return run(id, choice, signal);
  }

  let video = recording.shared && (await existing(recording.shared.id, signal));
  if (!video) {
    video = await checked(
      api.POST("/v1/videos", {
        body: {
          ...choice,
          size: exported.size,
          width: exported.width,
          height: exported.height,
          duration_ms: exported.durationMs,
        },
        signal,
      }),
    );
    await updateRecording(id, { shared: { id: video.id, shareId: video.share_id, ready: false } });
  }

  await checked(
    api.PUT("/v1/videos/{id}/bookmarks", {
      params: { path: { id: video.id } },
      body: { bookmarks: keptBookmarks(editsOf(recording)) },
      signal,
    }),
  );
  if (video.status !== "ready") video = await upload(id, video, file, exported, signal);
  const issue = recording.issue && (await report(id, recording.issue, video, signal));
  // A fix needs no steps. A new issue does, and a name.
  if (recording.issue ? !recording.issue.number : recording.shareWhenDone) await askForNotes(id, video, file, issue);
  await updateRecording(id, {
    exported: undefined,
    shareWhenDone: undefined,
    shared: { id: video.id, shareId: video.share_id, ready: true },
  });
  await removeShared(id);
  return { video, issue };
}

/** Makes the issue this was recorded for, or shows that it's fixed. Returns its address. */
async function report(id: string, about: ForIssue, video: OwnVideo, signal: AbortSignal) {
  const { project: slug } = about;
  let { number } = about;
  if (!about.sent) {
    const sent = number
      ? await api.POST("/v1/projects/{slug}/issues/{number}/events", {
          params: { path: { slug, number } },
          body: { kind: "completed", body: "", video_id: video.id },
          signal,
        })
      : await api.POST("/v1/projects/{slug}/issues", {
          params: { path: { slug } },
          body: {
            title: about.title,
            details: about.details ?? "",
            area_id: about.areaId!,
            assignee_id: about.assigneeId,
            video_id: video.id,
          },
          signal,
        });
    if (sent.response.status === 404) {
      throw new Stopped("limit", "You can’t open that project any more. The video is uploaded, and it’s in Videos.");
    }
    if (!sent.data) throw problem(sent.response.status, sent.error.message);
    number = sent.data.number;
    await updateRecording(id, { issue: { ...about, number, sent: true } });
  }
  return `/projects/${slug}/${number}`;
}

/** The transcript waits for the screen, but not longer than this. */
const LONGEST_READ_MS = 5 * 60_000;

/**
 * Reads the screen and sends the sound, and the server does the rest. The video is already online, so
 * a problem here stops nothing: its page still offers to make them.
 */
async function askForNotes(id: string, video: OwnVideo, file: File, issue?: string) {
  const tell = (share: number) => set(id, { phase: "notes", share, video, issue });
  tell(0);
  try {
    // First, so that the plan is made from what was shown too.
    if (canRead()) await readScreen(video.id, file, video.duration_ms, (share) => tell(share * 0.9), LONGEST_READ_MS);
  } catch (error) {
    console.error("The screen couldn't be read:", error);
  }
  try {
    const heard = await transcribe(video.id, file, (share) => tell(0.9 + share * 0.1), true);
    // Without speech, the text on screen or bookmarks with notes can still make a plan.
    if (!heard) await api.POST("/v1/videos/{id}/plan", { params: { path: { id: video.id } } });
  } catch (error) {
    console.error("The transcript couldn't be started:", error);
  }
}

/** The video from an earlier attempt, unless it was deleted or belongs to someone else. */
async function existing(id: string, signal: AbortSignal): Promise<OwnVideo | undefined> {
  const { data, error, response } = await api.GET("/v1/videos/{id}/upload", {
    params: { path: { id } },
    signal,
  });
  if (response.status === 404 || data?.video.status === "failed") return undefined;
  if (!data) throw problem(response.status, error?.message);
  return data.video;
}

function prepare(recording: LocalRecording, signal: AbortSignal, onProgress: (share: number) => void) {
  return new Promise<Exported>((resolve, reject) => {
    const worker = new Worker(new URL("./export.worker.ts", import.meta.url), { type: "module" });
    const end = (finish: () => void) => {
      worker.terminate();
      finish();
    };
    signal.addEventListener("abort", () => end(() => reject(signal.reason)), { once: true });
    worker.onerror = (event) => end(() => reject(new Error(event.message)));
    worker.onmessage = ({ data }: MessageEvent<ExportMessage>) => {
      if ("share" in data) onProgress(data.share);
      else if ("done" in data) end(() => resolve(data.done));
      else if (data.name === "QuotaExceededError") {
        end(() => reject(Object.assign(new Error(data.failed), { name: data.name })));
      } else {
        console.error("Preparing the video failed:", data.failed);
        end(() =>
          reject(
            new Stopped("retry", "The video couldn’t be prepared. Your recording is safe on this computer."),
          ),
        );
      }
    };
    worker.postMessage(recording);
  });
}

async function upload(
  id: string,
  video: OwnVideo,
  file: File,
  exported: Exported,
  signal: AbortSignal,
): Promise<OwnVideo> {
  const path = { params: { path: { id: video.id } }, signal };
  for (let round = 0; ; round++) {
    const progress = await checked(api.GET("/v1/videos/{id}/upload", path));
    const { part_size, part_count, done } = progress;
    const lengthOf = (number: number) => Math.min(part_size, file.size - part_size * (number - 1));
    const sent = new Map(done.map((number) => [number, lengthOf(number)]));
    let offline = false;
    const show = () => {
      const bytes = [...sent.values()].reduce((sum, size) => sum + size, 0);
      set(id, { phase: "uploading", share: bytes / file.size, video, offline });
    };
    show();

    if (exported.hasPoster && round === 0) await sendPoster(id, video.id, signal).catch(() => {});

    const waiting = Array.from({ length: part_count }, (_, at) => at + 1).filter((n) => !sent.has(n));
    const failed = new AbortController();
    const either = AbortSignal.any([signal, failed.signal]);
    const sender = async () => {
      for (let number = waiting.shift(); number; number = waiting.shift()) {
        const part = number;
        const start = part_size * (part - 1);
        await patiently(
          either,
          (now) => {
            offline = now;
            show();
          },
          async () => {
            const links = await checked(
              api.POST("/v1/videos/{id}/upload/links", { ...path, body: { parts: [part] }, signal: either }),
            );
            const blob = file.slice(start, start + part_size);
            await put(links.parts[0].url, blob, either, (bytes) => {
              sent.set(part, bytes);
              show();
            });
          },
        );
        sent.set(part, lengthOf(part));
        show();
      }
    };
    try {
      await Promise.all(Array.from({ length: AT_ONCE }, sender));
    } catch (error) {
      failed.abort();
      throw error;
    }

    const { data, error, response } = await patiently(signal, () => {}, () =>
      api.POST("/v1/videos/{id}/upload/complete", path),
    );
    if (data) return data;
    // Storage lost a part after all. Its own list says which.
    if (error?.code === "parts_missing" && round < 2) continue;
    if (error?.code === "not_a_video") {
      await updateRecording(id, { exported: undefined, shared: undefined });
      throw new Stopped("retry", "The upload arrived damaged. Your recording is safe on this computer.");
    }
    throw problem(response.status, error?.message);
  }
}

async function sendPoster(id: string, videoId: string, signal: AbortSignal) {
  const image = await (await openShared(id, "poster.jpg")).getFile();
  const links = await checked(
    api.POST("/v1/videos/{id}/upload/links", {
      params: { path: { id: videoId } },
      body: { parts: [], poster_size: image.size },
      signal,
    }),
  );
  if (links.poster) await put(links.poster, image, signal, () => {});
}

/** Tries again with growing pauses. Time spent offline doesn't count as a try. */
async function patiently<T>(
  signal: AbortSignal,
  onOffline: (offline: boolean) => void,
  attempt: () => Promise<T>,
): Promise<T> {
  for (let tries = 0; ; ) {
    try {
      return await attempt();
    } catch (error) {
      if (signal.aborted || error instanceof Stopped) throw error;
      if (!navigator.onLine) {
        onOffline(true);
        await until(signal, (go) => window.addEventListener("online", go, { once: true }));
        onOffline(false);
        continue;
      }
      if (tries === RETRY_AFTER.length) throw error;
      const wait = RETRY_AFTER[tries++];
      await until(signal, (go) => setTimeout(go, wait));
    }
  }
}

function until(signal: AbortSignal, start: (go: () => void) => void) {
  return new Promise<void>((resolve, reject) => {
    signal.addEventListener("abort", () => reject(signal.reason), { once: true });
    start(resolve);
  });
}

/** `fetch` can't say how much has been sent, so this is an XMLHttpRequest. */
function put(url: string, body: Blob, signal: AbortSignal, onProgress: (bytes: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const request = new XMLHttpRequest();
    const cancel = () => request.abort();
    signal.addEventListener("abort", cancel, { once: true });
    const failed = (reason: string) => () => {
      onProgress(0);
      reject(new Error(reason));
    };
    request.upload.onprogress = (event) => onProgress(event.loaded);
    request.onload = () =>
      request.status < 300 ? resolve() : failed(`Storage answered ${request.status}`)();
    request.onerror = failed("The connection dropped");
    request.onabort = failed("Cancelled");
    request.onloadend = () => signal.removeEventListener("abort", cancel);
    request.open("PUT", url);
    // A bare blob, so the browser adds no type that the link wasn't signed for.
    request.send(body.type ? body.slice() : body);
  });
}

type Answer<T> = { data?: T; error?: { message: string }; response: Response };

async function checked<T>(request: Promise<Answer<T>>): Promise<T> {
  const { data, error, response } = await request;
  // Some answers are only a status, with nothing in them.
  if (response.ok) return data as T;
  throw problem(response.status, error?.message);
}

function problem(status: number, message?: string) {
  if (status === 401) return new Stopped("signed-out", "Sign in to share this video.");
  if (status === 404) return new Stopped("retry", "The shared copy was deleted. Try again to upload it as a new video.");
  if (status === 422 && message) return new Stopped("limit", message);
  return new Error(message ?? `The API answered ${status}`);
}
