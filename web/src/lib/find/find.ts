import type { LocalRecording } from "../recorder/store";
import type { FindMessage, FindRequest, Seen } from "./find.worker";
import { type Found, suggest } from "./suggest";

/** Seconds between looks. */
const STEP = 0.5;
/** Looks handed to a worker at a time. */
const TURN = 8;

/**
 * Looks through a recording for private details. Everything happens in this browser: the
 * recording is read from this computer, and only the model is downloaded.
 */
export async function findPrivate(recording: LocalRecording, signal: AbortSignal, onProgress: (share: number) => void) {
  const duration = recording.durationMs / 1000;
  const times = Array.from({ length: Math.ceil(duration / STEP) }, (_, index) => index * STEP);
  times.push(Math.max(0, duration - 0.05));
  const turns = Array.from({ length: Math.ceil(times.length / TURN) }, (_, index) =>
    times.slice(index * TURN, (index + 1) * TURN),
  );
  // Each one runs on a single core and holds its own copy of the model, about 250 MB. A third saved little time.
  const { deviceMemory = 8 } = navigator as Navigator & { deviceMemory?: number };
  const most = deviceMemory < 4 ? 1 : Math.min(2, Math.max(1, Math.floor(navigator.hardwareConcurrency / 4)));
  const seen: Seen[][] = [];
  let [next, looked, width, height] = [0, 0, 0, 0];

  const workers: Worker[] = [];
  const stop = () => workers.forEach((worker) => worker.terminate());
  const run = () =>
    new Promise<void>((resolve, reject) => {
      signal.addEventListener("abort", () => reject(signal.reason), { once: true });
      const worker = new Worker(new URL("./find.worker.ts", import.meta.url), { type: "module" });
      workers.push(worker);
      const ask = (request: FindRequest) => worker.postMessage(request);
      let turn = -1;
      const more = () => {
        turn = next++;
        if (turn < turns.length) ask({ times: turns[turn] });
        else {
          worker.terminate();
          resolve();
        }
      };
      worker.onerror = (event) => reject(new Error(event.message || "The search stopped"));
      worker.onmessage = ({ data }: MessageEvent<FindMessage>) => {
        if ("failed" in data) reject(new Error(data.failed));
        else if ("looked" in data) onProgress(++looked / times.length);
        else {
          if ("seen" in data) {
            seen[turn] = data.seen;
            ({ width, height } = data);
          }
          more();
        }
      };
      ask({ recording });
    });

  try {
    signal.throwIfAborted();
    await Promise.all(Array.from({ length: Math.min(most, turns.length) }, run));
    return suggest(seen.flat(), width, height, duration);
  } finally {
    stop();
  }
}

export type { Found };
