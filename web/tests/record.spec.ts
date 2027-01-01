import { readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { somethingToRecord } from "./tools/chrome";
import { inspect, readFrames, redness } from "./tools/recordings";
import { signUp } from "./tools/share";
import { openSidebar } from "./tools/sidebar";

test.use({
  launchOptions: {
    args: [
      "--auto-select-tab-capture-source-by-title=Something to record",
      "--use-fake-device-for-media-stream",
    ],
  },
});
test.skip(({ isMobile }) => isMobile, "Phones can't record.");

const choose = (page: Page) => page.getByRole("button", { name: "Choose what to record" });
const video = (page: Page) => page.getByRole("region", { name: "Video" }).locator("video").first();
const length = (page: Page) => video(page).evaluate((element: HTMLVideoElement) => element.duration);

async function open(page: Page, allow: ("microphone" | "camera")[] = []) {
  const problems: string[] = [];
  page.on("console", (message) => message.type() === "error" && problems.push(message.text()));
  page.on("pageerror", (error) => problems.push(error.message));
  // An empty list would block everything, instead of leaving it unasked.
  if (allow.length) await page.context().grantPermissions(allow);
  const source = await page.context().newPage();
  await somethingToRecord(source);
  await page.goto("/record");
  await expect(choose(page)).toBeVisible();
  return { source, problems };
}

test("record, pause, stop, watch and delete", async ({ page }, info) => {
  const { problems } = await open(page, ["microphone", "camera"]);
  await expect(page.getByRole("combobox", { name: "Microphone" })).toContainText("Fake");
  // Allowed before, but it never starts by itself.
  await expect(page.getByLabel("Your camera")).toHaveCount(0);
  await page.getByRole("button", { name: "Turn on camera" }).click();
  await expect(page.getByLabel("Your camera")).toBeVisible();

  const floating = page.context().waitForEvent("page");
  await choose(page).click();
  const controls = await floating;
  await expect(page.getByRole("timer")).toHaveText("00:02", { timeout: 10_000 });
  await expect(page).toHaveTitle(/● Recording 00:0/);
  await expect(controls.locator("video")).toHaveCount(0);
  await controls.setViewportSize({ width: 416, height: 52 });
  // Everything is in it, on one line.
  for (const button of await controls.getByRole("button").all()) {
    const box = (await button.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(416);
    expect(box.y + box.height).toBeLessThanOrEqual(52);
  }
  await info.attach("page", { body: await page.screenshot(), contentType: "image/png" });
  await info.attach("mini", { body: await controls.screenshot(), contentType: "image/png" });

  await controls.getByRole("button", { name: "Pause" }).click();
  await expect(page).toHaveTitle(/Paused/);
  const paused = await page.getByRole("timer").textContent();
  await page.waitForTimeout(3000);
  await expect(page.getByRole("timer")).toHaveText(paused!);
  await controls.getByRole("button", { name: "Resume" }).click();
  await expect(page.getByRole("timer")).toHaveText("00:04");
  await controls.getByRole("button", { name: "Stop" }).click();

  await expect(page).toHaveURL(/\/edit\//);
  await expect(page.getByRole("button", { name: /^Camera\. Move/ })).toBeVisible();
  // Four seconds recorded and three paused: the pause must not be in the video.
  expect(await length(page)).toBeGreaterThan(3.5);
  expect(await length(page)).toBeLessThan(5.5);

  await page.getByRole("button", { name: "Play", exact: true }).click();
  await expect.poll(() => video(page).evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(1);
  await page.getByRole("slider", { name: "Position" }).focus();
  await page.keyboard.press("Home");
  await expect.poll(() => video(page).evaluate((v: HTMLVideoElement) => v.currentTime)).toBeLessThan(1);

  const camera = page.getByRole("button", { name: /^Camera\. Move/ });
  const corner = (await camera.boundingBox())!;
  await page.mouse.move(corner.x + 40, corner.y + 40);
  await page.mouse.down();
  await page.mouse.move(corner.x + 340, corner.y - 160, { steps: 5 });
  await page.mouse.up();
  const now = (await camera.boundingBox())!;
  expect(Math.abs(now.x - (corner.x + 300))).toBeLessThan(2);
  expect(Math.abs(now.y - (corner.y - 200))).toBeLessThan(2);
  await page.getByRole("combobox", { name: "Camera size" }).click();
  await page.getByRole("option", { name: "Large" }).click();
  expect((await camera.boundingBox())!.width).toBeGreaterThan(now.width * 1.4);
  await info.attach("camera", { body: await page.screenshot(), contentType: "image/png" });
  await page.getByRole("switch", { name: "Show my camera" }).click();
  await expect(camera).toHaveCount(0);
  await page.keyboard.press("Control+z");
  await expect(camera).toBeVisible();

  await page.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect(page.getByRole("heading", { name: "Record your first video" })).toBeVisible();
  const left = await page.evaluate(async () => {
    const folder = await (await navigator.storage.getDirectory()).getDirectoryHandle("recordings");
    const names = [];
    for await (const name of (folder as unknown as { keys(): AsyncIterable<string> }).keys()) names.push(name);
    return names;
  });
  expect(left).toEqual([]);
  expect(problems).toEqual([]);
});

test("drawing while recording freezes the picture and keeps the sound", async ({ page }, info) => {
  test.setTimeout(60_000);
  const { source } = await open(page);
  await source.setContent(`<title>Something to record</title><body style="margin:0;background:#fff;font:700 90px sans-serif">
    <p id="count" style="position:fixed;top:300px;left:40px;margin:0"></p>
    <script>let n = 100; setInterval(() => (count.textContent = "N" + n++), 200)</script>`);
  await signUp(page, "/record");
  const floating = page.context().waitForEvent("page");
  await choose(page).click();
  const controls = await floating;
  await controls.setViewportSize({ width: 416, height: 52 });
  await expect(page.getByRole("timer")).toHaveText("00:02", { timeout: 10_000 });

  await controls.getByRole("button", { name: "Freeze and draw" }).click();
  const still = controls.getByRole("img", { name: "The frozen screen" });
  await controls.setViewportSize({ width: 960, height: 592 });
  await expect(still).toBeVisible();
  // It stands still, so it can't show itself.
  const before = await still.screenshot();
  await page.waitForTimeout(700);
  expect((await still.screenshot()).equals(before)).toBe(true);
  const box = (await still.boundingBox())!;
  const drag = async (from: number[], to: number[]) => {
    await controls.mouse.move(box.x + from[0] * box.width, box.y + from[1] * box.height);
    await controls.mouse.down();
    await controls.mouse.move(box.x + to[0] * box.width, box.y + to[1] * box.height, { steps: 10 });
    await controls.mouse.up();
  };
  await drag([0.85, 0.85], [0.6, 0.6]);
  await drag([0.1, 0.1], [0.3, 0.2]);
  await controls.getByRole("button", { name: "Undo" }).click();
  await controls.screenshot({ path: info.outputPath("frozen.png") });
  await page.waitForTimeout(1500);
  await controls.getByRole("button", { name: "Done" }).click();
  await controls.setViewportSize({ width: 416, height: 52 });
  await page.waitForTimeout(2000);
  await controls.getByRole("button", { name: "Stop" }).click();

  // The preview holds the same picture, with the one drawing that was kept.
  await expect(page.getByText("Arrow 1", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Arrow 2", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: /^Arrow 1 / }).click();
  await expect
    .poll(() =>
      page.getByRole("img", { name: "The video with your changes" }).evaluate((canvas: HTMLCanvasElement) => {
        const { data } = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height);
        let red = 0;
        for (let at = 0; at < data.length; at += 4) if (data[at] > 200 && data[at + 1] < 100) red++;
        return red;
      }),
    )
    .toBeGreaterThan(500);
  await page.screenshot({ path: info.outputPath("editor.png") });

  const recorded = await length(page);
  await page.getByRole("button", { name: "Share", exact: true }).click();
  await expect(page.getByText("Your video is ready")).toBeVisible({ timeout: 40_000 });
  const path = (await page.getByRole("link", { name: "Open" }).getAttribute("href"))!;
  const { url } = await (await page.request.get(`/api/v1/share/${path.slice(3)}`)).json();
  const file = await (await page.request.get(url)).body();
  const { seconds, audio } = inspect(file);
  expect(audio).toBeTruthy();
  expect(Math.abs(seconds - recorded)).toBeLessThan(0.3);
  // A still picture is stored as few frames. The arrow is there while it's frozen, and goes when it moves again.
  const red = redness(file, 2).map((share) => (share > 0.001 ? "r" : "-")).join("");
  console.log("arrow: ", red);
  expect(red).toMatch(/^-+r{2,}-+$/);
  const counts = readFrames(file, 2).texts.map((text) => text.match(/N(\d{3})/)?.[1]);
  console.log("counts:", counts.join(" "));
  // It held one picture, then moved on past everything that went by meanwhile.
  const jump = Math.max(...counts.flatMap((n, at) => (n && counts[at - 1] ? [Number(n) - Number(counts[at - 1])] : [])));
  expect(jump).toBeGreaterThan(8);
});

test("what's recorded is shown, and something in it can be hidden", async ({ page }, info) => {
  test.setTimeout(60_000);
  const { source } = await open(page);
  await source.setContent(`<title>Something to record</title><body style="margin:0;background:#fff;font:700 80px sans-serif">
    <p style="position:fixed;top:80px;left:60px;margin:0">KEY 48151623</p><p style="position:fixed;top:420px;left:60px;margin:0">Order list</p>
    <p id="n" style="position:fixed;bottom:0;right:0;margin:0;font-size:20px"></p><script>let n = 0; setInterval(() => (document.getElementById("n").textContent = n++), 100)</script>`);
  await signUp(page, "/record");
  await choose(page).click();
  const view = page.getByLabel("What’s being recorded");
  await expect(page.getByRole("timer")).toHaveText("00:02", { timeout: 10_000 });
  await expect.poll(() => view.evaluate((video: HTMLVideoElement) => video.videoWidth)).toBeGreaterThan(0);
  const box = (await view.boundingBox())!;
  await page.getByRole("button", { name: "Hide", exact: true }).click();
  await page.mouse.move(box.x + 5, box.y + 0.06 * box.height);
  await page.mouse.down();
  await page.mouse.move(box.x + 0.75 * box.width, box.y + 0.34 * box.height, { steps: 6 });
  await page.mouse.up();
  await expect(page.locator("[data-hidden]")).toHaveCount(1);
  await page.waitForTimeout(400);
  await info.attach("stage", { body: await page.screenshot(), contentType: "image/png" });
  await page.waitForTimeout(1200);
  await page.getByRole("group", { name: "Recording controls" }).getByRole("button", { name: "Stop" }).click();
  await page.getByRole("button", { name: "Share", exact: true }).click();
  await expect(page.getByText("Your video is ready")).toBeVisible({ timeout: 40_000 });
  const path = (await page.getByRole("link", { name: "Open" }).getAttribute("href"))!;
  const { url } = await (await page.request.get(`/api/v1/share/${path.slice(3)}`)).json();
  const { texts } = readFrames(await (await page.request.get(url)).body(), 2);
  // From the first picture on, also before it was hidden.
  expect(texts.length).toBeGreaterThan(3);
  for (const text of texts) {
    expect(text).toContain("Order list");
    expect(text).not.toMatch(/481|KEY/);
  }
});

test("a recording of the whole screen shows how it looked before they came back", async ({ page }, info) => {
  test.setTimeout(60_000);
  await page.addInitScript(() => {
    const real = MediaStreamTrack.prototype.getSettings;
    MediaStreamTrack.prototype.getSettings = function () {
      return { ...real.call(this), ...(this.kind === "video" && { displaySurface: "monitor" }) };
    };
  });
  const { source } = await open(page);
  const look = (word: string) =>
    source.setContent(`<title>Something to record</title><body style="margin:0;background:#fff;font:700 120px sans-serif"><p>${word}</p><i id="n"></i><script>let n = 0; setInterval(() => (document.getElementById("n").textContent = n++), 100)</script>`);
  await look("WORKING");
  await signUp(page, "/record");
  await choose(page).click();
  await expect(page.getByText("Go to what you want to show.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Hide", exact: true })).toBeDisabled();
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await page.waitForTimeout(3300);
  // Coming back changes the screen to our page.
  await look("OURPAGE");
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  const still = page.getByRole("img", { name: "How your screen looked" });
  await expect(still).toBeVisible();
  // Nothing is done on this visit. It still isn't in the video.
  await page.waitForTimeout(1500);
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await expect(still).toBeHidden();
  await look("WORKING");
  await page.waitForTimeout(2600);
  await look("OURPAGE");
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(still).toBeVisible();
  await page.getByRole("button", { name: "Draw", exact: true }).click();
  const box = (await page.getByRole("img", { name: "The frozen screen" }).boundingBox())!;
  await page.mouse.move(box.x + 0.9 * box.width, box.y + 0.9 * box.height);
  await page.mouse.down();
  await page.mouse.move(box.x + 0.6 * box.width, box.y + 0.6 * box.height, { steps: 6 });
  await page.mouse.up();
  await info.attach("drawing", { body: await page.screenshot(), contentType: "image/png" });
  await page.waitForTimeout(1500);
  // They go back to work. The picture is held until our page is gone.
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await look("WORKING");
  await page.waitForTimeout(2200);
  await page.getByRole("group", { name: "Recording controls" }).getByRole("button", { name: "Stop" }).click();
  await page.getByRole("button", { name: "Share", exact: true }).click();
  await expect(page.getByText("Your video is ready")).toBeVisible({ timeout: 40_000 });
  const path = (await page.getByRole("link", { name: "Open" }).getAttribute("href"))!;
  const { url } = await (await page.request.get(`/api/v1/share/${path.slice(3)}`)).json();
  const file = await (await page.request.get(url)).body();
  const red = redness(file, 2).map((share) => (share > 0.001 ? "r" : "-")).join("");
  console.log("arrow:", red);
  expect(red).toMatch(/^-+r{2,}-+$/);
  expect(readFrames(file, 4).texts.join(" ")).not.toContain("OURPAGE");
});

test("closing what's being recorded keeps the recording", async ({ page }) => {
  const { source } = await open(page);
  await choose(page).click();
  await expect(page.getByText("Mic off")).toBeVisible();
  await expect(page.getByRole("timer")).toHaveText("00:03", { timeout: 10_000 });
  await source.close();
  await expect(page).toHaveURL(/\/edit\//);
  await expect(video(page)).toBeVisible();
  expect(await length(page)).toBeGreaterThan(2.5);
});

test("looking around the site doesn't disturb a recording", async ({ page }) => {
  await open(page);
  const floating = page.context().waitForEvent("page");
  await choose(page).click();
  const controls = await floating;
  await expect(page.getByRole("timer")).toBeVisible();
  await (await openSidebar(page)).getByRole("link", { name: "Videos" }).click();
  await expect(page.getByText("Recording now, started today")).toBeVisible();
  await expect(controls.getByText("00:04")).toBeVisible({ timeout: 10_000 });
  await controls.getByRole("button", { name: "Stop" }).click();
  await expect(video(page)).toBeVisible();
  await expect(page).toHaveTitle(/^Recording/);
  expect(await length(page)).toBeGreaterThan(3.5);
});

test("losing the mic doesn't stop the recording", async ({ page }) => {
  await page.addInitScript(() => {
    const start = MediaRecorder.prototype.start;
    const mics: MediaStreamTrack[] = [];
    const clone = MediaStreamTrack.prototype.clone;
    MediaStreamTrack.prototype.clone = function () {
      const copy = clone.call(this);
      mics.push(copy);
      return copy;
    };
    MediaRecorder.prototype.start = function (every) {
      start.call(this, every);
      // What the browser does when a mic is unplugged.
      setTimeout(() => mics.forEach((mic) => (mic.stop(), mic.dispatchEvent(new Event("ended")))), 1500);
    };
  });
  await open(page, ["microphone"]);
  await expect(page.getByRole("combobox", { name: "Microphone" })).toBeVisible();
  await choose(page).click();
  await expect(page.getByText("Mic disconnected").first()).toBeVisible();
  await expect(page.getByRole("timer")).toHaveText("00:04", { timeout: 10_000 });
  await page.getByRole("button", { name: "Stop" }).click();
  await expect(video(page)).toBeVisible();
  expect(await length(page)).toBeGreaterThan(3.5);
});

test("resizing what's being recorded still gives a playable video", async ({ page }) => {
  const { source } = await open(page);
  await choose(page).click();
  await expect(page.getByRole("timer")).toHaveText("00:02", { timeout: 10_000 });
  await source.setViewportSize({ width: 700, height: 900 });
  await expect(page.getByRole("timer")).toHaveText("00:05", { timeout: 10_000 });
  await page.getByRole("button", { name: "Stop" }).click();
  await expect(video(page)).toBeVisible();
  expect(await length(page)).toBeGreaterThan(4.5);
  await video(page).evaluate((v: HTMLVideoElement) => {
    v.currentTime = 4;
  });
  await expect
    .poll(() => video(page).evaluate((v: HTMLVideoElement) => [v.seeking, v.error?.message ?? null]))
    .toEqual([false, null]);
});

test("cancelling the picker goes back to setup", async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getDisplayMedia = () =>
      Promise.reject(new DOMException("Permission denied", "NotAllowedError"));
  });
  await open(page);
  await choose(page).click();
  await expect(choose(page)).toHaveAttribute("aria-disabled", "false");
  await expect(page.getByRole("main").getByRole("alert")).toHaveCount(0);
  expect(page.context().pages()).toHaveLength(2);
});

test("a blocked microphone is explained", async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () =>
      Promise.reject(new DOMException("Permission denied", "NotAllowedError"));
  });
  await open(page);
  await page.getByRole("button", { name: "Turn on microphone" }).click();
  await expect(page.getByText("Your browser is blocking the microphone.")).toBeVisible();
  await expect(choose(page)).toBeEnabled();
});

test("a silent microphone is pointed out before and during recording", async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () =>
      new AudioContext().createMediaStreamDestination().stream;
  });
  await open(page);
  await page.getByRole("button", { name: "Turn on microphone" }).click();
  await expect(page.getByText("We can’t hear anything from this mic.")).toBeVisible();
  const floating = page.context().waitForEvent("page");
  await choose(page).click();
  const controls = await floating;
  await expect(page.getByText("No sound from mic").first()).toBeVisible({ timeout: 12_000 });
  await controls.setViewportSize({ width: 366, height: 52 });
  const stop = (await controls.getByRole("button", { name: "Stop" }).boundingBox())!;
  expect(stop.x + stop.width).toBeLessThanOrEqual(366);
  await page.getByRole("button", { name: "Stop" }).click();
  await expect(video(page)).toBeVisible();
});

test("a full disk stops the recording and keeps it", async ({ page }) => {
  await page.addInitScript(() => {
    const put = IDBObjectStore.prototype.put;
    let pieces = 0;
    IDBObjectStore.prototype.put = function (...given: Parameters<typeof put>) {
      if (this.name === "pieces" && ++pieces > 3) {
        this.transaction.abort();
        throw new DOMException("Full", "QuotaExceededError");
      }
      return put.apply(this, given);
    };
  });
  await open(page);
  await choose(page).click();
  await expect(page.getByText("ran out of space")).toBeVisible({ timeout: 15_000 });
  expect(await length(page)).toBeGreaterThan(1);
});

test("a long recording warns at 25 minutes and stops at 30", async ({ page }) => {
  await page.addInitScript(() => {
    const now = performance.now.bind(performance);
    let skipped = 0;
    performance.now = () => now() + skipped;
    Object.assign(window, { skip: (minutes: number) => (skipped += minutes * 60_000) });
  });
  const skip = (minutes: number) =>
    page.evaluate((by) => (window as unknown as { skip(by: number): void }).skip(by), minutes);
  await open(page);
  await choose(page).click();
  await expect(page.getByRole("timer")).toHaveText("00:02", { timeout: 10_000 });
  await skip(25);
  await expect(page.getByText("This recording stops by itself at 30:00.")).toBeVisible();
  await skip(5);
  await expect(page.getByText("This recording reached the 30-minute limit.")).toBeVisible({ timeout: 10_000 });
  await expect(video(page)).toBeVisible();
});

test("a browser that can't record says so", async ({ page }) => {
  await page.addInitScript(() => {
    MediaRecorder.isTypeSupported = () => false;
  });
  await page.goto("/record");
  await expect(page.getByRole("heading", { name: "Recording needs Chrome, Edge or Firefox on a computer" })).toBeVisible();
});

test("an unknown recording is explained", async ({ page }) => {
  await page.goto("/edit/00000000-0000-0000-0000-000000000000");
  await expect(page.getByRole("heading", { name: "This recording isn’t in this browser" })).toBeVisible();
});

test("a file is saved on Stop when that was asked for, and the choice is remembered", async ({ page }) => {
  await open(page);
  const choice = page.getByRole("switch", { name: /Save a file when I stop/ });
  const options = page.getByRole("button", { name: "Options" });
  await options.click();
  await expect(choice).not.toBeChecked();
  await choice.click();
  await page.reload();
  await options.click();
  await expect(choice).toBeChecked();
  await page.keyboard.press("Escape");

  await choose(page).click();
  await expect(page.getByRole("timer")).toHaveText("00:03", { timeout: 10_000 });
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Stop" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^Recording.*\.mp4$/);
  const made = inspect(readFileSync(await file.path()));
  expect(made.problems).toBe("");
  expect(made.video.codec_name).toBe("h264");
  expect(made.seconds).toBeGreaterThan(2.5);

  // Once is enough: coming back later doesn't save it again.
  await expect(page.getByRole("button", { name: "Share", exact: true })).toBeVisible();
  let again = false;
  page.on("download", () => (again = true));
  await page.reload();
  await expect(page.getByRole("button", { name: "Download" })).toBeVisible();
  await page.waitForTimeout(1500);
  expect(again).toBe(false);
});
