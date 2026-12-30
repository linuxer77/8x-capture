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
  using camera = recording.hasCamera ? await open(recording, "camera") : undefined;
  const video = await screen.getPrimaryVideoTrack();
  const face = await camera?.getPrimaryVideoTrack();
  if (!video) throw new Error("There's no picture in this recording");
  const audio = await screen.getPrimaryAudioTrack();
  const duration = await screen.computeDuration();

  const handle = await openShared(recording.id, "export.mp4");
  const output = new Output({
    // The index goes first, so that a video can start before it has all arrived.
    format: new Mp4OutputFormat({ fastStart: "reserve" }),
    target: new StreamTarget(await handle.createWritable(), { chunked: true }),
  });

  let sound: AudioSampleSource | undefined;
  try {
    // H.264 with nothing to draw on it is copied as it is. Everything else is redrawn.
    const plain = recording.codec === "h264" && !face;
    const picture = plain ? await copied(video) : await redrawn(video, face, recording, duration);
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

    const samples = audio ? new AudioSampleSink(audio).samples() : undefined;
    let next = await samples?.next();
    // Written in time order, so players never have to jump around in the file.
    const addSoundUntil = async (time: number) => {
      while (sound && next?.value && next.value.timestamp <= time) {
        await sound.add(next.value);
        next.value.close();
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
    return { size: file.size, width, height, durationMs: Math.round(duration * 1000), hasPoster };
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
  face: InputVideoTrack | null | undefined,
  recording: LocalRecording,
  duration: number,
) {
  const [fullWidth, fullHeight] = [await video.getDisplayWidth(), await video.getDisplayHeight()];
  const scale = Math.min(1, 1920 / Math.max(fullWidth, fullHeight));
  const even = (side: number) => Math.max(16, 2 * Math.round((side * scale) / 2));
  const [width, height] = [even(fullWidth), even(fullHeight)];
  const canvas = new OffscreenCanvas(width, height);
  const paper = canvas.getContext("2d", { alpha: false })!;
  const bitrate = Math.round(Math.max(1_500_000, 5_000_000 * ((width * height) / (1920 * 1080))));
  const source = new CanvasSource(canvas, { codec: "avc", quality: new Quality({ bitrate }) });
  const most = Math.ceil(duration / FRAME) + 1;

  return {
    source,
    width,
    height,
    most,
    async write(before: Before) {
      const screens = follow(video);
      const faces = face ? follow(face) : undefined;
      let last = -Infinity;
      for (let index = 0; index * FRAME < duration; index++) {
        const time = index * FRAME;
        const screen = await screens.at(time);
        const person = await faces?.at(time - recording.cameraDelayMs / 1000);
        const same = !screen.changed && !person?.changed;
        if (!screen.sample || (same && time - last < LONGEST_FRAME)) continue;
        await before(time);
        screen.sample.draw(paper, 0, 0, width, height);
        if (person?.sample) drawFace(paper, person.sample, width, height);
        await source.add(time, FRAME);
        last = time;
      }
      screens.close();
      faces?.close();
    },
  };
}

/** The same place and size as in the player. */
function drawFace(
  paper: OffscreenCanvasRenderingContext2D,
  face: VideoSample,
  width: number,
  height: number,
) {
  const size = width * 0.16;
  const x = width * 0.025;
  const y = height * 0.96 - size;
  const side = Math.min(face.displayWidth, face.displayHeight);
  paper.save();
  paper.beginPath();
  paper.arc(x + size / 2, y + size / 2, size / 2, 0, 2 * Math.PI);
  paper.clip();
  const [left, top] = [(face.displayWidth - side) / 2, (face.displayHeight - side) / 2];
  face.draw(paper, left, top, side, side, x, y, size, size);
  paper.restore();
}

/** Steps through a track, giving the frame that's on screen at each moment. */
function follow(track: InputVideoTrack) {
  const samples = new VideoSampleSink(track).samples();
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
