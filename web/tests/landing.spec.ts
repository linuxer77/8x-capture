import { expect, test } from "@playwright/test";

// The glass needs a real graphics chip. Without one the page shows a still, and that test is skipped.
test.use({ launchOptions: { args: ["--enable-gpu"] } });

test("scrolling opens the demo, and a cover replaces what is under it", async ({ page }, info) => {
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(String(error)));
  page.on("response", (reply) => reply.status() >= 400 && problems.push(`${reply.status()} ${reply.url()}`));
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Show the bug.");

  const view = page.getByRole("img", { name: /invented customer list/, includeHidden: true });
  const at = () => page.locator("video[loop]").evaluate((video: HTMLVideoElement) => video.currentTime);
  const scroll = (top: number) => page.evaluate((to) => scrollTo({ top: to, behavior: "instant" }), top);
  await expect(view).toBeHidden();
  // The first bit of scrolling starts it, small. More scrolling makes it grow.
  await scroll(150);
  await expect.poll(at).toBeGreaterThan(0.2);
  await page.waitForTimeout(600);
  const small = (await view.boundingBox())!.width;
  await scroll(await page.evaluate(() => document.querySelector("[aria-label=Demo]")!.getBoundingClientRect().top + scrollY + innerHeight * 0.55));
  await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
  await expect.poll(async () => (await view.boundingBox())!.width).toBeGreaterThan(small * 1.3);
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
  // Paused by hand, it stays paused. Scrolling back closes it.
  await page.getByRole("button", { name: "Pause" }).click();
  await scroll(0);
  await expect(view).toBeHidden();
  await scroll(200);
  await page.waitForTimeout(400);
  expect(await page.locator("video[loop]").evaluate((video: HTMLVideoElement) => video.paused)).toBe(true);
  expect(problems).toEqual([]);
});

test("with less motion, the demo is open and waits for you", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Play", exact: true })).toBeVisible();
  expect(await page.locator("video[loop]").evaluate((video: HTMLVideoElement) => video.paused)).toBe(true);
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

test("a slow computer keeps the glass after scrolling down and back", async ({ page }) => {
  // Every frame seems to take three times as long.
  await page.addInitScript(() => {
    const real = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (step) => real((time) => step(time * 3));
  });
  await page.goto("/");
  const glass = page.locator("canvas[data-live]");
  test.skip(!(await glass.waitFor({ timeout: 8000 }).then(() => true, () => false)), "No graphics chip here.");
  const width = () => glass.evaluate((canvas: HTMLCanvasElement) => canvas.width);
  await expect.poll(width).toBeGreaterThan(300);
  for (const top of [300, 700, 0]) {
    await page.evaluate((to) => scrollTo({ top: to, behavior: "instant" }), top);
    await page.waitForTimeout(3500);
  }
  await expect(glass).toBeVisible();
  await expect(page.locator('img[src="/demo/glass.webp"]')).toHaveCount(0);
});
