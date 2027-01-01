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

/** Eight seconds without a sound: a checkout that fails after three, with the error in its console. */
export async function makeSilentBug(page: Page, size = { width: 1440, height: 810 }) {
  const folder = mkdtempSync(join(tmpdir(), "capture-bug-"));
  try {
    await page.setViewportSize(size);
    await page.setContent(BUG);
    await page.screenshot({ path: join(folder, "a.png") });
    await page.evaluate(() => document.body.classList.add("failed"));
    await page.screenshot({ path: join(folder, "b.png") });
    const line = page.locator("#error");
    const { x, width } = (await line.boundingBox())!;
    const error = { x, width, wide: size.width };
    await page.close();
    const still = (name: string, seconds: number) => ["-loop", "1", "-framerate", "30", "-t", `${seconds}`, "-i", join(folder, name)];
    const file = join(folder, "bug.mp4");
    execFileSync("ffmpeg", [
      ...["-v", "error", ...still("a.png", 3), ...still("b.png", 5), "-f", "lavfi", "-t", "8", "-i", "anullsrc=r=48000"],
      ...["-filter_complex", "[0][1]concat=n=2:v=1,format=yuv420p[v]", "-map", "[v]", "-map", "2:a"],
      ...["-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-g", "60", "-bf", "0", "-c:a", "libopus", file],
    ]);
    return { file: readFileSync(file), error };
  } finally {
    rmSync(folder, { recursive: true });
  }
}

const BUG = `<!doctype html><style>
  * { box-sizing: border-box; margin: 0 }
  body { background: #0e0f12; color: #ededf0; font: 500 17px Arial, sans-serif; height: 100vh; display: grid; grid-template-rows: 64px 1fr 236px }
  header { display: flex; align-items: center; gap: 34px; padding: 0 44px; border-bottom: 1px solid #26272c; color: #9a9aa3 }
  header b { color: #fff; font-size: 20px } header i { font-style: normal; color: #fff }
  main { display: grid; grid-template-columns: 1fr 430px; gap: 70px; padding: 40px 44px }
  h1 { font-size: 30px; margin-bottom: 22px } .row { display: flex; justify-content: space-between; padding: 17px 0; border-bottom: 1px solid #26272c }
  .row span:last-child { color: #c9c9d1 } aside { background: #17181c; border-radius: 14px; padding: 26px; align-self: start }
  button { width: 100%; height: 52px; margin-top: 22px; border: 0; border-radius: 10px; background: #fff; color: #000; font: 600 17px Arial }
  .bad { display: none; color: #ff8b85; margin-top: 16px } .failed .bad { display: block } .failed .total { color: #ff8b85 !important }
  .total::after { content: "$148.00" } .failed .total::after { content: "$NaN" }
  footer { background: #131417; border-top: 1px solid #2c2d33; padding: 16px 44px; font: 16px "DejaVu Sans Mono", monospace; line-height: 32px; color: #a9a9b2 }
  footer h2 { font: 600 15px Arial; color: #fff; margin-bottom: 6px } #lines { display: none } .failed #lines { display: block } #error { color: #ff8b85; white-space: pre }
</style><header><b>Harbor Goods</b><i>Shop</i><span>Orders</span><span>Customers</span><span>Settings</span></header>
<main><section><h1>Checkout</h1><div class=row><span>Canvas tote bag</span><span>$48.00</span></div><div class=row><span>Enamel mug, set of two</span><span>$36.00</span></div><div class=row><span>Wool blanket</span><span>$80.00</span></div><div class=row><span>Coupon WINTER10</span><span>-$16.00</span></div></section>
<aside><div class=row><span>Shipping</span><span>Free</span></div><div class=row><span>Total</span><span class=total></span></div><button>Place order</button><p class=bad>Your order couldn't be placed.</p></aside></main>
<footer><h2>Console</h2><div>GET /api/cart 200 in 41 ms</div><div id=lines><div>POST /api/coupons/WINTER10 200 in 63 ms</div><div><span id=error>TypeError: Cannot read properties of undefined</span></div><div>at applyCoupon (src/cart/total.ts:42:18)</div></div></footer>`;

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

/** How much of each picture is red ink, from 0 to 1. */
export function redness(video: Buffer, every = 1) {
  const folder = mkdtempSync(join(tmpdir(), "capture-red-"));
  const file = join(folder, "video.mp4");
  const [width, height] = [320, 180];
  try {
    writeFileSync(file, video);
    const pick = `select='not(mod(n,${every}))',scale=${width}:${height}`;
    const output = ["-fps_mode", "passthrough", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"];
    const raw = execFileSync("ffmpeg", ["-v", "error", "-ignore_editlist", "1", "-i", file, "-vf", pick, ...output], { maxBuffer: 1e9 });
    const size = width * height * 3;
    return Array.from({ length: raw.length / size }, (_, frame) => {
      let red = 0;
      for (let at = frame * size; at < (frame + 1) * size; at += 3) {
        if (raw[at] > 180 && raw[at + 1] < 140 && raw[at + 2] < 140) red++;
      }
      return red / (width * height);
    });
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
