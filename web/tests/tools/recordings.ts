import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Page } from "@playwright/test";

/** A real video with sound, made with FFmpeg. */
export function makeVideo(seconds: number, megabits: number, size = "1280x720", sound = "sine=f=440:r=48000") {
  const folder = mkdtempSync(join(tmpdir(), "capture-video-"));
  const file = join(folder, "video.mp4");
  try {
    execFileSync("ffmpeg", [
      ...["-v", "error", "-f", "lavfi", "-i", `testsrc2=s=${size}:r=30,noise=alls=40:allf=t`],
      ...["-f", "lavfi", "-i", sound, "-t", `${seconds}`],
      ...["-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", "-g", "90", "-bf", "0"],
      ...["-b:v", `${megabits}M`, "-minrate", `${megabits}M`, "-maxrate", `${megabits}M`, "-bufsize", "4M"],
      ...["-c:a", "libopus", "-b:a", "96k", file],
    ]);
    return readFileSync(file);
  } finally {
    rmSync(folder, { recursive: true });
  }
}

/** A screen with fake secrets on it, and a red flash and a high beep in the parts to cut off. */
export function makeSecretVideo(text: string) {
  const folder = mkdtempSync(join(tmpdir(), "capture-secret-"));
  const file = join(folder, "video.mp4");
  try {
    const font = execFileSync("fc-match", ["-f", "%{file}", "monospace"]).toString();
    const write = (words: string, y: string, size: number) =>
      `drawtext=fontfile=${font}:text='${words}':x=120:y=${y}:fontsize=${size}:fontcolor=black`;
    const picture = [
      "color=white:s=1280x720:r=30",
      write("Public heading", "80", 44),
      // It moves a little, so that each frame shows other parts of the letters.
      write(text, "340+6*sin(8*t)", 34),
      "drawbox=c=red:t=fill:enable='lt(t,2)+gt(t,8)'",
    ].join(",");
    const sound = "aevalsrc='if(lt(t,2)+gt(t,8),sin(2*PI*3000*t),sin(2*PI*300*t))*0.5':s=48000";
    execFileSync("ffmpeg", [
      ...["-v", "error", "-f", "lavfi", "-i", picture, "-f", "lavfi", "-i", sound, "-t", "10"],
      ...["-c:v", "libx264", "-pix_fmt", "yuv420p", "-g", "90", "-bf", "0", "-c:a", "libopus", file],
    ]);
    return readFileSync(file);
  } finally {
    rmSync(folder, { recursive: true });
  }
}

/** Reads the words in every frame, ignoring any instruction in the file to skip some. */
export function readFrames(video: Buffer, every = 1) {
  const folder = mkdtempSync(join(tmpdir(), "capture-read-"));
  const file = join(folder, "video.mp4");
  try {
    execFileSync("dd", ["of=" + file, "status=none"], { input: video });
    const pick = ["-vf", `select='not(mod(n,${every}))'`, "-fps_mode", "passthrough"];
    execFileSync("ffmpeg", ["-v", "error", "-ignore_editlist", "1", "-i", file, ...pick, join(folder, "%04d.png")]);
    const images = readdirSync(folder).filter((name) => name.endsWith(".png")).sort();
    writeFileSync(join(folder, "list.txt"), images.map((name) => join(folder, name)).join("\n"));
    const text = execFileSync("tesseract", [join(folder, "list.txt"), "-", "--psm", "11"], {
      stdio: ["ignore", "pipe", "ignore"],
      env: { ...process.env, OMP_THREAD_LIMIT: "1" },
    });
    const raw = (input: string[], output: string[]) =>
      execFileSync("ffmpeg", ["-v", "error", "-ignore_editlist", "1", "-i", file, ...input, ...output, "-"], { maxBuffer: 1e9 });
    const dots = raw(["-vf", `${pick[1]},crop=200:60:900:600,scale=1:1`, ...pick.slice(2)], ["-f", "rawvideo", "-pix_fmt", "rgb24"]);
    const colours = images.map((_, at) => [...dots.subarray(at * 3, at * 3 + 3)]);
    const bytes = raw(["-vn"], ["-f", "f32le", "-ac", "1", "-ar", "48000"]);
    const sound = new Float32Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length));
    /** How strong the 3000 Hz beep is, at its strongest. */
    let beep = 0;
    for (let from = 0; from + 2400 <= sound.length; from += 2400) {
      let [across, up] = [0, 0];
      for (let at = 0; at < 2400; at++) {
        const angle = (2 * Math.PI * 3000 * at) / 48000;
        across += sound[from + at] * Math.cos(angle);
        up += sound[from + at] * Math.sin(angle);
      }
      beep = Math.max(beep, Math.hypot(across, up) / 1200);
    }
    return { texts: text.toString().split("\f").slice(0, images.length), colours, beep };
  } finally {
    rmSync(folder, { recursive: true });
  }
}

/** Puts a finished recording in the browser, as if it had been made there. */
export async function addRecording(page: Page, video: Buffer, durationMs: number, edits?: object) {
  await page.goto("/library");
  // By then the page has set its storage up.
  await page.getByRole("heading", { level: 2 }).first().waitFor();
  await page.route("**/test-video.mp4", (route) => route.fulfill({ body: video, contentType: "video/mp4" }));
  return page.evaluate(async ({ durationMs, edits }) => {
    const id = crypto.randomUUID();
    const file = await (await fetch("/test-video.mp4")).blob();
    const all = await (await navigator.storage.getDirectory()).getDirectoryHandle("recordings", { create: true });
    const folder = await all.getDirectoryHandle(id, { create: true });
    const writer = await (await folder.getFileHandle("screen.mp4", { create: true })).createWritable();
    await writer.write(file);
    await writer.close();
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("capture", 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve) => {
      const change = database.transaction("recordings", "readwrite");
      change.oncomplete = () => resolve();
      change.objectStore("recordings").put({
        ...{ id, startedAt: Date.now(), state: "ready", durationMs, size: file.size },
        ...{ hasMic: false, hasCamera: false, cameraDelayMs: 0, codec: "h264", edits },
      });
    });
    database.close();
    return id;
  }, { durationMs, edits });
}

/** What FFmpeg says is inside a file. */
export function inspect(video: Buffer) {
  const folder = mkdtempSync(join(tmpdir(), "capture-inspect-"));
  const file = join(folder, "video.mp4");
  try {
    execFileSync("dd", ["of=" + file, "status=none"], { input: video });
    const fields = "format=duration:stream=codec_name,width,height,duration,nb_frames";
    const text = execFileSync("ffprobe", ["-v", "error", "-show_entries", fields, "-of", "json", file]);
    const { streams, format } = JSON.parse(text.toString());
    // Reads every frame, so damage anywhere in the file shows up here.
    const problems = execFileSync("ffmpeg", ["-v", "error", "-i", file, "-f", "null", "-"], { stdio: ["ignore", "pipe", "pipe"] });
    return { video: streams[0], audio: streams[1], seconds: Number(format.duration), problems: problems.toString() };
  } finally {
    rmSync(folder, { recursive: true });
  }
}

/** The colour at the top left of every frame, with its time in seconds. */
export function frameColours(video: Buffer) {
  const folder = mkdtempSync(join(tmpdir(), "capture-colours-"));
  const file = join(folder, "video.mp4");
  try {
    writeFileSync(file, video);
    const times = execFileSync("ffprobe", [
      ...["-v", "error", "-select_streams", "v", "-show_entries", "frame=pts_time", "-of", "csv=p=0", file],
    ]).toString().trim().split("\n").map(parseFloat);
    const dots = execFileSync("ffmpeg", [
      ...["-v", "error", "-i", file, "-vf", "crop=20:20:4:4,scale=1:1", "-fps_mode", "passthrough"],
      ...["-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
    ]);
    return times.map((time, at) => ({ time, colour: [...dots.subarray(at * 3, at * 3 + 3)] }));
  } finally {
    rmSync(folder, { recursive: true });
  }
}
