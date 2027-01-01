import { readFileSync } from "node:fs";
import { type Download, expect, test } from "@playwright/test";
import { addRecording, inspect, makeSecretVideo, makeVideo, readFrames } from "./tools/recordings";
import { shareRecording } from "./tools/share";

test.setTimeout(90_000);

const read = async (download: Download) => readFileSync(await download.path());
const SECRET = "password golden river 4827";

test("a recording is saved with its edits, without an account or an upload", async ({ page, isMobile }, info) => {
  test.skip(isMobile, "Editing is for computers.");
  const id = await addRecording(page, makeSecretVideo(SECRET), 10_000, {
    ...{ start: 2.5, end: 7.5 },
    masks: [{ id: "1", kind: "blur", x: 0.05, y: 0.42, width: 0.6, height: 0.16, start: 0, end: 10 }],
  });
  const sent: string[] = [];
  page.on("request", (request) => request.method() !== "GET" && sent.push(request.url()));
  await page.goto(`/edit/${id}`);
  await page.getByLabel("Title").fill("Cart: total/tax");
  await info.attach("before", { body: await page.screenshot(), contentType: "image/png" });

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download" }).click();
  await expect(page.getByText("Making your file. Keep this tab open.")).toBeVisible();
  await info.attach("making", { body: await page.screenshot(), contentType: "image/png" });
  const saved = await download;
  expect(saved.suggestedFilename()).toMatch(/^Cart.*tax\.mp4$/);
  const file = await read(saved);
  const made = inspect(file);
  expect(made.problems).toBe("");
  expect(Math.abs(made.seconds - 5)).toBeLessThan(0.1);
  const { texts } = readFrames(file, 15);
  expect(texts.some((text) => text.includes("Public heading"))).toBe(true);
  expect(texts.some((text) => /golden|river|4827/.test(text))).toBe(false);
  expect(sent).toEqual([]);

  // It can still be changed, and the next file has the change.
  await page.getByLabel("End", { exact: true }).fill("00:05.5");
  await page.keyboard.press("Enter");
  const second = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download" }).click();
  expect(Math.abs(inspect(await read(await second)).seconds - 3)).toBeLessThan(0.1);
});

test("viewers can download only when the owner allows it", async ({ page, browser, isMobile }, info) => {
  const path = await shareRecording(page, makeVideo(3, 1), 3);
  const allow = page.getByRole("switch", { name: "Allow downloads" });
  const sharing = page.getByRole("button", { name: "Sharing" });
  await sharing.click();
  await expect(allow).not.toBeChecked();

  const viewer = await browser.newContext(isMobile ? { viewport: { width: 390, height: 844 } } : {});
  const other = await viewer.newPage();
  await other.goto(path);
  await expect(other.getByRole("heading", { name: "Cart total" })).toBeVisible();
  const link = other.getByRole("link", { name: "Download" });
  await expect(link).toHaveCount(0);
  const file = `/api/v1/share/${path.slice(3)}/download`;
  expect((await viewer.request.get(file)).status()).toBe(404);

  await allow.click();
  await expect(allow).toBeChecked();
  await page.reload();
  await sharing.click();
  await expect(allow).toBeChecked();
  await info.attach("owner", { body: await page.screenshot({ fullPage: true }), contentType: "image/png" });

  await other.reload();
  await expect(link).toBeVisible();
  await info.attach("viewer", { body: await other.screenshot({ fullPage: true }), contentType: "image/png" });
  const download = other.waitForEvent("download");
  await link.click();
  const saved = await download;
  expect(saved.suggestedFilename()).toBe("Cart total.mp4");
  expect(inspect(await read(saved)).problems).toBe("");

  await allow.click();
  await expect(allow).not.toBeChecked();
  await expect.poll(async () => (await viewer.request.get(file)).status()).toBe(404);
  await viewer.close();
});
