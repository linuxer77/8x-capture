import { readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { somethingToRecord } from "./tools/chrome";
import { frameColours, inspect, readFrames } from "./tools/recordings";
import { signUp } from "./tools/share";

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
  await page.getByRole("combobox", { name: "Camera" }).click();
  await page.getByRole("option", { name: /fake/ }).click();
  await expect(page.getByLabel("Your camera")).toBeVisible();

  const floating = page.context().waitForEvent("page");
  await choose(page).click();
  const controls = await floating;
  await expect(page.getByRole("timer")).toHaveText("00:02", { timeout: 10_000 });
  await expect(page).toHaveTitle(/● Recording 00:0/);
  await expect(controls.locator("video")).toHaveCount(0);
  await controls.setViewportSize({ width: 366, height: 52 });
  // Everything is in it, on one line.
  for (const button of await controls.getByRole("button").all()) {
    const box = (await button.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(366);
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
  await expect(page.getByRole("heading", { name: "Your recordings will appear here" })).toBeVisible();
  const left = await page.evaluate(async () => {
    const folder = await (await navigator.storage.getDirectory()).getDirectoryHandle("recordings");
    const names = [];
    for await (const name of (folder as unknown as { keys(): AsyncIterable<string> }).keys()) names.push(name);
    return names;
  });
  expect(left).toEqual([]);
  expect(problems).toEqual([]);
});

test("what's drawn while recording is in the shared video, until it's cleared", async ({ page }, info) => {
  await open(page);
  await signUp(page, "/record");
  const floating = page.context().waitForEvent("page");
  await choose(page).click();
  const controls = await floating;
  await controls.setViewportSize({ width: 800, height: 502 });
  await expect(page.getByRole("timer")).toHaveText("00:01", { timeout: 10_000 });

  const surface = controls.getByRole("img", { name: /Draw on it/ });
  const stroke = async (from: [number, number], to: [number, number]) => {
    const box = (await surface.boundingBox())!;
    const at = ([x, y]: [number, number]) => [box.x + x * box.width, box.y + y * box.height] as const;
    await controls.mouse.move(...at(from));
    await controls.mouse.down();
    await controls.mouse.move(...at(to), { steps: 12 });
    await controls.mouse.up();
  };
  await controls.getByRole("button", { name: "Draw" }).click();
  await controls.getByRole("button", { name: "Box", exact: true }).click();
  await expect(controls.locator("video")).toBeVisible();
  // Over the top left corner, which is the part of the shared file that's checked below.
  await stroke([0.01, 0.01], [0.5, 0.5]);
  await controls.getByRole("button", { name: "Pen" }).click();
  await controls.getByRole("button", { name: "Blue" }).click();
  await stroke([0.6, 0.6], [0.9, 0.9]);
  await controls.getByRole("button", { name: "Undo drawing" }).click();
  await controls.getByRole("button", { name: "Arrow" }).click();
  await stroke([0.8, 0.8], [0.55, 0.55]);
  await info.attach("drawing", { body: await controls.screenshot(), contentType: "image/png" });
  await page.waitForTimeout(1500);
  await controls.getByRole("button", { name: "Clear drawings" }).click();
  await expect(controls.getByRole("button", { name: "Undo drawing" })).toBeDisabled();
  await page.waitForTimeout(1500);
  await controls.getByRole("button", { name: "Stop" }).click();
  await expect(video(page)).toBeVisible();

  // The one that was undone is gone. The others can still be removed.
  const kept = page.getByRole("button", { name: /^Remove the/ });
  await expect(kept).toHaveCount(2);
  await page.getByRole("button", { name: /^Arrow/ }).click();
  await info.attach("editor", { body: await page.screenshot(), contentType: "image/png" });
  await kept.last().click();
  await expect(kept).toHaveCount(1);

  await page.getByRole("button", { name: "Share", exact: true }).click();
  await expect(page.getByText("Your video is ready")).toBeVisible({ timeout: 40_000 });
  const path = (await page.getByRole("link", { name: "Open" }).getAttribute("href"))!;
  const { url } = await (await page.request.get(`/api/v1/share/${path.slice(3)}`)).json();
  const frames = frameColours(await (await page.request.get(url)).body());
  const red = frames.filter(({ colour: [r, g] }) => r - g > 40).map(({ time }) => time);
  expect(red.length).toBeGreaterThan(20);
  expect(red[0]).toBeGreaterThan(0.8);
  // Cleared a while before the end.
  expect(frames.at(-1)!.time - red.at(-1)!).toBeGreaterThan(1);
});

test("what's hidden while recording can't be seen in the shared video", async ({ page }, info) => {
  test.setTimeout(60_000);
  const { source } = await open(page);
  await source.evaluate(() =>
    document.body.insertAdjacentHTML(
      "beforeend",
      '<p style="position:fixed;top:110px;left:40px;margin:0;font:700 90px sans-serif">SECRET 4417</p>',
    ),
  );
  await signUp(page, "/record");
  const floating = page.context().waitForEvent("page");
  await choose(page).click();
  const controls = await floating;
  await controls.setViewportSize({ width: 800, height: 502 });
  await expect(page.getByRole("timer")).toHaveText("00:02", { timeout: 10_000 });

  await controls.getByRole("button", { name: "Hide" }).click();
  const box = (await controls.getByRole("img", { name: /Drag over what to hide/ }).boundingBox())!;
  const drag = async (toX: number, toY: number) => {
    await controls.mouse.move(box.x + 1, box.y + 1);
    await controls.mouse.down();
    await controls.mouse.move(box.x + toX * box.width, box.y + toY * box.height, { steps: 8 });
    await controls.mouse.up();
  };
  // A click hides nothing, and undo takes one away altogether.
  await controls.mouse.click(box.x + 200, box.y + 300);
  await expect(controls.locator("[data-hidden]")).toHaveCount(0);
  await drag(0.3, 0.9);
  await controls.getByRole("button", { name: "Undo hiding" }).click();
  await expect(controls.locator("[data-hidden]")).toHaveCount(0);
  await drag(0.8, 0.4);
  await expect(controls.locator("[data-hidden]")).toHaveCount(1);
  await info.attach("hiding", { body: await controls.screenshot(), contentType: "image/png" });

  // It stays hidden after the tool is closed, and the bar says so.
  await controls.getByRole("button", { name: "Close, and keep it hidden" }).click();
  await controls.setViewportSize({ width: 366, height: 52 });
  await expect(controls.getByRole("button", { name: "Hide, 1 hidden now" })).toHaveAttribute("aria-pressed", "true");
  await info.attach("hidden-mini", { body: await controls.screenshot(), contentType: "image/png" });
  await page.waitForTimeout(3000);
  await controls.getByRole("button", { name: "Stop" }).click();
  // It's an ordinary hidden area in the editor, so it can still be changed.
  await expect(page.getByText("Hide 1", { exact: true })).toBeVisible();
  await info.attach("hidden-editor", { body: await page.screenshot(), contentType: "image/png" });

  await page.getByRole("button", { name: "Share", exact: true }).click();
  await expect(page.getByText("Your video is ready")).toBeVisible({ timeout: 40_000 });
  const path = (await page.getByRole("link", { name: "Open" }).getAttribute("href"))!;
  const { url } = await (await page.request.get(`/api/v1/share/${path.slice(3)}`)).json();
  const { texts } = readFrames(await (await page.request.get(url)).body(), 4);
  const readable = texts.map((text) => /SECRET|4417/.test(text));
  console.log("readable in every fourth frame:", readable.map((yes) => (yes ? "x" : "-")).join(""));
  expect(readable[0]).toBe(true);
  // From the moment it was hidden to the very end.
  const from = readable.indexOf(false);
  expect(from).toBeGreaterThan(0);
  expect(readable.length - from).toBeGreaterThan(8);
  expect(readable.slice(from)).not.toContain(true);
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
  await page.getByRole("link", { name: "Recordings" }).filter({ visible: true }).click();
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
  await expect(choice).not.toBeChecked();
  await choice.click();
  await page.reload();
  await expect(choice).toBeChecked();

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
