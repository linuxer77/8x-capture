import { api, type ScreenLine } from "@/lib/api";
import { Told } from "@/lib/notes/transcribe";
import type { ReadMessage } from "./read.worker";

export const canRead = () => typeof VideoDecoder !== "undefined" && typeof OffscreenCanvas !== "undefined";

/**
 * Reads the text on screen in a shared video and saves it. It's read in this browser,
 * from the shared copy, so nothing that was hidden or cut off can be in it. Gives how
 * many lines there were.
 */
export async function readScreen(
  id: string,
  /** The shared copy, or its address. */
  video: string | Blob,
  durationMs: number,
  onProgress: (share: number) => void,
  /** Gives up after this many milliseconds. */
  longest?: number,
) {
  const found = await look(video, onProgress, longest);
  const lines = found.map((line) => ({
    ...line,
    start_ms: Math.min(line.start_ms, durationMs),
    end_ms: Math.min(line.end_ms, durationMs),
  }));
  const { response, error } = await api.PUT("/v1/videos/{id}/screen", { params: { path: { id } }, body: { lines } });
  if (!response.ok) throw new Told(error?.message);
  return lines.length;
}

/** Without any progress for this long, it's stuck, like when a download stalls. */
const STUCK_MS = 60_000;

function look(video: string | Blob, onProgress: (share: number) => void, longest?: number) {
  let stuck: number | undefined;
  let late: number | undefined;
  const worker = new Worker(new URL("./read.worker.ts", import.meta.url), { type: "module" });
  return new Promise<ScreenLine[]>((resolve, reject) => {
    const wait = (ms: number) => window.setTimeout(() => reject(new Error("It took too long.")), ms);
    stuck = wait(STUCK_MS);
    if (longest) late = wait(longest);
    worker.onmessage = ({ data }: MessageEvent<ReadMessage>) => {
      clearTimeout(stuck);
      stuck = wait(STUCK_MS);
      if ("share" in data) onProgress(data.share);
      else if ("done" in data) resolve(data.done);
      else reject(new Error(data.failed));
    };
    worker.onerror = (event) => reject(new Error(event.message));
    worker.postMessage(video);
  }).finally(() => {
    clearTimeout(stuck);
    clearTimeout(late);
    worker.terminate();
  });
}
