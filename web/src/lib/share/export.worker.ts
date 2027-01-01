import {
  ALL_FORMATS,
  AudioSampleSink,
  AudioSampleSource,
  BlobSource,
  CanvasSource,
  canEncodeAudio,
  EncodedPacketSink,
  EncodedVideoPacketSource,
  Input,
  type InputVideoTrack,
  Mp4OutputFormat,
  Output,
  Quality,
  StreamTarget,
  type VideoSample,
  VideoSampleSink,
} from "mediabunny";
import { type Edits, editsOf, fingerprint, isTrimmed, pictureTime } from "../edits";
import { drawingsAt, makePainter, masksAt, outputSize } from "../paint";
import { type Exported, getFile, type LocalRecording, openShared } from "../recorder/store";

export type ExportMessage = { share: number } | { done: Exported } | { failed: string; name: string };

const FRAME = 1 / 30;
/** A still picture is repeated this often, so that seeking stays exact. */
const LONGEST_FRAME = 1;

const tell = (message: ExportMessage) => postMessage(message);

onmessage = async ({ data }: MessageEvent<LocalRecording>) => {
  try {
    tell({ done: await exportVideo(data) });
  } catch (error) {
    const { message, name } = error instanceof Error ? error : new Error(String(error));
    tell({ failed: message, name });
  }
};

/** Makes the copy that gets uploaded: H.264 and AAC in an MP4, which plays everywhere. */
async function exportVideo(recording: LocalRecording): Promise<Exported> {
  using screen = await open(recording, "screen");
  const edits = editsOf(recording);
  using camera =
    recording.hasCamera && edits.camera.shown ? await open(recording, "camera") : undefined;
  const video = await screen.getPrimaryVideoTrack();
  const face = (await camera?.getPrimaryVideoTrack()) ?? undefined;
  if (!video) throw new Error("There's no picture in this recording");
  const audio = await screen.getPrimaryAudioTrack();
  const whole = await screen.computeDuration();
  const made = fingerprint(edits);
  const trimmed = isTrimmed(edits, recording.durationMs / 1000);
  // The file can be a little longer than the time that was counted. What was hidden
  // or frozen until the end is held through that too.
  const counted = recording.durationMs / 1000;
  for (const item of [...edits.masks, ...edits.freezes]) if (item.end >= counted - 0.001) item.end = whole + 1;
  if (!trimmed) edits.end = whole;
  edits.end = Math.min(edits.end, whole);
  const duration = edits.end - edits.start;

  const handle = await openShared(recording.id, "export.mp4");
  const output = new Output({
    // The index goes first, so that a video can start before it has all arrived.
    format: new Mp4OutputFormat({ fastStart: "reserve" }),
    target: new StreamTarget(await handle.createWritable(), { chunked: true }),
  });

  let sound: AudioSampleSource | undefined;
  try {
    // H.264 with no changes is copied as it is. Everything else is redrawn. A trim
    // has to be: copying it would leave the frames before the cut inside the file.
    const changed = [edits.masks, edits.drawings, edits.freezes].some(({ length }) => length);
    const plain = recording.codec === "h264" && !face && !trimmed && !changed;
    const picture = plain ? await copied(video) : await redrawn(video, face, recording, edits);
    output.addVideoTrack(picture.source, { maximumPacketCount: picture.most });

    if (audio) {
      if (!(await canEncodeAudio("aac"))) {
        (await import("@mediabunny/aac-encoder")).registerAacEncoder();
      }
      sound = new AudioSampleSource({ codec: "aac", quality: new Quality({ bitrate: 128_000 }) });
      // One packet is 1024 samples. The rest is room for small gaps.
      const packets = Math.ceil(((duration * (await audio.getSampleRate())) / 1024) * 1.34) + 100;
      output.addAudioTrack(sound, { maximumPacketCount: packets });
    }
    await output.start();

    const samples = audio && new AudioSampleSink(audio).samples(edits.start, edits.end);
    let next = await samples?.next();
    // Written in time order, so players never have to jump around in the file.
    const addSoundUntil = async (time: number) => {
      while (sound && next?.value && next.value.timestamp - edits.start <= time) {
        const sample = next.value;
        // Pieces that cross a cut are dropped whole: at most 20 ms of quiet, and
        // none of what was cut off.
        const inside =
          sample.timestamp >= edits.start && sample.timestamp + sample.duration <= edits.end + 0.001;
        if (inside || !trimmed) {
          sample.setTimestamp(sample.timestamp - edits.start);
          await sound.add(sample);
        }
        sample.close();
        next = await samples!.next();
      }
    };
    let told = 0;
    await picture.write(async (time) => {
      await addSoundUntil(time);
      if (performance.now() - told > 100) {
        told = performance.now();
        tell({ share: Math.min(1, time / duration) });
      }
    });
    await addSoundUntil(Infinity);
    await output.finalize();

    const file = await handle.getFile();
    const { width, height } = picture;
    const hasPoster = await makePoster(recording.id, file, duration).catch(() => false);
    return { size: file.size, width, height, durationMs: Math.round(duration * 1000), hasPoster, edits: made };
  } catch (error) {
    await output.cancel().catch(() => {});
    throw error;
  }
}

async function open(recording: LocalRecording, track: "screen" | "camera") {
  return new Input({ source: new BlobSource(await getFile(recording, track)), formats: ALL_FORMATS });
}

type Before = (time: number) => Promise<void>;

async function copied(video: InputVideoTrack) {
  const [codec, config, stats, width, height] = await Promise.all([
    video.getCodec(),
    video.getDecoderConfig(),
    video.computePacketStats(),
    video.getDisplayWidth(),
    video.getDisplayHeight(),
  ]);
  if (!codec || !config) throw new Error("The picture can't be read");
  const source = new EncodedVideoPacketSource(codec);
  return {
    source,
    width,
    height,
    most: stats.packetCount,
    async write(before: Before) {
      for await (const packet of new EncodedPacketSink(video).packets()) {
        await before(packet.timestamp);
        await source.add(packet, { decoderConfig: config });
      }
    },
  };
}

async function redrawn(
  video: InputVideoTrack,
  face: InputVideoTrack | undefined,
  recording: LocalRecording,
  edits: Edits,
) {
  const { width, height } = outputSize(await video.getDisplayWidth(), await video.getDisplayHeight());
  const canvas = new OffscreenCanvas(width, height);
  const paper = canvas.getContext("2d", { alpha: false })!;
  const paint = makePainter();
  const bitrate = Math.round(Math.max(1_500_000, 5_000_000 * ((width * height) / (1920 * 1080))));
  const source = new CanvasSource(canvas, { codec: "avc", quality: new Quality({ bitrate }) });
  const steps = Math.ceil((edits.end - edits.start) / FRAME - 0.001);

  return {
    source,
    width,
    height,
    most: steps + 1,
    async write(before: Before) {
      const delay = recording.cameraDelayMs / 1000;
      const screens = follow(video, pictureTime(edits, edits.start));
      const faces = face ? follow(face, Math.max(0, edits.start - delay)) : undefined;
      let last = -Infinity;
      let lastDrawn = "";
      for (let index = 0; index < steps; index++) {
        const time = index * FRAME;
        const original = edits.start + time;
        const screen = await screens.at(pictureTime(edits, original));
        const person = await faces?.at(original - delay);
        const drawn = [
          ...masksAt(edits, original).map(({ id }) => id),
          ...drawingsAt(edits.drawings, original).map(({ id, points }) => id + points.length),
        ].join();
        const same = !screen.changed && !person?.changed && drawn === lastDrawn;
        // The last one is always written, so the picture is as long as the sound.
        const wanted = !same || time - last >= LONGEST_FRAME || index === steps - 1;
        if (!screen.sample || !wanted) continue;
        await before(time);
        paint(
          paper,
          edits,
          original,
          screen.sample.toCanvasImageSource(),
          person?.sample && {
            source: person.sample.toCanvasImageSource(),
            width: person.sample.displayWidth,
            height: person.sample.displayHeight,
          },
        );
        await source.add(time, FRAME);
        last = time;
        lastDrawn = drawn;
      }
      screens.close();
      faces?.close();
    },
  };
}

/** Steps through a track, giving the frame that's on screen at each moment. */
function follow(track: InputVideoTrack, from: number) {
  const samples = new VideoSampleSink(track).samples(from);
  let shown: VideoSample | undefined;
  let next: IteratorResult<VideoSample, void> | undefined;
  return {
    async at(time: number) {
      next ??= await samples.next();
      let changed = false;
      while (next.value && next.value.timestamp <= time + 0.001) {
        shown?.close();
        shown = next.value;
        changed = true;
        next = await samples.next();
      }
      return { sample: shown, changed };
    },
    close() {
      shown?.close();
      next?.value?.close();
      void samples.return();
    },
  };
}

/** From the finished video, so it can't show anything the video doesn't. */
async function makePoster(id: string, file: File, duration: number) {
  using input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  const video = await input.getPrimaryVideoTrack();
  const sample = video && (await new VideoSampleSink(video).getSample(Math.min(1, duration / 2)));
  if (!sample) return false;
  const width = Math.min(1280, sample.displayWidth);
  const height = Math.round((width * sample.displayHeight) / sample.displayWidth);
  const canvas = new OffscreenCanvas(width, height);
  sample.draw(canvas.getContext("2d")!, 0, 0, width, height);
  sample.close();
  const image = await canvas.convertToBlob({ type: "image/jpeg", quality: 0.8 });
  const writer = await (await openShared(id, "poster.jpg")).createWritable();
  await writer.write(image);
  await writer.close();
  return image.size > 0 && image.size <= 1_000_000;
}
