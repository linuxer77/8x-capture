import { randomUUID } from "node:crypto";
import { expect, type Page, test } from "@playwright/test";
import type { Edits } from "../src/lib/edits";
import { makePrivateVideo } from "./tools/private";
import { addRecording, makeSecretVideo, readFrames } from "./tools/recordings";

test.skip(({ isMobile }) => isMobile, "Editing is for computers.");
test.setTimeout(120_000);

const savedEdits = (page: Page, id: string) =>
  page.evaluate(
    (id) =>
      new Promise<Edits>((resolve) => {
        const open = indexedDB.open("capture", 1);
        open.onsuccess = () => {
          const get = open.result.transaction("recordings").objectStore("recordings").get(id);
          get.onsuccess = () => {
            open.result.close();
            resolve(get.result.edits);
          };
        };
      }),
    id,
  );

type Place = { text: string; x: number; y: number; width: number; height: number };

/** The places that enough can be seen of to read. */
const readable = (places: Place[], masks: Edits["masks"]) =>
  places.filter(({ x, y, width, height }) => {
    // Counted in points across the words, since two boxes can cover them together.
    const points = Array.from({ length: 40 }, (_, at) => [x + (width * (at + 0.5)) / 40, y + height / 2]);
    const seen = points.filter(
      ([px, py]) => !masks.some((m) => px >= m.x && px <= m.x + m.width && py >= m.y && py <= m.y + m.height),
    );
    return seen.length > 4;
  });

test("finds private details, hides them, and shows the ones that are fine", { tag: "@scan" }, async ({ page, browser }, info) => {
  const { video, durationMs, at } = await makePrivateVideo(browser);
  const id = await addRecording(page, video, durationMs);
  const elsewhere: string[] = [];
  page.on("request", (request) => {
    if (request.method() !== "GET" || !request.url().startsWith(new URL(page.url()).origin)) elsewhere.push(request.url());
  });
  await page.goto(`/edit/${id}`);
  const started = Date.now();
  await page.getByRole("button", { name: "Find private details" }).click();
  await expect(page.getByRole("progressbar", { name: "Looking for private details" })).toBeVisible();
  await info.attach("looking", { body: await page.screenshot(), contentType: "image/png" });
  await expect(page.getByText(/^Found \d+ and hid/)).toBeVisible({ timeout: 90_000 });
  console.log(`looked through ${durationMs / 1000} s in ${(Date.now() - started) / 1000} s`);
  await page.waitForTimeout(300);
  await info.attach("found", { body: await page.screenshot({ fullPage: true }), contentType: "image/png" });

  const { masks } = await savedEdits(page, id);
  const open = new Map<string, number[]>();
  for (let time = 0.05; time < durationMs / 1000; time += 0.1) {
    const now = masks.filter(({ start, end }) => start <= time && end >= time);
    for (const { text } of readable(at(time), now)) open.set(text, [...(open.get(text) ?? []), Number(time.toFixed(2))]);
  }
  expect([...open]).toEqual([]);
  expect(elsewhere).toEqual([]);

  // One that's fine to show. Undo hides it again.
  const list = page.getByRole("main").getByRole("listitem");
  await expect(list).toHaveCount(7);
  const email = page.getByRole("switch", { name: "Hide maren.holt@northpier.example" });
  await email.click();
  await expect(email).not.toBeChecked();
  expect((await savedEdits(page, id)).masks.length).toBeLessThan(masks.length);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(email).toBeChecked();
  await email.click();
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.getByRole("button", { name: "Find private details" })).toBeVisible();

  await page.evaluate(
    (email) =>
      fetch("/api/v1/auth/signup", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: "Priya", email, password: "correct horse battery" }),
      }),
    `${randomUUID()}@example.com`,
  );
  await page.getByRole("button", { name: "Share", exact: true }).click();
  await expect(page.getByText("Your video is ready")).toBeVisible({ timeout: 60_000 });
  const path = await page.getByRole("link", { name: "Open" }).getAttribute("href");
  const { url } = await (await page.request.get(`/api/v1/share/${path!.slice(3)}`)).json();
  const { texts } = readFrames(await (await page.request.get(url)).body(), 5);
  const all = texts.join("\n");
  expect(all).toContain("Weekly report");
  expect(all).toContain("maren.holt");
  for (const hidden of [/tidewater/i, /7700/, /4242/, /harbor:|tR4w/, /hb_live|9fQ2/, /copper|lantern/i]) {
    expect(all).not.toMatch(hidden);
  }
});

test("what's private in a frozen picture is hidden for as long as it's held", { tag: "@scan" }, async ({ page, browser }) => {
  const { video, durationMs, at } = await makePrivateVideo(browser);
  // Frozen while the page scrolls, between two of the moments that are looked at.
  const [start, end] = [3.75, 6];
  const id = await addRecording(page, video, durationMs, { freezes: [{ start, end }] });
  await page.goto(`/edit/${id}`);
  await page.getByRole("button", { name: "Find private details" }).click();
  await expect(page.getByText(/^Found \d+ and hid/)).toBeVisible({ timeout: 90_000 });
  await page.waitForTimeout(300);
  const { masks } = await savedEdits(page, id);
  expect(at(start).length).toBeGreaterThan(2);
  for (let time = start; time < end; time += 0.1) {
    const now = masks.filter((mask) => [start, time].some((moment) => mask.start <= moment && mask.end >= moment));
    expect(readable(at(start), now), `at ${time.toFixed(2)}`).toEqual([]);
  }
});

test("nothing private, and cancelling", { tag: "@scan" }, async ({ page }) => {
  const id = await addRecording(page, makeSecretVideo("The weather is nice"), 10_000);
  await page.goto(`/edit/${id}`);
  await page.getByRole("button", { name: "Find private details" }).click();
  await page.getByRole("button", { name: "Cancel" }).click();
  await page.getByRole("button", { name: "Find private details" }).click();
  await expect(page.getByText("Nothing found.")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText("It can miss things.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Undo" })).toBeDisabled();
});

test("a model that can't be downloaded is explained", { tag: "@scan" }, async ({ page }) => {
  await page.context().route("**/flinch/*.onnx", (route) => route.abort());
  const id = await addRecording(page, makeSecretVideo("The weather is nice"), 10_000);
  await page.goto(`/edit/${id}`);
  await page.getByRole("button", { name: "Find private details" }).click();
  await expect(page.getByText("The search stopped. Nothing was changed.")).toBeVisible();
  await page.context().unroute("**/flinch/*.onnx");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText("Nothing found.")).toBeVisible({ timeout: 60_000 });
});
