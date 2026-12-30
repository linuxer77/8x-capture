// Makes the landing page's demo by using the app: records an invented app, hides
// its private parts, shares it, and collects what people see at each step.
//   SITE=http://localhost:3100 OUT=/tmp/demo node make.mjs
// It needs a running site with both AI services on, and FFmpeg.
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";

const { chromium, expect } = createRequire(new URL("../../web/", import.meta.url))("@playwright/test");
const { SITE = "http://localhost:3100", OUT = "." } = process.env;
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({
  channel: "chrome",
  args: ["--auto-select-tab-capture-source-by-title=Harbor customers", "--allow-file-access-from-files"],
});
const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 });
context.setDefaultTimeout(60_000);
const shot = (target, name, options) => target.screenshot({ path: `${OUT}/${name}.png`, ...options });

const harbor = await context.newPage();
await harbor.goto(new URL("harbor.html", import.meta.url).href);
await harbor.locator("body[data-ready]").waitFor();

// The narration goes in where a microphone would.
const page = await context.newPage();
await page.addInitScript((sound) => {
  navigator.mediaDevices.getUserMedia = async () => {
    const audio = new AudioContext();
    const mic = audio.createMediaStreamDestination();
    const source = new AudioBufferSourceNode(audio, {
      buffer: await audio.decodeAudioData(await (await fetch(sound)).arrayBuffer()),
    });
    source.connect(mic);
    window.speak = () => source.start();
    return mic.stream;
  };
}, `data:audio/wav;base64,${readFileSync(new URL("voice.wav", import.meta.url)).toString("base64")}`);
await page.goto(`${SITE}/record`);
await page.getByRole("switch", { name: /Share when I stop/ }).click();
await page.getByRole("button", { name: "Turn on microphone" }).click();
await expect.poll(() => page.evaluate(() => typeof window.speak)).toBe("function");
const opening = context.waitForEvent("page");
await page.getByRole("button", { name: "Choose what to record" }).click();
const controls = await opening;
await controls.setViewportSize({ width: 366, height: 52 });
await controls.getByRole("button", { name: "Pause" }).waitFor();
await Promise.all([harbor.evaluate(() => window.start()), page.evaluate(() => window.speak())]);
await harbor.waitForTimeout(14_100);
await controls.getByRole("button", { name: "Bug" }).click();
await controls.getByText(/^Saved/).waitFor();
const saved = Date.now();
// Point at the message with an arrow, then put the arrow away again.
await controls.getByRole("button", { name: "Draw" }).click();
await controls.getByRole("button", { name: "Arrow" }).click();
await controls.setViewportSize({ width: 800, height: 502 });
const paper = await controls.locator("canvas").boundingBox();
const at = (x, y) => [paper.x + x * paper.width, paper.y + y * paper.height];
await controls.mouse.move(...at(0.5, 0.56));
await controls.mouse.down();
await controls.mouse.move(...at(0.68, 0.72), { steps: 8 });
await controls.mouse.up();
await controls.mouse.move(0, 0);
await shot(controls, "record");
await controls.getByRole("button", { name: "Finish drawing" }).click();
await harbor.waitForTimeout(6_700 - (Date.now() - saved));
await controls.getByRole("button", { name: "Stop" }).click();
await page.waitForURL(/\/edit\//);
const picture = page.getByRole("img", { name: "The video with your changes" });
await picture.waitFor();

// The original, for the page's own demo, where visitors hide things themselves.
const original = await page.evaluate(async () => {
  const id = location.pathname.split("/").pop();
  const folder = await (await (await navigator.storage.getDirectory()).getDirectoryHandle("recordings")).getDirectoryHandle(id);
  for await (const [name, handle] of folder) {
    if (!name.startsWith("screen")) continue;
    const bytes = new Uint8Array(await (await handle.getFile()).arrayBuffer());
    let text = "";
    for (let at = 0; at < bytes.length; at += 32768) text += String.fromCharCode(...bytes.subarray(at, at + 32768));
    return btoa(text);
  }
});
writeFileSync(`${OUT}/original.webm`, Buffer.from(original, "base64"));
const bug = await page.evaluate(
  () =>
    new Promise((resolve) => {
      indexedDB.open("capture", 1).onsuccess = ({ target }) => {
        target.result.transaction("recordings").objectStore("recordings").getAll().onsuccess = (found) =>
          resolve(found.target.result[0].edits.bookmarks[0].at);
      };
    }),
);
const encode = (input, output, extra) =>
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", input, "-an", "-c:v", "libx264", "-preset", "veryslow", ...extra, "-pix_fmt", "yuv420p", "-movflags", "+faststart", output]);
encode(`${OUT}/original.webm`, `${OUT}/demo.mp4`, ["-vf", "fps=30,scale=1600:-2:flags=lanczos", "-crf", "24", "-g", "60"]);

// Hide the email column and the key, by hand.
await page.setViewportSize({ width: 1440, height: 900 });
await page.getByRole("slider", { name: "Position" }).focus();
await page.keyboard.press("End");
const hidden = [{ x: 0.462, y: 0.332, w: 0.215, h: 0.578 }, { x: 0.622, y: 0.128, w: 0.196, h: 0.066 }];
for (const [index, area] of hidden.entries()) {
  await page.getByRole("button", { name: "Hide", exact: true }).click();
  const box = page.getByRole("button", { name: new RegExp(`^Hide ${index + 1}\\. Move`) });
  await box.waitFor();
  const view = await picture.boundingBox();
  const goal = { x: view.x + area.x * view.width, y: view.y + area.y * view.height, w: area.w * view.width, h: area.h * view.height };
  const drag = async (from, to) => {
    await page.mouse.move(...from);
    await page.mouse.down();
    await page.mouse.move(...to, { steps: 6 });
    await page.mouse.up();
  };
  let now = await box.boundingBox();
  // Its bottom right corner first, while there's room, then the whole box.
  await drag([now.x + now.width, now.y + now.height], [now.x + goal.w, now.y + goal.h]);
  now = await box.boundingBox();
  await drag([now.x + now.width / 2, now.y + now.height / 2], [goal.x + now.width / 2, goal.y + now.height / 2]);
}
await shot(page, "edit");

const email = `demo-${randomUUID()}@example.com`;
await page.evaluate(
  (body) => fetch("/api/v1/auth/signup", { method: "POST", headers: { "content-type": "application/json" }, body }),
  JSON.stringify({ name: "Priya", email, password: randomUUID() }),
);
await page.reload();
await page.getByLabel("Title").fill("Export gives an empty file");
await page.getByRole("button", { name: "Share", exact: true }).click();
await page.getByText("Your video is ready").waitFor();
const path = await page.getByRole("link", { name: "Open" }).getAttribute("href");
await page.goto(SITE + path);

// Someone answers from a phone, without an account.
const phone = await browser.newContext({ viewport: { width: 390, height: 1010 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });
const sam = await phone.newPage();
await sam.goto(`${SITE}${path}?t=${Math.ceil(bug)}`);
await sam.getByRole("tab", { name: /Comments/ }).click();
await sam.getByLabel("Your name").fill("Sam");
await sam.getByRole("textbox", { name: /^Comment at/ }).fill("Same here, on every plan. The file only has the header row.");
await sam.getByRole("button", { name: "Comment", exact: true }).click();
await sam.getByRole("button", { name: "Looking" }).click();
await sam.getByRole("button", { name: /^Delete reaction by Sam/ }).waitFor();
await sam.waitForTimeout(1500);
await shot(sam, "phone");

await page.getByRole("tab", { name: "Transcript" }).click();
await page.getByRole("button", { name: "Make a transcript" }).click();
await page.getByRole("button", { name: /customers page/i }).waitFor();
await shot(page, "transcript");
await page.getByRole("tab", { name: "Handoff" }).click();
await page.getByRole("button", { name: "Create a plan" }).click();
await page.getByRole("button", { name: "Send and create plan" }).click();
await page.getByRole("button", { name: "Copy as Markdown" }).waitFor({ timeout: 90_000 });
await page.mouse.move(0, 0);
await sam.goto(SITE + path);
await sam.getByRole("tab", { name: "Handoff" }).click();
for (const [on, name] of [[page, "plan"], [sam, "phone-plan"]]) {
  // From the goal to the last of the checks.
  const panel = await on.getByRole("tabpanel").boundingBox();
  const end = await on.getByRole("heading", { name: "Open questions" }).boundingBox();
  const width = Math.min(panel.width, 720);
  await shot(on, name, { fullPage: true, clip: { x: panel.x, y: panel.y + (await on.evaluate(() => scrollY)), width, height: end.y - panel.y - 12 } });
}

// The same moment in the original and in the file people get.
const { url } = await (await page.request.get(`${SITE}/api/v1/share/${path.slice(3)}`)).json();
writeFileSync(`${OUT}/shared.mp4`, await (await page.request.get(url)).body());
for (const [file, name] of [["original.webm", "before"], ["shared.mp4", "after"]]) {
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", `${OUT}/${file}`, "-vf", "select='gte(t,17)',scale=1600:-2:flags=lanczos", "-frames:v", "1", `${OUT}/${name}.png`]);
}
console.log(JSON.stringify({ bug, path }));
await browser.close();
