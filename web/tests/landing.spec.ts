import { expect, test } from "@playwright/test";

// The glass needs a real graphics chip. Without one the page shows a still, and that test is skipped.
test.use({ launchOptions: { args: ["--enable-gpu"] } });

test("the demo opens, and a cover replaces what is under it", async ({ page }, info) => {
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(String(error)));
  page.on("response", (reply) => reply.status() >= 400 && problems.push(`${reply.status()} ${reply.url()}`));
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Show the bug.");
  await page.getByRole("button", { name: "Watch the demo" }).click();

  const view = page.getByRole("img", { name: /invented customer list/ });
  /** How many different colours there are where the emails are. */
  const colours = () =>
    view.evaluate((canvas: HTMLCanvasElement) => {
      const { data } = canvas.getContext("2d")!.getImageData(600, 250, 200, 350);
      return new Set(new Uint32Array(data.buffer)).size;
    });
  await expect.poll(colours).toBeGreaterThan(20);
  await page.getByRole("button", { name: "Cover the private parts" }).click();
  await expect.poll(colours).toBe(1);
  await page.getByRole("button", { name: "Look underneath" }).click();
  await expect(page.getByRole("status")).toContainText("Nothing there");
  expect(await colours()).toBe(1);

  const covers = page.getByRole("group", { name: /^Cover/ });
  await expect(covers).toHaveCount(2);
  const before = (await covers.first().boundingBox())!;
  await covers.first().focus();
  await page.keyboard.press("Shift+ArrowRight");
  await expect.poll(async () => (await covers.first().boundingBox())!.x).toBeGreaterThan(before.x);
  await page.keyboard.press("Delete");
  await expect(covers).toHaveCount(1);

  if (info.project.name === "desktop") {
    const box = (await view.boundingBox())!;
    await page.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.4);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.6, { steps: 5 });
    await page.mouse.up();
    await expect(covers).toHaveCount(2);
  }
  await info.attach("open", { body: await page.screenshot(), contentType: "image/png" });
  await page.getByRole("button", { name: "Close the demo" }).click();
  await expect(page.getByRole("button", { name: "Watch the demo" })).toBeFocused();
  await expect(view).toBeHidden();
  expect(problems).toEqual([]);
});

test("the page fits, and its pictures load", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("slider", { name: /Compare/ }).fill("20");
  await expect(page.getByRole("slider", { name: /Compare/ })).toHaveAttribute("aria-valuetext", "20% your recording");
  for (const picture of await page.locator("main img").all()) {
    await picture.scrollIntoViewIfNeeded();
    await expect.poll(() => picture.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
});

test("the glass returns after the graphics restart", async ({ page }) => {
  await page.goto("/");
  const glass = page.locator("canvas[data-live]");
  test.skip(!(await glass.waitFor({ timeout: 8000 }).then(() => true, () => false)), "No graphics chip here.");
  await glass.evaluate(async (canvas: HTMLCanvasElement) => {
    const restart = canvas.getContext("webgl2")!.getExtension("WEBGL_lose_context")!;
    restart.loseContext();
    setTimeout(() => restart.restoreContext(), 500);
  });
  await expect(glass).toHaveCount(0);
  await expect(glass).toHaveCount(1);
});
