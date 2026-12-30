import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { addRecording, makeVideo } from "./tools/recordings";

test("the next step is clear for local, private and shared recordings", async ({ page, context, isMobile }, info) => {
  test.setTimeout(60_000);
  const shot = async (name: string) => {
    // Menus and dialogs have finished opening by then.
    await page.waitForTimeout(300);
    await info.attach(name, { body: await page.screenshot({ fullPage: true }), contentType: "image/png" });
  };
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/library");
  await expect(page.getByRole("heading", { name: "Your recordings will appear here" })).toBeVisible();
  const title = page.getByRole("heading", { level: 1, name: "Recordings" });
  const before = await title.boundingBox();
  await shot("empty");

  const id = await addRecording(page, makeVideo(3, 1), 3_000);
  await page.reload();
  const main = page.getByRole("main");
  await expect.poll(() => main.locator("li img").evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(300);
  // The page doesn't jump when the first recording arrives.
  expect(await title.boundingBox()).toEqual(before);
  // On a phone the links are in the menu.
  if (!isMobile) await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Recordings" })).toHaveAttribute("aria-current", "page");
  await shot("local");
  await expect(main.getByRole("link", { name: /^Edit Recording from/ })).toHaveAttribute("href", `/edit/${id}`);

  await page.goto(`/sign-up?next=/edit/${id}`);
  await page.getByLabel("Name", { exact: true }).fill("Alexandra Ramanathan");
  await page.getByLabel("Email", { exact: true }).fill(`test-${randomUUID()}@example.com`);
  await page.getByLabel("Password", { exact: true }).fill("correct horse battery");
  await page.getByRole("button", { name: "Create account" }).click();
  await page.getByRole("combobox", { name: "Who can watch" }).click();
  await page.getByRole("option", { name: "Only you" }).click();
  await page.getByRole("button", { name: "Share", exact: true }).click();
  await expect(page.getByText("Your video is ready")).toBeVisible({ timeout: 30_000 });

  await page.goto("/library");
  await expect(main.getByRole("button", { name: "Copy link" })).toHaveCount(0);
  await shot("private");
  await page.getByRole("button", { name: /^More for/ }).click();
  await shot("menu");
  await page.getByRole("menuitem", { name: "Copy private link" }).click();
  await expect(page.getByText("Link copied. Only you can open it.")).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("/v/");

  await page.getByRole("button", { name: "Manage access" }).click();
  const dialog = page.getByRole("dialog", { name: "Manage access" });
  await dialog.getByRole("combobox", { name: "Who can watch" }).click();
  await shot("choosing");
  await page.getByRole("option", { name: "Link and password" }).click();
  await page.getByLabel("Password", { exact: true }).fill("open sesame");
  await shot("password");
  await page.getByRole("button", { name: "Save password" }).click();
  await expect(dialog.getByRole("combobox", { name: "Who can watch" })).toHaveText("Link and password");
  await shot("access");
  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(main.locator("li").getByText("Link and password").first()).toBeVisible();
  await expect(main.getByRole("button", { name: "Copy link" })).toBeVisible();

  await page.getByRole("button", { name: /^More for/ }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await expect(page.getByRole("alertdialog", { name: "Delete uploaded copy?" })).toContainText("The original stays on this computer.");
  await shot("deleting");
  await page.getByRole("button", { name: "Keep it" }).click();

  await page.goto("/account");
  await expect(page.getByRole("main").getByText("Alexandra Ramanathan")).toBeVisible();
  await shot("account");
  await page.getByRole("button", { name: "Sign out on every device" }).click();
  await shot("sign-out");
});

test("a browser that can't record says so before the click", async ({ page }, info) => {
  await page.addInitScript(() => {
    Object.defineProperty(MediaDevices.prototype, "getDisplayMedia", { value: undefined });
  });
  for (const path of ["/library", "/"]) {
    await page.goto(path);
    await expect(page.getByText(/^To record, open this/).last()).toBeVisible();
    await expect(page.getByRole("link", { name: "Start recording" })).toHaveCount(0);
    if (path === "/library") await info.attach("unsupported", { body: await page.screenshot(), contentType: "image/png" });
  }
});
