import { ALL_FORMATS, BlobSource, Input, UrlSource, VideoSampleSink } from "mediabunny";
import type { ScreenLine } from "@/lib/api";
import { FULL_SCREEN, loadFlinch } from "../find/flinch";
import { place } from "./place";

export type ReadMessage = { share: number } | { done: ScreenLine[] } | { failed: string };

/** Seconds between looks. Long videos get fewer, so that nobody waits for ages. */
const STEP = 0.5;
const MOST_LOOKS = 600;
const MOST_LINES = 4000;
const [SMALL_WIDE, SMALL_HIGH] = [320, 180];
/** Smaller differences are noise from the video's compression. */
const SAME = 12;
/** A line that moved less than this share of the picture is still the same line. */
const NEAR = 0.006;

const tell = (message: ReadMessage) => postMessage(message);

onmessage = async ({ data }: MessageEvent<string | Blob>) => {
  try {
    tell({ done: await readScreen(data) });
  } catch (error) {
    tell({ failed: String(error) });
  }
};

/** Every line of text in a shared video, with when and where it was. */
async function readScreen(video: string | Blob) {
  const source =
    typeof video === "string"
      ? new UrlSource(video, { getRetryDelay: (before) => (before < 3 ? 1 : null) })
      : new BlobSource(video);
  using input = new Input({ source, formats: ALL_FORMATS });
  const [track, read, duration] = await Promise.all([
    input.getPrimaryVideoTrack(),
    loadFlinch(false),
    input.computeDuration(),
  ]);
  if (!track) return [];
  const [width, height] = [await track.getDisplayWidth(), await track.getDisplayHeight()];
  const paper = new OffscreenCanvas(width, height).getContext("2d", { willReadFrequently: true, alpha: false })!;
  const small = new OffscreenCanvas(SMALL_WIDE, SMALL_HIGH).getContext("2d", { willReadFrequently: true, alpha: false })!;

  const step = Math.max(STEP, duration / MOST_LOOKS);
  const times = Array.from({ length: Math.ceil(duration / step) }, (_, index) => index * step);
  times.push(Math.max(0, duration - 0.05));

  const all: ScreenLine[] = [];
  let showing: ScreenLine[] = [];
  let before: Uint8ClampedArray | undefined;
  let index = 0;
  for await (const sample of new VideoSampleSink(track).samplesAtTimestamps(times)) {
    const time = times[index++];
    tell({ share: index / times.length });
    if (!sample) continue;
    sample.draw(paper, 0, 0, width, height);
    sample.close();
    small.drawImage(paper.canvas, 0, 0, SMALL_WIDE, SMALL_HIGH);
    const now = small.getImageData(0, 0, SMALL_WIDE, SMALL_HIGH).data;
    if (before && !differs(before, now)) continue;
    before = now;
    const ms = Math.round(time * 1000);
    const next = (await read(paper.canvas, FULL_SCREEN)).lines.flatMap((line) => place(line, ms, width, height));
    const still = next.map((line) => showing.find((other) => isSame(other, line)) ?? line);
    for (const line of showing) if (!still.includes(line)) line.end_ms = ms;
    all.push(...still.filter((line) => !showing.includes(line)));
    showing = still;
    if (all.length >= MOST_LINES) break;
  }
  // Whatever is left stayed until the end, or until we stopped looking.
  const end = Math.floor((index < times.length ? times[index - 1] : duration) * 1000);
  for (const line of showing) line.end_ms = end;
  return all.filter((line) => line.end_ms >= line.start_ms).slice(0, MOST_LINES);
}

const isSame = (a: ScreenLine, b: ScreenLine) =>
  a.text === b.text && Math.abs(a.x - b.x) < NEAR && Math.abs(a.y - b.y) < NEAR;

/** A few letters are enough. The pointer alone also counts, but then unchanged lines aren't read again. */
function differs(a: Uint8ClampedArray, b: Uint8ClampedArray) {
  for (let at = 0; at < a.length; at += 4) {
    if (Math.abs(a[at] - b[at]) + Math.abs(a[at + 1] - b[at + 1]) + Math.abs(a[at + 2] - b[at + 2]) > SAME) return true;
  }
  return false;
}
