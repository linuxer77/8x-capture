import { api } from "@/lib/api";
import type { SoundMessage } from "./sound.worker";

/** Something to tell the person. Anything else that's thrown is unexpected. */
export class Told extends Error {}

/**
 * Sends a shared video's sound to be written down. The sound is taken from the
 * shared copy, so nothing that was cut off is in it. False if there's nothing to hear.
 */
export async function transcribe(id: string, url: string, onProgress: (share: number) => void) {
  const sound = await takeSound(url, onProgress);
  if (!sound) return false;
  const path = { params: { path: { id } } };
  const { data, error } = await api.POST("/v1/videos/{id}/transcript", {
    ...path,
    body: { size: sound.byteLength },
  });
  if (!data) throw new Told(error?.message);
  const sent = await fetch(data.url, { method: "PUT", body: sound });
  if (!sent.ok) throw new Error(`Storage answered ${sent.status}`);
  const started = await api.POST("/v1/videos/{id}/transcript/start", path);
  if (!started.response.ok) throw new Told(started.error?.message);
  return true;
}

function takeSound(url: string, onProgress: (share: number) => void) {
  const worker = new Worker(new URL("./sound.worker.ts", import.meta.url), { type: "module" });
  return new Promise<ArrayBuffer | null>((resolve, reject) => {
    worker.onmessage = ({ data }: MessageEvent<SoundMessage>) => {
      if ("share" in data) onProgress(data.share);
      else if ("done" in data) resolve(data.done);
      else reject(new Error(data.failed));
    };
    worker.onerror = (event) => reject(new Error(event.message));
    worker.postMessage(url);
  }).finally(() => worker.terminate());
}
