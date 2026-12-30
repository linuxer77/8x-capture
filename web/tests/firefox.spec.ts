import { execFileSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { startFirefox } from "./tools/firefox";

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

test("Firefox records with a mic and camera, pauses, plays and seeks", async ({ baseURL }, info) => {
  const tab = await firefox.open(`${baseURL}/record`);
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
  await tab.click("Keep the controls on top");
  await expect
    .poll(() => tab.run("window.documentPictureInPicture?.window?.document.body.innerText ?? ''"))
    .toMatch(/Recording\s+00:0/);
  await info.attach("recording", { body: await tab.picture(), contentType: "image/png" });
  await tab.click("Pause");
  await new Promise((resolve) => setTimeout(resolve, 3000));
  await tab.click("Resume");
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
