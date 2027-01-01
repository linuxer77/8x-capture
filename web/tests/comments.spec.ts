import { expect, test } from "@playwright/test";
import { makeVideo } from "./tools/recordings";
import { shareRecording } from "./tools/share";

test.skip(({ isMobile }) => isMobile, "Sharing starts on a computer.");
test.setTimeout(60_000);
test.use({ actionTimeout: 10_000 });

test("two people talk at 00:14, one without an account", async ({ page, browser }, info) => {
  const path = await shareRecording(page, makeVideo(20, 1), 20);
  const context = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
  const sam = await (await browser.newContext(context)).newPage();
  sam.on("dialog", () => expect("a script").toBe("text"));
  await sam.goto(`${path}?t=14`);
  await expect(sam.getByText("Comment at 00:14")).toBeVisible();

  const script = `<img src=x onerror="alert(1)"><script>alert(1)</script>`;
  await sam.getByLabel("Comment at 00:14").fill(script);
  await sam.getByRole("button", { name: "Comment", exact: true }).click();
  await expect(sam.getByText("Enter your name.")).toBeVisible();
  await sam.getByLabel("Your name").fill("Sam");
  await sam.getByRole("button", { name: "Comment", exact: true }).click();
  await expect(sam.getByText(script)).toBeVisible();
  await expect(sam.getByLabel("Comment at 00:14")).toHaveValue("");
  await sam.getByRole("button", { name: "Celebration" }).click();
  await expect(sam.getByRole("button", { name: "Delete reaction by Sam at 00:14" })).toBeVisible();

  // It arrives by itself on the other side, and on the timeline.
  await page.getByRole("tab", { name: /Comments/ }).click();
  await expect(page.getByText(script)).toBeVisible();
  await page.getByRole("button", { name: "2 comments from 00:14" }).click();
  await expect(page.getByText("Comment at 00:14")).toBeVisible();
  await page.getByLabel("Comment at 00:14").fill("Got it.");
  // It stays at 00:14 when the video moves on.
  await page.getByLabel("Position").press("Home");
  await expect(page.getByText("00:00 /")).toBeVisible();
  await page.getByRole("button", { name: "Comment", exact: true }).click();
  await expect(sam.getByRole("listitem").filter({ hasText: "Got it." })).toContainText("00:14", {
    timeout: 10_000,
  });
  await expect(sam.getByText("Owner, ")).toBeVisible();
  await info.attach("owner", { body: await page.screenshot({ fullPage: true }), contentType: "image/png" });
  await info.attach("guest", { body: await sam.screenshot({ fullPage: true }), contentType: "image/png" });
  expect(await sam.evaluate(() => document.documentElement.scrollWidth)).toBe(390);

  // A guest can delete only their own.
  await expect(sam.getByRole("button", { name: /^Delete/ })).toHaveCount(2);
  await sam.reload();
  await sam.getByLabel(/^Comment at/).fill("One more");
  await expect(sam.getByLabel("Your name")).toHaveValue("Sam");
  await sam.getByRole("button", { name: "Delete comment by Sam at 00:14" }).click();
  await expect(sam.getByText(script)).toHaveCount(0);

  await page.getByRole("button", { name: "Sharing" }).click();
  await page.getByRole("switch", { name: "Allow comments" }).click();
  await expect(page.getByText("Comments are off.")).toBeVisible();
  await sam.reload();
  await expect(sam.getByRole("heading", { name: "Cart total" })).toBeVisible();
  await expect(sam.getByText("Got it.")).toHaveCount(0);
});
