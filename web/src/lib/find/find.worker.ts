import { ALL_FORMATS, BlobSource, Input, VideoSampleSink } from "mediabunny";
import { editsOf, pictureTime } from "../edits";
import { getFile, type LocalRecording } from "../recorder/store";
import { loadFlinch, type Reading } from "./flinch";

/** What was on screen from its first look to its last, in seconds. */
export type Seen = Reading & { from: number; until: number };
export type FindRequest = { recording: LocalRecording } | { times: number[] };
export type FindMessage = { ready: true } | { looked: number } | { seen: Seen[]; width: number; height: number } | { failed: string };

/** Smaller differences are noise from the video's compression. */
const SAME = 4;
/** About what a pointer covers in the small picture, where it was and where it is. */
const POINTER = 120;
const MOST_SKIPPED = 3;
const [SMALL_WIDE, SMALL_HIGH] = [320, 180];

const tell = (message: FindMessage) => postMessage(message);
let work: ((times: number[]) => Promise<void>) | undefined;

onmessage = async ({ data }: MessageEvent<FindRequest>) => {
  try {
    if ("times" in data) return await work!(data.times);
    work = await prepare(data.recording);
    tell({ ready: true });
  } catch (error) {
    tell({ failed: error instanceof Error ? error.message : String(error) });
  }
};

async function prepare(recording: LocalRecording) {
  const input = new Input({ source: new BlobSource(await getFile(recording, "screen")), formats: ALL_FORMATS });
  const [track, read] = await Promise.all([input.getPrimaryVideoTrack(), loadFlinch()]);
  if (!track) throw new Error("There's no picture in this recording");
  const sink = new VideoSampleSink(track);
  const [width, height] = [await track.getDisplayWidth(), await track.getDisplayHeight()];
  const paper = new OffscreenCanvas(width, height).getContext("2d", { willReadFrequently: true, alpha: false })!;
  const small = new OffscreenCanvas(SMALL_WIDE, SMALL_HIGH).getContext("2d", { willReadFrequently: true, alpha: false })!;

  const edits = editsOf(recording);
  let last: { picture: Uint8ClampedArray; reading: Reading } | undefined;
  return async (times: number[]) => {
    const seen: Seen[] = [];
    let skipped = 0;
    let index = 0;
    // While it's frozen, the picture people see is an earlier one.
    for await (const sample of sink.samplesAtTimestamps(times.map((time) => pictureTime(edits, time)))) {
      const time = times[index++];
      if (sample) {
        sample.draw(paper, 0, 0, width, height);
        sample.close();
        small.drawImage(paper.canvas, 0, 0, SMALL_WIDE, SMALL_HIGH);
        const now = small.getImageData(0, 0, SMALL_WIDE, SMALL_HIGH).data;
        // Compared with the last picture that was read, so slow changes add up.
        const changed = last ? changes(last.picture, now) : Infinity;
        // Only the pointer moved, most likely. It isn't counted as seen, so whatever is read
        // next is hidden from before this look on.
        if (changed && changed <= POINTER && seen.length && skipped < MOST_SKIPPED && time !== times.at(-1)) {
          skipped++;
          tell({ looked: 1 });
          continue;
        }
        skipped = 0;
        const same = !changed;
        if (!same) last = { picture: now, reading: await read(paper.canvas) };
        if (same && seen.length) seen[seen.length - 1].until = time;
        else seen.push({ ...last!.reading, from: time, until: time });
      }
      tell({ looked: 1 });
    }
    tell({ seen, width, height });
  };
}

function changes(a: Uint8ClampedArray, b: Uint8ClampedArray) {
  let count = 0;
  for (let at = 0; at < a.length; at += 4) {
    const apart = Math.max(Math.abs(a[at] - b[at]), Math.abs(a[at + 1] - b[at + 1]), Math.abs(a[at + 2] - b[at + 2]));
    if (apart > SAME) count++;
  }
  return count;
}
