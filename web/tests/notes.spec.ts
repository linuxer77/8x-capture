import { execFileSync } from "node:child_process";
import { createServer, type Server } from "node:http";
import { expect, type Page, test } from "@playwright/test";
import { somethingToRecord } from "./tools/chrome";
import { makeSilentBug, makeVideo } from "./tools/recordings";
import { openNotes, shareRecording, signUp } from "./tools/share";
import { openSidebar } from "./tools/sidebar";

/**
 * Stands in for the outside services. `./check` starts the API with these
 * addresses, so nothing real is asked and nothing is spent.
 */
const PORT = 8090;
const asked: { sound: Buffer[]; plan: string[]; questions: string[] } = { sound: [], plan: [], questions: [] };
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
      const question = JSON.parse(body.toString()).response_format.json_schema.name === "answer";
      asked[question ? "questions" : "plan"].push(body.toString());
      const usage = { prompt_tokens: 10, completion_tokens: 10 };
      const reply = question ? { answer: "The total of an empty cart.", evidence: ["s2"] } : plan;
      const message = { role: "assistant", content: JSON.stringify(reply) };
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
  await expect(page.getByText("When you stop, you get a link.")).toBeVisible();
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
  await openNotes(page, "Handoff");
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
  await page.getByRole("tab", { name: "Transcript" }).click();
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
  await openNotes(page, "Handoff");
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
  await openNotes(other, "Handoff");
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
  await page.getByRole("tab", { name: "Transcript" }).click();
  await page.getByRole("button", { name: "Make a transcript" }).click();
  await expect(page.getByText("No speech found in this video.")).toBeVisible({ timeout: 20_000 });
  expect(asked.sound).toHaveLength(before);
});

test("a silent video can be read: copied from, searched and asked about", async ({ page, browser }, info) => {
  const shot = async (name: string, on = page) =>
    info.attach(name, { body: await on.screenshot({ fullPage: true }), contentType: "image/png" });
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  const { file, error } = await makeSilentBug(await page.context().newPage());
  await page.bringToFront();
  const path = await shareRecording(page, file, 8);
  await expect(page.getByRole("tab", { name: "On screen" })).toHaveCount(0);

  // Anyone with the link copies text from the picture, before anything was read.
  const guest = await (await browser.newContext({ permissions: ["clipboard-read", "clipboard-write"] })).newPage();
  const clip = () => guest.evaluate(() => navigator.clipboard.readText());
  const isPaused = () => video(guest).evaluate((v: HTMLVideoElement) => v.paused);
  // It's right about words. Brackets and quotes are sometimes misread.
  const sure = "TypeError: Cannot read properties of undefined";
  await guest.goto(new URL(path, page.url()).href);
  const began = Date.now();
  await guest.getByRole("button", { name: "Copy text" }).click();
  await shot("looking", guest);
  const text = guest.getByRole("group", { name: "Text in the picture" });
  await expect(text.getByRole("button", { name: /Harbor Goods/ })).toBeVisible({ timeout: 30_000 });
  info.annotations.push({ type: "first look in ms", description: `${Date.now() - began}` });
  await expect(text.getByRole("button", { name: /TypeError/ })).toHaveCount(0);

  // Playing puts the picture back. Later there's an error in it.
  await guest.keyboard.press("k");
  await expect(text).toHaveCount(0);
  await expect.poll(() => time(guest)).toBeGreaterThan(3.3);

  // Pausing is enough. The picture stays as it is, and a click beside the text plays on.
  const again = Date.now();
  await video(guest).click({ position: { x: 600, y: 420 } });
  const line = text.getByRole("button", { name: /TypeError/ });
  await expect(line).toBeVisible({ timeout: 10_000 });
  await line.click();
  await expect.poll(clip).toContain(sure);
  expect(await isPaused()).toBe(true);
  await shot("paused", guest);
  await guest.mouse.click((await video(guest).boundingBox())!.x + 600, (await video(guest).boundingBox())!.y + 420);
  await expect.poll(isPaused).toBe(false);
  await expect(text).toHaveCount(0);
  await guest.keyboard.press("t");
  await expect(line).toBeVisible({ timeout: 10_000 });
  info.annotations.push({ type: "next look in ms", description: `${Date.now() - again}` });
  expect(await isPaused()).toBe(true);
  await shot("lit", guest);

  // Its place is right over the letters in the picture.
  const picture = (await video(guest).boundingBox())!;
  const box = (await line.boundingBox())!;
  const scale = picture.width / error.wide;
  expect(Math.abs(box.x - picture.x - error.x * scale)).toBeLessThan(6);
  expect(Math.abs(box.width - error.width * scale)).toBeLessThan(14);

  // A click copies the line, two copy a word, and everything can be copied at once.
  await line.click();
  await expect(guest.getByRole("status").filter({ hasText: "Copied “TypeError" })).toBeVisible();
  expect(await clip()).toContain(sure);
  await shot("copied", guest);
  await line.locator("span").nth(3).dblclick();
  await expect.poll(clip).toBe("properties");
  const [from, to] = [(await line.locator("span").nth(1).boundingBox())!, (await line.locator("span").nth(2).boundingBox())!];
  await guest.mouse.move(from.x + 1, from.y + from.height / 2);
  await guest.mouse.down();
  await guest.mouse.move(to.x + to.width - 3, to.y + to.height / 2, { steps: 6 });
  await guest.mouse.up();
  await expect.poll(clip).toBe("Cannot read");
  await guest.getByRole("button", { name: "Copy all" }).click();
  await expect.poll(clip).toMatch(/Checkout[^]*TypeError: Cannot read/);
  expect(await isPaused()).toBe(true);
  await guest.setViewportSize({ width: 390, height: 844 });
  const small = { picture: (await video(guest).boundingBox())!, line: (await line.boundingBox())! };
  expect(Math.abs(small.line.x - small.picture.x - (error.x * small.picture.width) / error.wide)).toBeLessThan(6);
  await shot("phone", guest);
  await guest.keyboard.press("Escape");
  await expect(text).toHaveCount(0);
  await guest.context().close();

  // The owner has it read for search and AI.
  await openNotes(page, "Handoff");
  await page.getByRole("button", { name: "Read the screen" }).click();
  const find = page.getByRole("textbox", { name: "Find in this video" });
  await find.fill("typeerror", { timeout: 40_000 });
  await expect(page.getByRole("list", { name: "Matches" }).getByRole("listitem")).toHaveCount(1);
  await page.keyboard.press("Enter");
  await expect.poll(() => time(page)).toBeCloseTo(3, 0);
  await expect(page.locator("[data-found]")).toHaveCount(1);
  await shot("found");
  await find.fill("");
  await expect(page.locator("[data-found]")).toHaveCount(0);

  // The plan's dialog shows it, and the question brings it along.
  await openNotes(page, "Handoff");
  await page.getByRole("button", { name: "Create a plan" }).click();
  await expect(page.getByRole("region", { name: "What will be sent" })).toContainText(sure);
  await shot("sending");
  await page.getByRole("button", { name: "Cancel" }).click();
  await openNotes(page, "Ask AI");
  await page.getByRole("textbox", { name: "Your question" }).fill("What broke?");
  await page.keyboard.press("Enter");
  await expect(page.getByText("The total of an empty cart.")).toBeVisible();
  expect(asked.questions.pop()).toContain("TypeError: Cannot read");

  await page.getByRole("button", { name: "Remove text on screen" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Remove" }).click();
  await expect(page.getByRole("button", { name: "Read the screen" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Find in this video" })).toHaveCount(0);
});

test("a team watches a private video, asks about it, and lets an agent read it", async ({ page, browser }, info) => {
  const shot = async (name: string, on = page) =>
    info.attach(name, { body: await on.screenshot({ fullPage: true }), contentType: "image/png" });
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  const copied = () => page.evaluate(() => navigator.clipboard.readText());
  const path = await shareRecording(page, makeVideo(12, 1), 12);
  await openNotes(page, "Ask AI");
  await shot("ask-first");
  await expect(page.getByRole("button", { name: "Read the screen" })).toBeVisible();
  await page.getByRole("button", { name: "Go to transcript" }).click();
  await page.getByRole("button", { name: "Make a transcript" }).click();
  await expect(page.getByRole("button", { name: /It should just say zero/ })).toBeVisible({ timeout: 20_000 });

  // The transcript as Markdown, copied and as a file.
  await page.getByRole("button", { name: "Copy as Markdown" }).click();
  await expect.poll(copied).toContain(`- [00:04](${new URL(path, page.url())}?t=4) It should just say zero.`);
  const saving = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download .md" }).click();
  expect((await saving).suggestedFilename()).toMatch(/transcript\.md$/);

  await openNotes(page, "Ask AI");
  await page.getByRole("textbox", { name: "Your question" }).fill("What’s wrong?");
  await page.keyboard.press("Enter");
  await expect(page.getByText("The total of an empty cart.")).toBeVisible();
  await page.getByRole("tabpanel", { name: "Ask AI" }).getByRole("button", { name: "Go to 00:04" }).click();
  await expect.poll(() => time(page)).toBeCloseTo(4, 1);
  expect(asked.questions[0]).toContain("What’s wrong?");
  await shot("ask");

  await page.goto("/organizations");
  await shot("no-workspaces");
  await page.getByRole("textbox", { name: "Name" }).fill("Shop team");
  await page.getByRole("button", { name: "Create organization" }).click();
  await expect(page.getByRole("heading", { name: "Shop team" })).toBeVisible();
  await page.getByRole("button", { name: "Copy invite link" }).click();
  await expect.poll(copied).toContain("/join/");
  const invite = await copied();

  await page.goto("/library");
  await page.getByRole("button", { name: /^More for/ }).first().click();
  await page.getByRole("menuitem", { name: "Add to organization" }).click();
  await expect(page.getByRole("combobox", { name: "Organization" })).toContainText("Shop team");
  await shot("choose");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("In an organization")).toBeVisible();
  await page.goto(path);
  await page.getByRole("button", { name: "Sharing" }).click();
  await page.getByRole("combobox", { name: "Who can watch" }).click();
  await page.getByRole("option", { name: "Only you" }).click();

  // Someone invited, from the link to watching.
  const other = await (await browser.newContext({ storageState: undefined })).newPage();
  await other.goto(path);
  await expect(video(other)).toHaveCount(0);
  await signUp(other, new URL(invite).pathname);
  await expect(other.getByRole("button", { name: "Join organization" })).toBeVisible();
  await shot("join", other);
  await other.getByRole("button", { name: "Join organization" }).click();
  await expect(other.getByRole("tab", { name: /People/ })).toBeVisible();
  await shot("workspace", other);
  await other.goto(path);
  await expect(video(other)).toBeVisible();

  // A key an agent can use, until it's removed.
  await page.goto("/account");
  await (await openSidebar(page)).getByRole("link", { name: "MCP" }).click();
  await page.getByRole("textbox", { name: "Key name" }).fill("Laptop");
  await page.getByRole("button", { name: "Create key" }).click();
  await page.getByRole("button", { name: "Copy key" }).click();
  await expect.poll(copied).toMatch(/^cap_/);
  await shot("mcp");
  const read = async (key: string) =>
    page.request.post("/api/v1/mcp", {
      headers: { authorization: `Bearer ${key}` },
      data: { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "get_transcript", arguments: { video: path } } },
    });
  const key = await copied();
  expect(await (await read(key)).text()).toContain("It should just say zero.");
  await page.getByRole("button", { name: "Remove Laptop" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Remove" }).click();
  await expect(page.getByText("Never used")).toHaveCount(0);
  await expect.poll(async () => (await read(key)).status()).toBe(401);
  await other.context().close();
});
