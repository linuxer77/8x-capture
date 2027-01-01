import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { addRecording, makeVideo } from "./tools/recordings";
import { openSidebar } from "./tools/sidebar";

test("the next step is clear for local, private and shared recordings", async ({ page, context, isMobile }, info) => {
  test.setTimeout(60_000);
  const shot = async (name: string) => {
    // Menus and dialogs have finished opening by then.
    await page.waitForTimeout(300);
    await info.attach(name, { body: await page.screenshot({ fullPage: true }), contentType: "image/png" });
  };
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/library");
  await expect(page.getByRole("heading", { name: "Record your first video" })).toBeVisible();
  const title = page.getByRole("heading", { level: 1, name: "Videos" });
  const before = await title.boundingBox();
  await shot("empty");

  const id = await addRecording(page, makeVideo(3, 1), 3_000);
  await page.reload();
  const main = page.getByRole("main");
  await expect.poll(() => main.locator("li img").evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(300);
  // The page doesn't jump when the first recording arrives.
  expect(await title.boundingBox()).toEqual(before);
  await expect((await openSidebar(page)).getByRole("link", { name: "Videos" })).toHaveAttribute("aria-current", "page");
  if (isMobile) await page.keyboard.press("Escape");
  await shot("local");
  await expect(main.getByRole("link", { name: /^Recording from/ })).toHaveAttribute("href", `/edit/${id}`);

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

  await page.getByRole("button", { name: /^More for/ }).click();
  await page.getByRole("menuitem", { name: "Manage access" }).click();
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
    await expect(page.getByText(/^To record, open this/).first()).toBeVisible();
    await expect(page.getByRole("link", { name: "Start recording" })).toHaveCount(0);
    if (path === "/library") await info.attach("unsupported", { body: await page.screenshot(), contentType: "image/png" });
  }
});

test("anything can be found from anywhere, and the list stays a list", async ({ page, isMobile }) => {
  test.skip(isMobile, "It opens with the keyboard.");
  await page.goto("/library");
  const id = await addRecording(page, makeVideo(3, 1), 3_000);
  await page.reload();
  const main = page.getByRole("main");
  await main.getByRole("button", { name: "List" }).click();
  await page.reload();
  await expect(main.getByRole("button", { name: "List" })).toHaveAttribute("aria-pressed", "true");
  await expect(main.getByRole("link", { name: /^Recording from/ })).toBeVisible();

  await page.goto("/mcp");
  await expect(page.getByRole("button", { name: /^Search/ })).toBeVisible();
  await page.keyboard.press("Control+k");
  const search = page.getByRole("dialog", { name: "Search" });
  await search.getByRole("combobox").fill("recording from");
  await expect(search.getByRole("option", { name: /^Recording from/ })).toBeVisible();
  await search.getByRole("combobox").fill("no such thing");
  await expect(search.getByText("Nothing has that name.")).toBeVisible();
  await search.getByRole("combobox").fill("recording from");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(`/edit/${id}`);

  // Beside a video the sidebar waits to be asked for.
  await expect(page.getByRole("navigation", { name: "Main" })).not.toBeInViewport();
  await page.keyboard.press("Control+b");
  await expect(page.getByRole("navigation", { name: "Main" })).toBeInViewport();
});
