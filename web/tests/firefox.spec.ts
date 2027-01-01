import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, expect, test } from "@playwright/test";
import { startFirefox } from "./tools/firefox";
import { makePrivateVideo } from "./tools/private";
import { inspect, makeSilentBug } from "./tools/recordings";
import { shareRecording } from "./tools/share";

function installed() {
  try {
    execFileSync("firefox", ["--version"]);
    return true;
  } catch {
    return false;
  }
}
test.skip(({ isMobile }) => isMobile || !installed(), "Needs Firefox on a computer.");
test.setTimeout(60_000);

type Tab = Awaited<ReturnType<Awaited<ReturnType<typeof startFirefox>>["open"]>>;
const text = (tab: Tab) => tab.run<string>("document.querySelector('main').innerText");
const time = (tab: Tab) => tab.run<string>("document.querySelector('[role=timer]')?.textContent");
const seconds = async (tab: Tab) => Number((await time(tab))?.split(":")[1] ?? 0);
const video = <T>(tab: Tab, read: string) =>
  tab.run<T>(`(() => { const video = document.querySelector("section video"); return video && (${read}); })()`);

let profile: string | undefined;
let firefox: Awaited<ReturnType<typeof startFirefox>>;
test.beforeEach(async () => {
  profile = await mkdtemp(join(tmpdir(), "capture-firefox-"));
  firefox = await startFirefox(profile);
});
test.afterEach(async () => {
  // A skipped test never started one.
  if (!profile) return;
  await firefox.kill();
  await rm(profile, { recursive: true, force: true, maxRetries: 5 });
});

test("a camera that was allowed before can still be turned on in Firefox", async ({ baseURL }) => {
  // Allowed for good, as after ticking "Remember this decision". Firefox then hides its name until it's on.
  await firefox.kill();
  firefox = await startFirefox(profile!, { "media.navigator.permission.disabled": false, "permissions.default.camera": 1 });
  const tab = await firefox.open(`${baseURL}/record`);
  expect(await tab.run("navigator.permissions.query({ name: 'camera' }).then(({ state }) => state)")).toBe("granted");
  await expect.poll(() => text(tab)).toContain("Camera");
  await tab.click("Turn on camera");
  await expect.poll(() => tab.run("document.querySelector('video')?.videoWidth ?? 0")).toBeGreaterThan(0);
});

test("Firefox records with a mic and camera, pauses, plays, seeks and shares", async ({ baseURL }, info) => {
  const tab = await firefox.open(`${baseURL}/record`);
  const account = { name: "Priya", email: `test-${randomUUID()}@example.com`, password: "correct horse battery" };
  const signedUp = `fetch("/api/v1/auth/signup", { method: "POST", headers: { "content-type": "application/json" }, body: ${JSON.stringify(JSON.stringify(account))} }).then((response) => response.ok)`;
  expect(await tab.run(signedUp)).toBe(true);
  await tab.click("Turn on microphone");
  await expect.poll(() => tab.run("!!document.querySelector('[role=combobox]')")).toBe(true);
  await tab.click("Turn on camera");
  await expect.poll(() => tab.run("document.querySelector('video')?.videoWidth ?? 0")).toBeGreaterThan(0);
  expect(await text(tab)).toContain("This browser can’t record a single tab");
  await info.attach("setup", { body: await tab.picture(), contentType: "image/png" });

  await tab.click("Choose what to record");
  await expect.poll(() => seconds(tab), { timeout: 12_000 }).toBeGreaterThanOrEqual(3);
  // The real screen picker is refused unless the click still counts at this point.
  expect(await tab.run("window.clickStillCounts")).toBe(true);
  // No window opens by itself: the controls are at the bottom of the page.
  expect(await tab.run("!!window.documentPictureInPicture?.window")).toBe(false);
  expect(await tab.run("!!document.querySelector('[aria-label=\"Recording controls\"]')")).toBe(true);
  await info.attach("recording", { body: await tab.picture(), contentType: "image/png" });
  await tab.click("Pause");
  await new Promise((resolve) => setTimeout(resolve, 3000));
  await tab.click("Resume");
  // The picture opens on the page here, and isn't empty.
  await tab.click("Show it live");
  await tab.click("Draw");
  const still = "document.querySelector('[aria-label^=\"The frozen screen\"]')";
  await expect.poll(() => tab.run(`!!${still}`)).toBe(true);
  const colors = await tab.run<number>(
    `new Set(${still}.getContext("2d").getImageData(0, 0, ${still}.width, ${still}.height).data.filter((_, at) => at % 4 === 0)).size`,
  );
  expect(colors).toBeGreaterThan(1);
  await info.attach("frozen", { body: await tab.picture(), contentType: "image/png" });
  await tab.click("Done");
  await expect.poll(() => seconds(tab), { timeout: 12_000 }).toBeGreaterThanOrEqual(6);
  const shown = await seconds(tab);
  await tab.click("Stop");

  await expect.poll(() => video<number>(tab, "video.duration"), { timeout: 15_000 }).toBeGreaterThan(5);
  // The 3 seconds spent paused are not in it.
  expect(await video<number>(tab, "video.duration")).toBeLessThan(shown + 2);
  expect(await tab.run("document.querySelectorAll('section video').length")).toBe(2);
  await tab.click("Play");
  await expect.poll(() => video<number>(tab, "video.currentTime")).toBeGreaterThan(1);
  await info.attach("playing", { body: await tab.picture(), contentType: "image/png" });
  await video(tab, "(video.pause(), video.currentTime = 4, true)");
  await expect.poll(() => video(tab, "[video.seeking, video.error, video.currentTime]")).toEqual([false, null, 4]);

  const recorded = await video<number>(tab, "video.duration");
  await tab.click("Hide");
  await expect.poll(() => text(tab)).toContain("Hide 1");
  await info.attach("editing", { body: await tab.picture(), contentType: "image/png" });
  await tab.click("Share");
  await expect.poll(() => text(tab), { timeout: 30_000 }).toContain("Your video is ready");
  await info.attach("shared-firefox", { body: await tab.picture(), contentType: "image/png" });
  const shareId = await tab.run<string>("document.querySelector('a[href^=\"/v/\"]').getAttribute('href').slice(3)");
  const { url } = await (await fetch(`${baseURL}/api/v1/share/${shareId}`)).json();
  // Recorded as VP8 and Opus, which Safari can't be relied on to play.
  const file = inspect(Buffer.from(await (await fetch(url)).arrayBuffer()));
  expect(file.video).toMatchObject({ codec_name: "h264", width: 1280, height: 720 });
  expect(file.audio).toMatchObject({ codec_name: "aac" });
  expect(Math.abs(file.seconds - recorded)).toBeLessThan(0.3);
  expect(file.problems).toBe("");
});

test("a private Firefox window says it can't keep recordings, and gives one back that was made anyway", async ({ baseURL }, info) => {
  await firefox.kill();
  firefox = await startFirefox(profile!, { "browser.privatebrowsing.autostart": true });
  const tab = await firefox.open(`${baseURL}/record`);
  await expect.poll(() => text(tab)).toContain("Private windows can’t keep recordings in this browser.");
  await info.attach("warned", { body: await tab.picture(), contentType: "image/png" });
  await tab.click("Choose what to record");
  expect(await time(tab)).toBeNull();

  // As when the page found out too late: files are allowed until the recording is over.
  const again = await firefox.open(`${baseURL}/library`);
  await again.run(`(window.refuse = navigator.storage.getDirectory, navigator.storage.getDirectory = async () => ({}), window.next.router.push("/record"), 1)`);
  await expect.poll(() => text(again)).toContain("Choose what to record");
  await again.click("Choose what to record");
  await expect.poll(() => seconds(again), { timeout: 12_000 }).toBeGreaterThanOrEqual(2);
  await again.run("(navigator.storage.getDirectory = window.refuse, 1)");
  await again.click("Stop");
  await expect.poll(() => text(again)).toContain("Save the video before you close this window");
  await info.attach("rescue", { body: await again.picture(), contentType: "image/png" });
  await again.run(`(URL.createObjectURL = (blob) => ((window.saved = blob), "#"), 1)`);
  await again.click("Save video");
  await expect.poll(() => again.run<number>("window.saved?.size ?? 0")).toBeGreaterThan(10_000);
  const saved = await again.run<string>(
    `saved.arrayBuffer().then((data) => { let all = ""; for (const byte of new Uint8Array(data)) all += String.fromCharCode(byte); return btoa(all); })`,
  );
  const { problems, audio } = inspect(Buffer.from(saved, "base64"));
  expect(problems).toBe("");
  expect(audio).toBeTruthy();
});

test("a Firefox recording survives the browser being killed", async ({ baseURL }) => {
  let tab = await firefox.open(`${baseURL}/record`);
  await tab.click("Choose what to record");
  await expect.poll(() => seconds(tab), { timeout: 12_000 }).toBeGreaterThanOrEqual(6);
  await firefox.kill();

  firefox = await startFirefox(profile!);
  tab = await firefox.open(`${baseURL}/record`);
  await tab.click("Recover");
  await expect.poll(() => video<number>(tab, "video.duration"), { timeout: 15_000 }).toBeGreaterThan(0);
  const recovered = await video<number>(tab, "video.duration");
  console.log(`Firefox: recorded 6 s, recovered ${recovered.toFixed(2)} s`);
  expect(recovered).toBeGreaterThan(3);
  expect(await text(tab)).toContain("Recovered.");
});

test("Firefox finds private details", { tag: "@scan" }, async ({ baseURL }, info) => {
  test.setTimeout(100_000);
  const chrome = await chromium.launch({ channel: "chrome" });
  const { video: file, durationMs } = await makePrivateVideo(chrome);
  await chrome.close();
  const tab = await firefox.open(`${baseURL}/library`);
  await expect.poll(() => tab.run("!!document.querySelector('h2')")).toBe(true);
  const id = randomUUID();
  await tab.run(`(async () => {
    const file = await (await fetch("data:video/mp4;base64,${file.toString("base64")}")).blob();
    const all = await (await navigator.storage.getDirectory()).getDirectoryHandle("recordings", { create: true });
    const folder = await all.getDirectoryHandle("${id}", { create: true });
    const writer = await (await folder.getFileHandle("screen.mp4", { create: true })).createWritable();
    await writer.write(file);
    await writer.close();
    const database = await new Promise((resolve) => {
      const request = indexedDB.open("capture", 1);
      request.onsuccess = () => resolve(request.result);
    });
    await new Promise((resolve) => {
      const change = database.transaction("recordings", "readwrite");
      change.oncomplete = resolve;
      change.objectStore("recordings").put({ id: "${id}", startedAt: Date.now(), state: "ready", durationMs: ${durationMs},
        size: file.size, hasMic: false, hasCamera: false, cameraDelayMs: 0, codec: "h264" });
    });
    database.close();
    return true;
  })()`);
  const editor = await firefox.open(`${baseURL}/edit/${id}`);
  await expect.poll(() => text(editor)).toContain("Find private details");
  const started = Date.now();
  await editor.click("Find private details");
  await expect.poll(() => text(editor), { timeout: 80_000 }).toMatch(/Found \d+ and hid them|search stopped/);
  console.log(`Firefox: looked through ${durationMs / 1000} s in ${(Date.now() - started) / 1000} s`);
  await info.attach("found-firefox", { body: await editor.picture(), contentType: "image/png" });
  const words = await text(editor);
  for (const part of ["maren.holt@", "accounts@tidewater", "7700 900", "4242 4242", "tR4wLq92xz", "hb_live_", "copper-Lantern"]) {
    expect(words).toContain(part);
  }
});

test("in Firefox, text is copied from a paused video", async ({ page, baseURL }, info) => {
  const { file } = await makeSilentBug(await page.context().newPage());
  await page.bringToFront();
  const path = await shareRecording(page, file, 8);
  const tab = await firefox.open(`${baseURL}${path}`);
  await tab.click("Play");
  await expect.poll(() => video<number>(tab, "video.currentTime"), { timeout: 15_000 }).toBeGreaterThan(3.3);
  await tab.click("Pause");
  const name = () => tab.run<string>("document.querySelector('[data-line][aria-label*=TypeError]')?.ariaLabel");
  await expect.poll(name, { timeout: 30_000 }).toContain("Cannot read properties");
  await tab.click(await name());
  await expect.poll(() => text(tab)).toContain("Copied “TypeError");
  await info.attach("firefox", { body: await tab.picture(), contentType: "image/png" });
});
