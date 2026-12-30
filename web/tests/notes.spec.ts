import { execFileSync } from "node:child_process";
import { createServer, type Server } from "node:http";
import { expect, type Page, test } from "@playwright/test";
import { somethingToRecord } from "./tools/chrome";
import { makeVideo } from "./tools/recordings";
import { shareRecording, signUp } from "./tools/share";

/**
 * Stands in for the outside services. `./check` starts the API with these
 * addresses, so nothing real is asked and nothing is spent.
 */
const PORT = 8090;
const asked: { sound: Buffer[]; plan: string[] } = { sound: [], plan: [] };
let server: Server;

const plan = {
  goal: "The cart shows the right total, also when it’s empty.",
  steps: [
    { title: "Fix the total of an empty cart", detail: "It shows NaN. It should show zero.", evidence: ["s1", "b1"] },
    { title: "Use the shop’s currency", detail: "The total ignores it.", evidence: ["s3"] },
  ],
  acceptance_checks: ["An empty cart shows 0."],
  open_questions: ["Where is the shop’s currency set?"],
};

test.skip(({ isMobile }) => isMobile, "Sharing starts on a computer.");
test.describe.configure({ mode: "default" });
test.setTimeout(60_000);
test.use({
  actionTimeout: 10_000,
  launchOptions: {
    args: ["--auto-select-tab-capture-source-by-title=Something to record", "--use-fake-device-for-media-stream"],
  },
});

test.beforeAll(async ({}, info) => {
  if (info.project.name !== "desktop") return;
  server = createServer(async (request, response) => {
    const body = Buffer.concat(await request.toArray());
    response.setHeader("content-type", "application/json");
    if (request.url?.startsWith("/listen?")) {
      asked.sound.push(body);
      const sentences = [
        { start: 0, end: 4, text: "The cart total shows NaN when it’s <empty>." },
        { start: 4, end: 8, text: "It should just say zero." },
        { start: 8, end: 12, text: "And it ignores the shop’s currency." },
      ];
      const alternatives = [{ paragraphs: { paragraphs: [{ sentences }] } }];
      response.end(JSON.stringify({ results: { channels: [{ alternatives }] } }));
    } else {
      asked.plan.push(body.toString());
      const usage = { prompt_tokens: 10, completion_tokens: 10 };
      const message = { role: "assistant", content: JSON.stringify(plan) };
      const choices = [{ finish_reason: "stop", message }];
      response.end(JSON.stringify({ model: "deepseek-v4.1-flash-1214", choices, usage }));
    }
  });
  await new Promise<void>((resolve) => server.listen(PORT, "127.0.0.1", resolve));
});
test.afterAll(() => server?.close());

const video = (page: Page) => page.getByRole("region", { name: "Video" }).locator("video");
const time = (page: Page) => video(page).evaluate((v: HTMLVideoElement) => v.currentTime);

test("Stop is enough: the link, transcript and handoff make themselves", async ({ page }, info) => {
  const shot = async (name: string) => info.attach(name, { body: await page.screenshot(), contentType: "image/png" });
  await page.context().grantPermissions(["microphone"]);
  await somethingToRecord(await page.context().newPage());
  await page.goto("/record");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.getByRole("switch", { name: /Share when I stop/ })).toBeChecked();
  const record = async () => {
    await page.getByRole("combobox", { name: "Microphone" }).click();
    await page.getByRole("option", { name: /fake/i }).first().click();
    await shot("before");
    await page.getByRole("button", { name: "Choose what to record" }).click();
    await expect(page.getByRole("timer")).toHaveText("00:02", { timeout: 15_000 });
    await page.keyboard.press("b");
    await expect(page.getByRole("timer")).toHaveText("00:04", { timeout: 15_000 });
    await page.getByRole("button", { name: "Stop" }).click();
  };

  // Without an account nothing is sent, and "Not now" gives the editor back.
  await record();
  await expect(page.getByText("Sign in to share")).toBeVisible();
  await shot("signed-out");
  await page.getByRole("button", { name: "Not now" }).click();
  await expect(page.getByRole("button", { name: "Share", exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Share", exact: true })).toBeVisible();
  await expect(page.getByText("Sign in to share")).toHaveCount(0);

  await signUp(page, "/record");
  await expect(page).toHaveURL(/\/record$/);
  const plans = asked.plan.length;
  await record();
  await expect(page).toHaveURL(/\/v\//, { timeout: 40_000 });
  await expect(page.getByRole("heading", { name: "Fix the total of an empty cart" })).toBeVisible({ timeout: 20_000 });
  expect(asked.plan).toHaveLength(plans + 1);
  await shot("done");
  await page.getByRole("tab", { name: "Transcript" }).click();
  await expect(page.getByRole("button", { name: /It should just say zero/ })).toBeVisible();
  asked.sound.length = asked.plan.length = 0;
});

test("a walkthrough becomes a transcript, captions and a handoff", async ({ page, browser }, info) => {
  const shot = async (name: string, on = page) =>
    info.attach(name, { body: await on.screenshot({ fullPage: true }), contentType: "image/png" });
  const bookmarks = [{ id: "1", at: 5, label: "bug", note: "NaN here" }];
  const path = await shareRecording(page, makeVideo(12, 1), 12, { bookmarks });

  // An owner without a transcript starts there.
  await shot("nothing-yet");
  await page.getByRole("button", { name: "Make a transcript" }).click();
  const second = page.getByRole("button", { name: /It should just say zero/ });
  await expect(second).toBeVisible({ timeout: 20_000 });

  // What was sent: small, mono, whole, and only sound.
  expect(asked.sound).toHaveLength(1);
  const fields = "format=duration:stream=codec_name,channels";
  const input = asked.sound[0];
  const found = JSON.parse(
    execFileSync("ffprobe", ["-v", "error", "-show_entries", fields, "-of", "json", "-"], { input }).toString(),
  );
  expect(found.streams).toEqual([{ codec_name: "opus", channels: 1 }]);
  expect(Number(found.format.duration)).toBeCloseTo(12, 0);
  expect(input.byteLength).toBeLessThan(12 * 8000);

  await second.click();
  await expect.poll(() => time(page)).toBeCloseTo(4, 1);
  await expect(page.locator("[aria-current=true]")).toContainText("say zero");
  await page.getByRole("button", { name: "Turn captions on" }).click();
  const caption = () =>
    video(page).evaluate((v: HTMLVideoElement) => (v.textTracks[0].activeCues?.[0] as VTTCue | undefined)?.getCueAsHTML().textContent);
  await expect.poll(caption).toBe("It should just say zero.");
  await shot("transcript");

  await second.hover();
  await page.getByRole("button", { name: "Correct the line at 00:04" }).click();
  await page.getByLabel("Line at 00:04").fill("It should say zero.");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: /It should say zero/ })).toBeVisible();
  await expect.poll(caption).toBe("It should say zero.");

  // The dialog shows what will be sent, and nothing is sent before a yes.
  await page.getByRole("tab", { name: "Handoff" }).click();
  await page.getByRole("button", { name: "Create a plan" }).click();
  const dialog = page.getByRole("dialog");
  for (const text of ["Cart total", "It should say zero.", "NaN here"]) await expect(dialog).toContainText(text);
  await shot("before-sending");
  expect(asked.plan).toHaveLength(0);
  await dialog.getByRole("button", { name: "Send and create plan" }).click();
  await expect(page.getByRole("heading", { name: "Fix the total of an empty cart" })).toBeVisible({ timeout: 15_000 });
  expect(asked.plan).toHaveLength(1);
  expect(asked.plan[0]).toContain("It should say zero.");
  await shot("plan");
  await page.getByRole("button", { name: "Go to 00:08" }).click();
  await expect.poll(() => time(page)).toBeCloseTo(8, 1);

  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await page.getByLabel("Goal").fill("Fix the cart total.");
  await shot("editing-plan");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Fix the cart total.")).toBeVisible();

  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.getByRole("button", { name: "Copy as Markdown" }).click();
  await expect(page.getByRole("button", { name: "Copied" })).toBeVisible();
  const text = await page.evaluate(() => navigator.clipboard.readText());
  expect(text).toContain("# Cart total\n\nFix the cart total.\n\n## Steps\n\n1. **Fix the total of an empty cart**");
  expect(text).toContain(`Seen at [00:00](${new URL(path, page.url())}?t=0), [00:05]`);
  expect(text).toContain("- [ ] An empty cart shows 0.");

  // Someone else sees the results, and none of the owner's buttons.
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const other = await phone.newPage();
  await other.goto(path);
  await expect(other.getByText("Fix the cart total.")).toBeVisible();
  await expect(other.getByRole("button", { name: /^(Edit|Remove|Create again)$/ })).toHaveCount(0);
  await shot("phone-plan", other);
  await other.getByRole("tab", { name: "Transcript" }).click();
  await expect(other.getByRole("button", { name: /It should say zero/ })).toBeVisible();
  await expect(other.getByRole("button", { name: /Correct|Remove/ })).toHaveCount(0);
  await shot("phone-transcript", other);
  expect(await other.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test("a video without speech sends nothing", async ({ page }) => {
  const before = asked.sound.length;
  await shareRecording(page, makeVideo(4, 1, "1280x720", "anullsrc=r=48000"), 4);
  await page.getByRole("button", { name: "Make a transcript" }).click();
  await expect(page.getByText("No speech found in this video.")).toBeVisible({ timeout: 20_000 });
  expect(asked.sound).toHaveLength(before);
});
