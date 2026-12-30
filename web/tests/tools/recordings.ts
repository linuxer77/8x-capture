import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Page } from "@playwright/test";

/** A real video with sound, made with FFmpeg. */
export function makeVideo(seconds: number, megabits: number, size = "1280x720") {
  const folder = mkdtempSync(join(tmpdir(), "capture-video-"));
  const file = join(folder, "video.mp4");
  try {
    execFileSync("ffmpeg", [
      ...["-v", "error", "-f", "lavfi", "-i", `testsrc2=s=${size}:r=30,noise=alls=40:allf=t`],
      ...["-f", "lavfi", "-i", "sine=f=440:r=48000", "-t", `${seconds}`],
      ...["-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", "-g", "90", "-bf", "0"],
      ...["-b:v", `${megabits}M`, "-minrate", `${megabits}M`, "-maxrate", `${megabits}M`, "-bufsize", "4M"],
      ...["-c:a", "libopus", "-b:a", "96k", file],
    ]);
    return readFileSync(file);
  } finally {
    rmSync(folder, { recursive: true });
  }
}

/** Puts a finished recording in the browser, as if it had been made there. */
export async function addRecording(page: Page, video: Buffer, durationMs: number) {
  await page.goto("/library");
  // By then the page has set its storage up.
  await page.getByRole("heading", { level: 1 }).waitFor();
  await page.route("**/test-video.mp4", (route) => route.fulfill({ body: video, contentType: "video/mp4" }));
  return page.evaluate(async (durationMs) => {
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
        ...{ hasMic: false, hasCamera: false, cameraDelayMs: 0, codec: "h264" },
      });
    });
    database.close();
    return id;
  }, durationMs);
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
