import type { ScreenLine } from "@/lib/api";
import type { LookMessage } from "./look.worker";

let worker: Worker | undefined;
let next = 0;

/** Gets the reader ready. It stays, so that the next picture is quick. */
export function prepareToLook() {
  return (worker ??= new Worker(new URL("./look.worker.ts", import.meta.url), { type: "module" }));
}

/** Before it's played, a video may still be loading, and while it moves there's no picture yet. */
async function showing(video: HTMLVideoElement) {
  const until = performance.now() + 15_000;
  while (video.seeking || video.readyState < video.HAVE_CURRENT_DATA) {
    if (performance.now() > until) throw new Error("The video didn't show a picture.");
    await new Promise((resolve) => setTimeout(resolve, 30));
  }
}

/** The text in the picture a video shows right now. It's read on this device. */
export async function lookAt(video: HTMLVideoElement) {
  const reader = prepareToLook();
  await showing(video);
  const picture = await createImageBitmap(video);
  const id = next++;
  return new Promise<ScreenLine[]>((resolve, reject) => {
    const end = (finish: () => void) => {
      reader.removeEventListener("message", hear);
      reader.removeEventListener("error", fail);
      finish();
    };
    const again = (reason: string) =>
      end(() => {
        // The next try starts over, in case it was the download that failed.
        reader.terminate();
        if (worker === reader) worker = undefined;
        reject(new Error(reason));
      });
    const fail = (event: ErrorEvent) => again(event.message);
    const hear = ({ data }: MessageEvent<LookMessage>) => {
      if (data.id !== id) return;
      if ("lines" in data) end(() => resolve(data.lines));
      else again(data.failed);
    };
    reader.addEventListener("message", hear);
    reader.addEventListener("error", fail);
    reader.postMessage({ id, picture }, [picture]);
  });
}
