import { createHash, randomUUID } from "node:crypto";
import { type Browser, expect, type Page, test } from "@playwright/test";
import { somethingToRecord } from "./tools/chrome";
import { addRecording, inspect, makeVideo } from "./tools/recordings";

test.use({
  launchOptions: {
    args: [
      "--auto-select-tab-capture-source-by-title=Something to record",
      "--use-fake-device-for-media-stream",
    ],
  },
});
test.skip(({ isMobile }) => isMobile, "Sharing starts on a computer.");
test.setTimeout(60_000);

const main = (page: Page) => page.getByRole("region", { name: "Video" }).locator("video").first();
const time = (page: Page) => main(page).evaluate((video: HTMLVideoElement) => video.currentTime);
const ready = (page: Page) => expect(page.getByText("Your video is ready")).toBeVisible({ timeout: 40_000 });

async function signUp(page: Page) {
  await page.getByLabel("Name").fill("Priya");
  await page.getByLabel("Email").fill(`${randomUUID()}@example.com`);
  await page.getByLabel("Password", { exact: true }).fill("correct horse battery");
  await page.getByRole("button", { name: "Create account" }).click();
}

async function shareLink(page: Page) {
  const link = page.getByRole("link", { name: "Open" });
  return (await link.getAttribute("href"))!;
}

/** Someone else, with no account and nothing saved. */
async function stranger(browser: Browser, path: string) {
  const page = await (await browser.newContext()).newPage();
  await page.goto(path);
  return page;
}

test("record, sign up, share, and a stranger watches", async ({ page, browser }, info) => {
  await page.context().grantPermissions(["microphone", "camera"]);
  await somethingToRecord(await page.context().newPage());
  await page.goto("/record");
  await page.getByRole("button", { name: "Turn on camera" }).click();
  await expect(page.getByLabel("Your camera")).toBeVisible();
  await page.getByRole("button", { name: "Choose what to record" }).click();
  await expect(page.getByRole("timer")).toHaveText("00:06", { timeout: 15_000 });
  await page.getByRole("button", { name: "Stop" }).click();
  await expect(main(page)).toBeVisible();

  await page.getByLabel("Title").fill("Checkout total is wrong");
  await page.getByRole("button", { name: "Share", exact: true }).click();
  await page.getByRole("link", { name: "Create account" }).click();
  await signUp(page);
  await expect(page).toHaveURL(/\/edit\//);
  await expect(page.getByLabel("Title")).toHaveValue("Checkout total is wrong");
  await page.getByRole("button", { name: "Share", exact: true }).click();
  await ready(page);
  await info.attach("shared", { body: await page.screenshot(), contentType: "image/png" });

  const path = await shareLink(page);
  const other = await stranger(browser, path);
  await expect(other.getByRole("heading", { name: "Checkout total is wrong" })).toBeVisible();
  await expect(other.getByRole("button", { name: /More for/ })).toHaveCount(0);
  await other.keyboard.press("Space");
  await expect.poll(() => time(other)).toBeGreaterThan(1);
  await other.keyboard.press("Space");
  await info.attach("watching", { body: await other.screenshot(), contentType: "image/png" });

  const url = await main(other).getAttribute("src");
  const file = inspect(await (await other.request.get(url!)).body());
  expect(file.video).toMatchObject({ codec_name: "h264" });
  expect(file.audio).toMatchObject({ codec_name: "aac" });
  expect(file.seconds).toBeGreaterThan(5.5);
  expect(file.seconds).toBeLessThan(8);
  expect(file.problems).toBe("");
});

test("an upload cut off half way carries on without sending anything twice", async ({ page, browser }) => {
  const id = await addRecording(page, makeVideo(12, 32), 12_000);
  await page.goto(`/sign-up?next=/edit/${id}`);
  await signUp(page);
  await expect(main(page)).toBeVisible();

  const arrived: string[] = [];
  let allowed = 3;
  await page.context().route(/partNumber=/, async (route) => {
    const part = new URL(route.request().url()).searchParams.get("partNumber")!;
    if (allowed-- <= 0) return route.abort("connectionreset");
    await route.continue();
    arrived.push(part);
  });
  await page.getByRole("button", { name: "Share", exact: true }).click();
  await expect(page.getByText("Uploading.")).toBeVisible({ timeout: 30_000 });
  await expect.poll(() => arrived.length).toBe(3);

  // The tab closes, and everything the page knew goes with it.
  await page.waitForTimeout(1000);
  const again = await page.context().newPage();
  await page.close({ runBeforeUnload: false });
  await again.goto(`/edit/${id}`);
  await expect(again.getByText(/Upload stopped at \d\d%/)).toBeVisible();
  const local = await again.evaluate(async (id) => {
    const all = await (await navigator.storage.getDirectory()).getDirectoryHandle("recordings");
    const file = await (await (await all.getDirectoryHandle(id)).getFileHandle("export.mp4")).getFile();
    const hash = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
    return { hash: [...new Uint8Array(hash)].map((byte) => byte.toString(16).padStart(2, "0")).join(""), size: file.size };
  }, id);

  allowed = Infinity;
  await again.getByRole("button", { name: "Continue upload" }).click();
  await ready(again);
  const parts = Math.ceil(local.size / (8 * 1024 * 1024));
  expect(parts).toBeGreaterThan(4);
  // Closing the page can let a held request through unseen, so a part may be
  // missing here. The checksum below shows that everything arrived.
  await expect.poll(() => arrived.length).toBeGreaterThanOrEqual(parts - 2);
  expect(new Set(arrived).size).toBe(arrived.length);

  const other = await stranger(browser, `${await shareLink(again)}?t=7`);
  await expect.poll(() => time(other)).toBe(7);
  const stored = await (await other.request.get((await main(other).getAttribute("src"))!)).body();
  expect(createHash("sha256").update(stored).digest("hex")).toBe(local.hash);
});

test("going offline waits, and cancelling removes what was sent", async ({ page }) => {
  const id = await addRecording(page, makeVideo(12, 32), 12_000);
  await page.goto(`/sign-up?next=/edit/${id}`);
  await signUp(page);
  // Slow enough to do something in the middle.
  await page.route(/partNumber=/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await route.continue().catch(() => {});
  });
  await page.getByRole("button", { name: "Share", exact: true }).click();
  await expect(page.getByText("Uploading.")).toBeVisible({ timeout: 30_000 });
  await page.context().setOffline(true);
  await expect(page.getByText("You’re offline.")).toBeVisible();
  await page.context().setOffline(false);
  await expect(page.getByText("Uploading.")).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("button", { name: "Share", exact: true })).toBeVisible();
  const left = () => page.evaluate(async (id) => {
    const { videos } = await (await fetch("/api/v1/videos")).json();
    const all = await (await navigator.storage.getDirectory()).getDirectoryHandle("recordings");
    const names = [];
    const folder = (await all.getDirectoryHandle(id)) as unknown as { keys(): AsyncIterable<string> };
    for await (const name of folder.keys()) names.push(name);
    return { videos, names };
  }, id);
  await expect.poll(left).toEqual({ videos: [], names: ["screen.mp4"] });

  await page.unroute(/partNumber=/);
  await page.getByRole("button", { name: "Share", exact: true }).click();
  await ready(page);
});

test("the video carries on after its link has expired", async ({ page, browser }, info) => {
  const id = await addRecording(page, makeVideo(20, 2), 20_000);
  await page.goto(`/sign-up?next=/edit/${id}`);
  await signUp(page);
  await page.getByRole("button", { name: "Share", exact: true }).click();
  await ready(page);
  const path = await shareLink(page);

  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const other = await context.newPage();
  await other.goto(path);
  await other.getByRole("button", { name: "Play", exact: true }).click();
  await expect.poll(() => time(other)).toBeGreaterThan(1);
  await other.getByRole("button", { name: "Pause" }).click();
  await info.attach("phone", { body: await other.screenshot(), contentType: "image/png" });
  expect(await other.evaluate(() => document.documentElement.scrollWidth)).toBe(390);

  // Storage answers like this once ten minutes are over.
  const old = (await main(other).getAttribute("src"))!;
  const signature = new URL(old).searchParams.get("X-Amz-Signature")!;
  await context.route((url) => url.searchParams.get("X-Amz-Signature") === signature, (route) => route.fulfill({ status: 403 }));
  await other.waitForTimeout(1100);
  await main(other).evaluate((video: HTMLVideoElement) => video.load());
  await expect.poll(() => main(other).getAttribute("src")).not.toBe(old);
  await expect.poll(() => time(other)).toBeGreaterThan(1);
  await other.getByRole("button", { name: "Play", exact: true }).click();
  await expect.poll(() => time(other)).toBeGreaterThan(3);

  await page.goto("/library");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole("button", { name: /More for/ })).toBeVisible();
  await info.attach("library-phone", { body: await page.screenshot(), contentType: "image/png" });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test("a tab that changes size while recording still gives one good video", async ({ page, browser }, info) => {
  const source = await page.context().newPage();
  await source.setViewportSize({ width: 1280, height: 720 });
  await somethingToRecord(source);
  await page.goto("/sign-up?next=/record");
  await signUp(page);
  await page.getByRole("button", { name: "Choose what to record" }).click();
  await expect(page.getByRole("timer")).toHaveText("00:03", { timeout: 15_000 });
  await source.setViewportSize({ width: 700, height: 900 });
  await expect(page.getByRole("timer")).toHaveText("00:07", { timeout: 15_000 });
  await page.getByRole("button", { name: "Stop" }).click();
  await expect(main(page)).toBeVisible();
  await page.getByRole("button", { name: "Share", exact: true }).click();
  await ready(page);

  const other = await stranger(browser, `${await shareLink(page)}?t=5`);
  await expect.poll(() => time(other)).toBe(5);
  await expect.poll(() => main(other).evaluate((video: HTMLVideoElement) => video.readyState)).toBeGreaterThan(1);
  await info.attach("resized", { body: await other.screenshot(), contentType: "image/png" });
  const file = inspect(await (await other.request.get((await main(other).getAttribute("src"))!)).body());
  console.log(JSON.stringify(file));
  expect(file.problems).toBe("");
  expect(await main(other).evaluate((video: HTMLVideoElement) => video.error)).toBeNull();
});

test("private, renamed and deleted", async ({ page, browser }, info) => {
  const id = await addRecording(page, makeVideo(4, 1), 4_000);
  await page.goto(`/sign-up?next=/edit/${id}`);
  await signUp(page);
  await page.getByRole("button", { name: "Share", exact: true }).click();
  await ready(page);
  const path = await shareLink(page);
  await page.getByRole("link", { name: "Open" }).click();
  await expect(page.getByRole("button", { name: "Copy link" })).toBeVisible();
  await info.attach("owner", { body: await page.screenshot(), contentType: "image/png" });

  await page.getByRole("button", { name: "Sharing" }).click();
  await page.getByRole("combobox", { name: "Who can watch" }).click();
  await page.getByRole("option", { name: "Only you" }).click();
  await expect(page.getByRole("combobox", { name: "Who can watch" })).toBeEnabled();
  const other = await stranger(browser, path);
  const hidden = other.getByRole("heading", { name: "This video isn’t available" });
  await expect(hidden).toBeVisible();
  await expect(other).toHaveTitle("Video – 8x Capture");

  await page.goto("/library");
  const long = `Überlanger Titel 日本語 🎬 ${"unbreakable".repeat(15)}`.slice(0, 200);
  await page.getByRole("button", { name: /More for/ }).click();
  await page.getByRole("menuitem", { name: "Rename" }).click();
  await page.getByRole("dialog").getByLabel("Title").fill(long);
  await page.getByRole("button", { name: "Save title" }).click();
  await expect(page.getByRole("link", { name: long })).toBeVisible();
  await info.attach("library", { body: await page.screenshot({ fullPage: true }), contentType: "image/png" });

  await page.getByRole("button", { name: /More for/ }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("menuitem", { name: "Download" }).click();
  expect((await download).suggestedFilename()).toMatch(/\.mp4$/);

  await page.getByRole("button", { name: /More for/ }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await info.attach("deleting", { body: await page.screenshot(), contentType: "image/png" });
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect(page.getByRole("link", { name: long })).toHaveCount(0);
  // The original is still here, and can be shared again.
  await expect(page.getByText("Only on this computer", { exact: true })).toBeVisible();
  await other.goto(path);
  await expect(hidden).toBeVisible();
});
