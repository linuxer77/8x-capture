import {
  ALL_FORMATS,
  type AudioSample,
  BlobSource,
  BufferTarget,
  Conversion,
  Input,
  Output,
  Quality,
  UrlSource,
  WebMOutputFormat,
} from "mediabunny";

export type SoundMessage = { share: number } | { done: ArrayBuffer | null } | { failed: string };

/** About -50 dB. A quiet voice is well above it, the hum of an empty room below. */
const QUIET = 0.003;
const tell = (message: SoundMessage, move: Transferable[] = []) => postMessage(message, { transfer: move });

onmessage = async ({ data }: MessageEvent<string | Blob>) => {
  try {
    const sound = await takeSound(data);
    tell({ done: sound }, sound ? [sound] : []);
  } catch (error) {
    tell({ failed: String(error) });
  }
};

/** The sound of a shared video as a small file, or null if there's nothing to hear. */
async function takeSound(video: string | Blob) {
  const source =
    typeof video === "string"
      ? new UrlSource(video, { getRetryDelay: (before) => (before < 3 ? 1 : null) })
      : new BlobSource(video);
  using input = new Input({ source, formats: ALL_FORMATS });
  if (!(await input.getPrimaryAudioTrack())) return null;
  let loudest = 0;
  const target = new BufferTarget();
  const conversion = await Conversion.init({
    input,
    output: new Output({ format: new WebMOutputFormat(), target }),
    video: { discard: true },
    audio: {
      codec: "opus",
      quality: new Quality({ bitrate: 32_000 }),
      numberOfChannels: 1,
      forceTranscode: true,
      process(sample) {
        loudest = Math.max(loudest, loudness(sample));
        return sample;
      },
    },
  });
  let told = 0;
  conversion.onProgress = (share) => {
    if (performance.now() - told < 100) return;
    told = performance.now();
    tell({ share });
  };
  await conversion.execute();
  return loudest > QUIET ? target.buffer : null;
}

function loudness(sample: AudioSample) {
  const samples = new Float32Array(sample.numberOfFrames);
  sample.copyTo(samples, { planeIndex: 0, format: "f32-planar" });
  return Math.sqrt(samples.reduce((sum, value) => sum + value * value, 0) / samples.length);
}
