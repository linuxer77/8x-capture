// Records for a long time with our tab in the background, then checks length and sync.
// node tests/tools/long-recording.mjs <minutes> <tab|mic> <new empty folder>
// It speaks to Chrome directly, because Playwright makes every tab think it's in front.
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const [minutes, mode, folder] = [Number(process.argv[2]), process.argv[3], process.argv[4]];
const site = process.env.BASE_URL ?? "http://localhost:3000";
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
mkdirSync(folder, { recursive: true });

const chrome = spawn("google-chrome-stable", [
  "--headless=new", "--remote-debugging-port=0", `--user-data-dir=${join(folder, "profile")}`,
  "--no-first-run", "--no-default-browser-check", "--window-size=1280,720",
  "--auto-select-tab-capture-source-by-title=Something to record",
  "--autoplay-policy=no-user-gesture-required", "--use-fake-device-for-media-stream", "about:blank",
], { stdio: ["ignore", "ignore", "pipe"] });
const address = await new Promise((resolve) => {
  let text = "";
  chrome.stderr.on("data", (data) => (text += data) && /ws:\/\/\S+/.test(text) && resolve(text.match(/ws:\/\/\S+/)[0]));
});
const socket = new WebSocket(address);
await new Promise((resolve) => (socket.onopen = resolve));
let last = 0;
const waiting = new Map();
socket.onmessage = ({ data }) => {
  const message = JSON.parse(data);
  waiting.get(message.id)?.(message);
};
const send = (method, params = {}, sessionId) =>
  new Promise((resolve, reject) => {
    waiting.set(++last, ({ result, error }) => (error ? reject(new Error(error.message)) : resolve(result)));
    socket.send(JSON.stringify({ id: last, method, params, sessionId }));
  });
async function tab(url) {
  const { targetId } = await send("Target.createTarget", { url });
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  const run = async (expression) => {
    const { result, exceptionDetails } = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true, userGesture: true }, sessionId);
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  };
  return { targetId, run };
}

// A white flash and a beep at the start of every second, from one clock.
const source = await tab("data:text/html," + encodeURIComponent(`<title>Something to record</title><body style="background:#000"><script>
  const sound = new AudioContext(), tone = new OscillatorNode(sound, { frequency: 1000 }), level = new GainNode(sound, { gain: 0 });
  tone.connect(level).connect(sound.destination); tone.start();
  let next = 1;
  setInterval(() => { while (next < sound.currentTime + 3) { level.gain.setValueAtTime(.5, next); level.gain.setValueAtTime(0, next + .1); next++; } }, 500);
  // Flash when the beep is really heard, not when it's scheduled: sound output can lag by a third of a second.
  (function draw() {
    const { contextTime, performanceTime } = sound.getOutputTimestamp();
    const heard = contextTime + (performance.now() - performanceTime) / 1000;
    document.body.style.background = heard > .5 && heard % 1 < .1 ? "#fff" : "#000";
    requestAnimationFrame(draw);
  })();
</script>`));
await send("Browser.grantPermissions", { origin: site, permissions: mode === "mic" ? ["audioCapture", "videoCapture"] : [] });
const app = await tab(`${site}/record`);
const until = async (expression, seconds = 30) => {
  for (let tries = 0; tries < seconds * 4; tries++) {
    if (await app.run(expression)) return;
    await wait(250);
  }
  throw new Error(`Never happened: ${expression}`);
};
const button = (name) => `[...document.querySelectorAll("button")].find((b) => b.checkVisibility() && b.textContent.trim() === "${name}")`;
await until(`!!${button("Choose what to record")}`);
if (mode === "mic") {
  await app.run(`localStorage.setItem("camera", "any"); localStorage.setItem("share-when-done", "no"); location.reload()`);
  await wait(3000);
  await until(`!!document.querySelector("video")?.videoWidth`);
}
await app.run(`${button("Choose what to record")}.click()`);
await until(`!!document.querySelector("[role=timer]")`);
const startedAt = Date.now();
await send("Target.activateTarget", { targetId: source.targetId });
await wait(minutes * 30_000);
console.log(mode, "our tab is", await app.run("document.visibilityState"), "and its title is", await app.run("document.title"));
await wait(minutes * 30_000);
await app.run(`${button("Stop")}.click()`);
const real = (Date.now() - startedAt) / 1000;
await send("Target.activateTarget", { targetId: app.targetId });
const stopped = Date.now();
await until(`!!document.querySelector("section video")`, 180);
console.log(mode, "opened", ((Date.now() - stopped) / 1000).toFixed(1), "s after Stop");
await send("Browser.close");
await wait(1500);

// The finished files, straight from the browser's private folder for this site.
const store = join(folder, "profile", "Default", "File System");
const videos = readdirSync(store, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => join(entry.parentPath, entry.name))
  .filter((path) => readFileSync(path).subarray(4, 8).toString() === "ftyp");
let screen;
for (const file of videos) {
  const streams = String(execFileSync("ffprobe", ["-v", "error", "-show_entries", "stream=codec_type,duration,nb_frames", "-of", "csv=p=0", file]));
  if (streams.includes("audio")) screen = file;
  console.log(mode, streams.includes("audio") ? "screen" : "camera", `real time ${real.toFixed(2)} s:`, streams.trim().replaceAll("\n", " | "));
}

// When each beep and each flash starts in the finished file.
const starts = (filter, input, pattern) => {
  const result = execFileSync("sh", ["-c", `nice ffmpeg -hide_banner -nostats -i "$0" ${filter} -f null - 2>&1`, input], { maxBuffer: 1e9 });
  return [...String(result).matchAll(pattern)].map(([, time]) => Number(time));
};
const beeps = starts("-vn -af silencedetect=noise=-30dB:d=0.3", screen, /silence_end: ([\d.]+)/g);
if (mode === "tab") {
  const flashes = starts("-an -vf scale=16:16,blackdetect=d=0.2:pix_th=0.3", screen, /black_end:([\d.]+)/g);
  const gaps = beeps.flatMap((beep) => {
    const flash = flashes.find((time) => Math.abs(time - beep) < 0.4);
    return flash === undefined ? [] : [[beep, Math.round((beep - flash) * 1000)]];
  });
  const middle = (list) => list.map(([, gap]) => gap).sort((a, b) => a - b)[Math.floor(list.length / 2)];
  console.log("sound minus picture, ms: first 20 s", middle(gaps.slice(0, 20)), "| last 20 s", middle(gaps.slice(-20)),
    "| worst", Math.max(...gaps.map(([, gap]) => Math.abs(gap))), `| ${gaps.length} pairs, ${beeps.length} beeps, ${flashes.length} flashes`);
} else {
  const steps = beeps.slice(1).map((beep, index) => beep - beeps[index]);
  console.log(`mic: ${beeps.length} beeps, from ${beeps[0]} to ${beeps.at(-1)} s, longest gap ${Math.max(...steps).toFixed(3)} s`);
}
