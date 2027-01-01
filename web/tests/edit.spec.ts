import { randomUUID } from "node:crypto";
import { expect, type Page, test } from "@playwright/test";
import { somethingToRecord } from "./tools/chrome";
import { addRecording, frameColours, inspect, makeSecretVideo, readFrames } from "./tools/recordings";

test.skip(({ isMobile }) => isMobile, "Editing is for computers.");
test.setTimeout(90_000);
test.use({
  launchOptions: { args: ["--auto-select-tab-capture-source-by-title=Something to record"] },
});

const SECRET = "password golden river 4827";
const signUp = (page: Page) =>
  page.evaluate(
    (email) =>
      fetch("/api/v1/auth/signup", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: "Priya", email, password: "correct horse battery" }),
      }).then((response) => response.ok),
    `${randomUUID()}@example.com`,
  );

async function sharedFile(page: Page) {
  await page.getByRole("button", { name: "Share", exact: true }).click();
  await expect(page.getByText("Your video is ready")).toBeVisible({ timeout: 60_000 });
  const path = await page.getByRole("link", { name: "Open" }).getAttribute("href");
  const shared = await (await page.request.get(`/api/v1/share/${path!.slice(3)}`)).json();
  return { shared, file: await (await page.request.get(shared.url)).body() };
}

const mask = { x: 0.05, y: 0.42, width: 0.6, height: 0.16, start: 0, end: 10 };

for (const kind of ["blur", "box"]) {
  test(`${kind}: hidden text and trimmed footage are not in the shared file`, async ({ page }) => {
    const original = makeSecretVideo(SECRET);
    const id = await addRecording(page, original, 10_000, {
      ...{ start: 2.5, end: 7.5 },
      masks: [{ ...mask, id: "1", kind }],
    });
    await signUp(page);
    const sent: string[] = [];
    page.on("request", (request) => {
      if (/partNumber=/.test(request.url())) sent.push(request.url());
    });
    await page.goto(`/edit/${id}`);
    const { shared, file } = await sharedFile(page);
    expect(sent.length).toBe(1);
    expect(shared.duration_ms).toBe(5000);

    const made = inspect(file);
    expect(made.problems).toBe("");
    expect(made.video.codec_name).toBe("h264");
    expect(Math.abs(made.seconds - 5)).toBeLessThan(0.1);

    const before = readFrames(original, 30);
    expect(before.texts.some((text) => text.includes(SECRET))).toBe(true);
    const after = readFrames(file);
    console.log(`${kind}: read ${after.texts.length} frames, cut beep at ${after.beep.toFixed(4)}`);
    expect(after.texts.length).toBeLessThanOrEqual(151);
    expect(after.texts.every((text) => /Public heading/.test(text))).toBe(true);
    for (const text of after.texts) {
      const letters = text.replace("Public heading", "").replace(/[^a-z0-9]/gi, "");
      expect(letters.length, text).toBeLessThan(6);
    }
    // The parts cut off were red with a high beep. None of either is left.
    expect(after.colours.every(([, green]) => green > 200)).toBe(true);
    expect(before.colours.some(([, green]) => green < 50)).toBe(true);
    expect(before.beep).toBeGreaterThan(0.2);
    expect(after.beep).toBeLessThan(0.005);
  });
}

test("the editor by hand: hide, highlight, trim, bookmark, undo, and what's shared matches", async ({ page, browser }, info) => {
  const id = await addRecording(page, makeSecretVideo(SECRET), 10_000);
  await page.goto(`/edit/${id}`);
  const picture = page.getByRole("img", { name: "The video with your changes" });
  await expect(picture).toBeVisible();
  const box = (await picture.boundingBox())!;
  const at = (x: number, y: number) => [box.x + x * box.width, box.y + y * box.height] as const;
  const seek = async (seconds: number) => {
    await page.locator("section video").first().evaluate(
      (video: HTMLVideoElement, to) =>
        new Promise((resolve) => {
          video.addEventListener("seeked", () => setTimeout(resolve, 100), { once: true });
          video.currentTime = to;
        }),
      seconds,
    );
  };

  await page.getByRole("button", { name: "Hide", exact: true }).click();
  const hide = page.getByRole("button", { name: /^Hide 1\. Move/ });
  await expect(hide).toBeVisible();
  // Dragged by its middle, then pulled larger by a corner.
  await page.mouse.move(...at(0.5, 0.5));
  await page.mouse.down();
  await page.mouse.move(...at(0.3, 0.52), { steps: 5 });
  await page.mouse.up();
  const moved = (await hide.boundingBox())!;
  expect(Math.abs(moved.x - at(0.15, 0)[0])).toBeLessThan(2);
  await page.mouse.move(...at(0.45, 0.6));
  await page.mouse.down();
  await page.mouse.move(...at(0.7, 0.62), { steps: 5 });
  await page.mouse.up();
  const pulled = (await hide.boundingBox())!;
  expect(Math.abs(pulled.width - 0.55 * box.width)).toBeLessThan(3);
  await page.keyboard.press("Control+z");
  expect(Math.abs((await hide.boundingBox())!.width - moved.width)).toBeLessThan(2);
  await page.keyboard.press("Control+Shift+z");
  expect(Math.abs((await hide.boundingBox())!.width - pulled.width)).toBeLessThan(2);
  await hide.focus();
  for (let press = 0; press < 10; press++) await page.keyboard.press("Shift+ArrowLeft");
  expect(Math.abs((await hide.boundingBox())!.x - (pulled.x - (100 / 1280) * box.width))).toBeLessThan(2);
  await info.attach("hide", { body: await page.screenshot(), contentType: "image/png" });

  await page.keyboard.press("Escape");
  await page.getByRole("textbox", { name: "Start" }).fill("2.5");
  await page.keyboard.press("Enter");
  await page.getByRole("slider", { name: "Trim, end" }).focus();
  for (let press = 0; press < 2; press++) await page.keyboard.press("Shift+ArrowLeft");
  await expect(page.getByRole("textbox", { name: "End" })).toHaveValue("00:08.0");
  await page.getByRole("textbox", { name: "End" }).fill("nonsense");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Type a time like 1:23.4")).toBeVisible();
  await page.keyboard.press("Escape");

  await seek(5);
  await page.getByRole("button", { name: "Highlight", exact: true }).click();
  await page.mouse.move(...at(0.5, 0.5));
  await page.mouse.down();
  await page.mouse.move(...at(0.25, 0.16), { steps: 4 });
  await page.mouse.up();
  await page.getByRole("button", { name: "Bug", exact: true }).click();
  await page.getByRole("textbox", { name: "Note" }).fill("The total is wrong");
  await page.keyboard.press("Tab");
  await info.attach("editor", { body: await page.screenshot({ fullPage: true }), contentType: "image/png" });

  // Everything is still there after signing up and a reload.
  await signUp(page);
  await page.reload();
  await expect(page.getByRole("button", { name: /^Hide 1, 00:00.0 to 00:10.0/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Highlight 1, 00:05.0 to 00:08.0/ })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Start" })).toHaveValue("00:02.5");
  await page.getByRole("button", { name: /^Bug at/ }).click();
  await expect(page.getByRole("textbox", { name: "Note" })).toHaveValue("The total is wrong");
  await page.keyboard.press("Escape");

  // The preview, at three moments, against the same moments in the shared file.
  const grab = (target: Page, selector: string) =>
    target.locator(selector).first().evaluate((source: HTMLVideoElement | HTMLCanvasElement) => {
      const paper = new OffscreenCanvas(160, 90).getContext("2d")!;
      paper.drawImage(source, 0, 0, 160, 90);
      return [...paper.getImageData(0, 0, 160, 90).data];
    });
  const moments = [3, 5.5, 7];
  const previews = [];
  for (const moment of moments) {
    await seek(moment);
    previews.push(await grab(page, "canvas"));
  }
  const { shared, file } = await sharedFile(page);
  expect(shared.bookmarks).toEqual([{ at_ms: 2500, label: "bug", note: "The total is wrong" }]);
  await info.attach("locked", { body: await page.screenshot({ fullPage: true }), contentType: "image/png" });

  const viewer = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  await viewer.goto((await page.getByRole("link", { name: "Open" }).getAttribute("href"))!);
  await viewer.getByRole("button", { name: /Bug.*The total is wrong/ }).last().click();
  await expect.poll(() => viewer.locator("section video").evaluate((video: HTMLVideoElement) => video.currentTime)).toBe(2.5);
  // The note can be read where it was made: when its mark is pressed, and as the video plays past it.
  const card = viewer.locator("[data-card]");
  await expect(card).toContainText("The total is wrong");
  await viewer.getByRole("slider", { name: "Position" }).press("Home");
  await expect(card).toHaveCount(0);
  await viewer.getByRole("button", { name: "Bug at 00:02: The total is wrong" }).click();
  await expect(card).toContainText("The total is wrong");
  await info.attach("bookmarks", { body: await viewer.screenshot(), contentType: "image/png" });

  await viewer.route("**/exported.mp4", (route) => route.fulfill({ body: file, contentType: "video/mp4" }));
  for (const [index, moment] of moments.entries()) {
    await viewer.evaluate(async (to) => {
      const src = URL.createObjectURL(await (await fetch("/exported.mp4")).blob());
      const video = Object.assign(document.createElement("video"), { id: "check", src, muted: true });
      document.getElementById("check")?.remove();
      document.body.prepend(video);
      await new Promise((resolve) => (video.onloadeddata = resolve));
      await new Promise((resolve) => ((video.onseeked = resolve), (video.currentTime = to)));
      await new Promise((resolve) => setTimeout(resolve, 200));
    }, moment - 2.5 + 0.01);
    const exported = await grab(viewer, "#check");
    const difference = previews[index].reduce((sum, value, at) => sum + Math.abs(value - exported[at]), 0) / exported.length;
    console.log(`at ${moment}s the preview and the file differ by ${difference.toFixed(2)} of 255`);
    expect(difference).toBeLessThan(3);
  }

  await page.getByRole("button", { name: "Edit again" }).click();
  await expect(page.getByRole("button", { name: "Hide", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Share", exact: true })).toBeVisible();
});

test("bookmarks made while recording land on the right moment, after a pause and a trim", async ({ page }, info) => {
  const source = await page.context().newPage();
  await somethingToRecord(source);
  const paint = (colour: string) =>
    source.evaluate((colour) => (document.documentElement.style.background = colour), colour);
  await page.goto("/record");
  await signUp(page);
  const floating = page.context().waitForEvent("page");
  await page.getByRole("button", { name: "Choose what to record" }).click();
  const controls = await floating;
  const timer = page.getByRole("timer");
  await expect(timer).toHaveText("00:02", { timeout: 10_000 });

  await Promise.all([paint("rgb(255, 0, 0)"), controls.getByRole("button", { name: "Bug" }).click()]);
  await expect(controls.getByText(/^Saved 00:0/)).toBeVisible();
  // A note can be typed straight away, or left out.
  await controls.keyboard.type("Total is wrong");
  await info.attach("controls", { body: await controls.screenshot(), contentType: "image/png" });
  await info.attach("recording", { body: await page.screenshot(), contentType: "image/png" });
  await controls.keyboard.press("Enter");
  await expect(controls.getByText(/^Saved 00:0/)).toBeHidden();
  await controls.getByRole("button", { name: "Pause" }).click();
  await page.waitForTimeout(1500);
  await controls.getByRole("button", { name: "Resume" }).click();
  await page.waitForTimeout(1500);
  await page.locator("body").focus();
  await Promise.all([paint("rgb(0, 0, 255)"), page.keyboard.press("d")]);
  await page.waitForTimeout(1000);
  await controls.getByRole("button", { name: "Stop" }).click();
  await expect(page).toHaveURL(/\/edit\//);
  await expect(page.getByRole("button", { name: /^Bug at/ })).toBeVisible();
  await page.getByRole("textbox", { name: "Start" }).fill("1");
  await page.keyboard.press("Enter");

  const { shared, file } = await sharedFile(page);
  const frames = frameColours(file);
  const red = frames.find(({ colour: [r, , b] }) => r > 200 && b < 60)!.time;
  const blue = frames.find(({ colour: [r, , b] }) => b > 200 && r < 60)!.time;
  const [bug, decision] = shared.bookmarks;
  console.log(`bug: marked ${bug.at_ms / 1000}, seen ${red}. decision: marked ${decision.at_ms / 1000}, seen ${blue}`);
  expect([bug.label, decision.label]).toEqual(["bug", "decision"]);
  expect([bug.note, decision.note]).toEqual(["Total is wrong", ""]);
  expect(Math.abs(bug.at_ms / 1000 - red)).toBeLessThan(0.5);
  expect(Math.abs(decision.at_ms / 1000 - blue)).toBeLessThan(0.5);
});

test("a right-click on the video opens our menu, for that spot or what's on it", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const id = await addRecording(page, makeSecretVideo(SECRET), 10_000);
  await page.goto(`/edit/${id}`);
  const video = page.getByRole("img", { name: "The video with your changes" });
  await expect(page.getByText("/ 00:10")).toBeVisible();
  const box = (await video.boundingBox())!;
  const at = { x: box.width * 0.7, y: box.height * 0.7 };
  const choose = async (name: string, target = video, position: typeof at | null = at) => {
    await target.click({ button: "right", position: position ?? undefined });
    await page.getByRole("menuitem", { name }).click();
  };

  await choose("Hide this spot");
  const hidden = page.getByRole("button", { name: /^Hide 1\. / });
  const place = (await hidden.boundingBox())!;
  expect(Math.abs(place.x + place.width / 2 - box.x - at.x)).toBeLessThan(3);
  expect(Math.abs(place.y + place.height / 2 - box.y - at.y)).toBeLessThan(3);

  await choose("Use a solid box", hidden, null);
  await expect(page.getByRole("combobox", { name: "Hide with" })).toHaveText(/Solid box/);

  await choose("Copy this frame", video, { x: 20, y: 20 });
  await expect(page.getByText("Frame copied")).toBeVisible();
  const covered = await page.evaluate(async () => {
    const [copy] = await navigator.clipboard.read();
    const picture = await createImageBitmap(await copy.getType("image/png"));
    const paper = new OffscreenCanvas(picture.width, picture.height).getContext("2d")!;
    paper.drawImage(picture, 0, 0);
    return [...paper.getImageData(picture.width * 0.7, picture.height * 0.7, 1, 1).data.slice(0, 3)];
  });
  expect(Math.max(...covered)).toBeLessThan(60);

  await choose("Remove", hidden, null);
  await expect(hidden).toHaveCount(0);
  await choose("Mark as bug");
  await expect(page.getByRole("button", { name: /^Bug at/ })).toBeVisible();
});

test("drawings made in the editor are in the shared video, for as long as they're shown", async ({ page }, info) => {
  const id = await addRecording(page, makeSecretVideo(SECRET), 10_000, { start: 2.5, end: 7.5 });
  await signUp(page);
  await page.goto(`/edit/${id}`);
  await page.getByRole("button", { name: "Draw", exact: true }).click();
  const surface = page.getByRole("img", { name: "Draw on the picture" });
  const stroke = async (from: [number, number], to: [number, number]) => {
    const box = (await surface.boundingBox())!;
    await page.mouse.move(box.x + from[0] * box.width, box.y + from[1] * box.height);
    await page.mouse.down();
    await page.mouse.move(box.x + to[0] * box.width, box.y + to[1] * box.height, { steps: 12 });
    await page.mouse.up();
  };
  await page.getByRole("button", { name: "Box", exact: true }).click();
  // Over the top left corner, which is the part of the shared file that's checked below.
  await stroke([0.01, 0.01], [0.5, 0.5]);
  await page.getByRole("button", { name: "Pen", exact: true }).click();
  await page.getByRole("button", { name: "Blue" }).click();
  await stroke([0.6, 0.6], [0.9, 0.9]);
  await page.getByRole("button", { name: "Undo" }).click();
  await page.getByRole("button", { name: "Arrow", exact: true }).click();
  await stroke([0.8, 0.8], [0.55, 0.55]);
  await info.attach("drawing", { body: await page.screenshot(), contentType: "image/png" });
  await page.keyboard.press("Escape");
  await expect(surface).toHaveCount(0);

  // The one that was undone is gone. The others can still be changed.
  await expect(page.getByRole("button", { name: /^Remove (Pen|Arrow|Box)/ })).toHaveCount(2);
  await page.getByRole("button", { name: /^Box 1, 00:02.5 to 00:06.5/ }).focus();
  await page.getByRole("textbox", { name: "End" }).fill("4.5");
  await page.keyboard.press("Enter");
  await info.attach("editor", { body: await page.screenshot(), contentType: "image/png" });

  const { file } = await sharedFile(page);
  const red = frameColours(file).filter(({ colour: [r, g] }) => r - g > 40).map(({ time }) => time);
  expect(red[0]).toBeLessThan(0.1);
  expect(Math.abs(red.at(-1)! - 2)).toBeLessThan(0.15);
});
