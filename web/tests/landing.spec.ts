import { expect, type Page, test } from "@playwright/test";

test("the film plays as the page opens, and its parts can be chosen", async ({ page }, info) => {
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(String(error)));
  page.on("response", (reply) => reply.status() >= 400 && problems.push(`${reply.status()} ${reply.url()}`));
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Bug reports you can watch");

  const demo = page.getByRole("region", { name: "Demo" });
  const film = demo.locator("video");
  const time = () => film.evaluate((now: HTMLVideoElement) => now.currentTime);
  // Nobody has scrolled yet.
  await expect(demo.getByRole("button", { name: /^Hide/ })).toBeInViewport();
  await expect.poll(time).toBeGreaterThan(0.2);
  await info.attach("hero", { body: await page.screenshot(), contentType: "image/png" });

  await demo.getByRole("button", { name: /^Assign/ }).click();
  await expect(demo.getByRole("button", { name: /^Assign/ })).toHaveAttribute("aria-current", "step");
  await demo.getByRole("button", { name: "Pause" }).click();
  await expect.poll(() => film.evaluate((now: HTMLVideoElement) => now.paused)).toBe(true);
  expect(problems).toEqual([]);
});

test("with less motion, the films wait for you", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  for (const film of await page.locator("video").all()) {
    await film.scrollIntoViewIfNeeded();
    expect(await film.evaluate((now: HTMLVideoElement) => now.paused)).toBe(true);
  }
  // The editor further down has its own.
  const plays = (inside: string) => page.locator(inside).getByRole("button", { name: "Play", exact: true }).count();
  await expect.poll(async () => (await plays("body")) - (await plays("#try"))).toBe(6);
});

test("the page fits, and each tool's film plays", async ({ page }) => {
  await page.goto("/");
  for (const film of await page.locator("#how video").all()) {
    await film.scrollIntoViewIfNeeded();
    await expect.poll(() => film.evaluate((now: HTMLVideoElement) => now.currentTime)).toBeGreaterThan(0.2);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
});

test("the editor on the page is the real one, and saves nothing", async ({ page, isMobile }) => {
  test.setTimeout(60_000);
  await page.goto("/");
  const editor = page.locator("#try");
  await editor.scrollIntoViewIfNeeded();
  await editor.getByRole("button", { name: "Hide", exact: true }).click();
  await expect(editor.getByRole("button", { name: /^Hide 2, .*Move with/ }).first()).toBeAttached();
  await editor.getByRole("button", { name: "Undo" }).click();
  await expect(editor.getByRole("button", { name: /^Hide 2, .*Move with/ })).toHaveCount(0);
  // Phones can't always make the file, and the other test covers how it looks there.
  if (isMobile) return;
  const saved = page.waitForEvent("download");
  await editor.getByRole("button", { name: "Download your version" }).click();
  expect((await saved).suggestedFilename()).toBe("My edit.mp4");
  await page.goto("/library");
  await expect(page.getByText("Record your first video")).toBeVisible();
});

/** As many screens into the seven steps. */
const scrollInto = (page: Page, screens: number) =>
  page.getByRole("region", { name: "How it works" }).evaluate((track, far) => {
    scrollTo(0, scrollY + track.getBoundingClientRect().top + far * innerHeight);
  }, screens);

test("scrolling goes through the seven steps, and ends at the button", async ({ page, isMobile }) => {
  await page.goto("/");
  const steps = page.getByRole("region", { name: "How it works" });
  const step = (name: string) => steps.getByRole("button", { name: new RegExp(`^\\d ${name}`) });
  await scrollInto(page, 0.1);
  await expect(steps.getByRole("heading", { name: "One recording." })).toBeVisible();
  await expect(step("Record")).toBeHidden();

  await scrollInto(page, 0.7);
  await expect(step("Record")).toHaveAttribute("aria-current", "step");
  // Each button is as big as the stage and cut to its colour, so aim at the name inside.
  const name = (of: string) => step(of).locator("[data-name]");
  await name("Share").click();
  await expect(step("Share")).toHaveAttribute("aria-current", "step");
  await expect(steps.locator("p", { hasText: "Send one link" })).toBeInViewport();

  // Pointing at a colour shows its step, without going there.
  if (!isMobile) {
    await name("Trim").hover();
    await expect(steps.locator("p", { hasText: "Cut the wait" })).toBeVisible();
    await expect(step("Share")).toHaveAttribute("aria-current", "step");
  }

  await scrollInto(page, 2.15);
  await expect(steps.getByRole("heading", { name: "Show someone the bug" })).toBeVisible();
  await expect(step("Share")).not.toHaveAttribute("aria-current");
  await expect(steps.getByRole("link", { name: "Start recording" })).toBeInViewport();
});

test("without a graphics chip, the prism is a picture and the light is flat", async ({ page }) => {
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
      return kind === "webgl2" ? null : Reflect.apply(get, this, [kind, ...rest]);
    } as typeof get;
  });
  await page.goto("/");
  await scrollInto(page, 1);
  const steps = page.getByRole("region", { name: "How it works" });
  await expect(steps.locator("img[src='/art/prism.webp']")).toBeVisible();
  await expect(steps.getByRole("img", { name: /glass prism/ })).toBeHidden();
  await expect(steps.locator("canvas:visible")).toHaveCount(0);
  await expect(steps.getByRole("button", { name: /Mark/ })).not.toHaveCSS("background-image", "none");
});
