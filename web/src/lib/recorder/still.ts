import { editsOf, pictureTime } from "../edits";
import { makePainter } from "../paint";
import { getFile, type LocalRecording } from "./store";

const WIDTH = 880;
const made = new Map<string, Promise<string>>();
let last: Promise<unknown> = Promise.resolve();

/**
 * A picture of a recording for the list, kept until the page is closed. It's drawn
 * with the edits, so what's hidden in the video is hidden here too.
 */
export function stillOf(recording: LocalRecording) {
  const key = recording.id + JSON.stringify(recording.edits ?? null);
  let still = made.get(key);
  if (!still) {
    // One at a time: a long list mustn't open every video at once.
    still = last.then(() => draw(recording));
    last = still.catch(() => made.delete(key));
    made.set(key, still);
  }
  return still;
}

async function draw(recording: LocalRecording) {
  const edits = editsOf(recording);
  const video = document.createElement("video");
  const url = URL.createObjectURL(await getFile(recording, "screen"));
  const wait = (event: string) =>
    new Promise<void>((resolve, reject) => {
      video.addEventListener(event, () => resolve(), { once: true });
      video.addEventListener("error", () => reject(video.error), { once: true });
    });
  try {
    video.muted = true;
    video.preload = "auto";
    const loaded = wait("loadeddata");
    video.src = url;
    await loaded;
    const at = edits.start + Math.min(1, (edits.end - edits.start) / 2);
    const moved = wait("seeked");
    video.currentTime = pictureTime(edits, at);
    await moved;
    const width = Math.min(WIDTH, video.videoWidth);
    const canvas = new OffscreenCanvas(width, Math.round((width * video.videoHeight) / video.videoWidth));
    makePainter()(canvas.getContext("2d", { alpha: false })!, edits, at, video);
    return URL.createObjectURL(await canvas.convertToBlob({ type: "image/jpeg", quality: 0.8 }));
  } finally {
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
  }
}
