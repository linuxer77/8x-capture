import { expect, test } from "@playwright/test";
import { makeVideo } from "./tools/recordings";
import { shareRecording } from "./tools/share";

test.skip(({ isMobile }) => isMobile, "Sharing starts on a computer.");
test.setTimeout(60_000);
test.use({ actionTimeout: 10_000 });

const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };

test("a password hides the video until it's entered", async ({ page, browser }, info) => {
  const path = await shareRecording(page, makeVideo(3, 1), 3);
  await page.getByRole("button", { name: "Sharing" }).click();
  const who = page.getByRole("combobox", { name: "Who can watch" });
  const setPassword = async (item: string, password: string) => {
    await who.click();
    await page.getByRole("option", { name: item }).click();
    await page.getByRole("dialog", { name: / password$/ }).getByLabel("Password", { exact: true }).fill(password);
    if (item.startsWith("Link")) await info.attach("setting", { body: await page.screenshot(), contentType: "image/png" });
    await page.getByRole("button", { name: "Save password" }).click();
    await expect(page.getByRole("dialog", { name: / password$/ })).toHaveCount(0);
  };
  await setPassword("Link and password", "open sesame");
  await expect(who).toContainText("Link and password");

  const other = await (await browser.newContext(phone)).newPage();
  const response = await other.goto(path);
  expect(await response!.text()).not.toContain("Cart total");
  await expect(other.getByRole("heading", { name: "This video has a password" })).toBeVisible();
  const field = other.getByLabel("Password", { exact: true });
  await field.fill("open sesame?");
  await other.getByRole("button", { name: "Watch video" }).click();
  await expect(other.getByText("That password isn't right.").first()).toBeVisible();
  await info.attach("locked", { body: await other.screenshot(), contentType: "image/png" });
  await field.fill("open sesame");
  await other.keyboard.press("Enter");
  await expect(other.getByRole("heading", { name: "Cart total" })).toBeVisible();
  await other.reload();
  await expect(other.getByRole("heading", { name: "Cart total" })).toBeVisible();

  await setPassword("Change password…", "another one");
  await other.reload();
  await expect(other.getByRole("heading", { name: "This video has a password" })).toBeVisible();
});

test("the owner chooses when a video expires", async ({ page, browser }, info) => {
  const path = await shareRecording(page, makeVideo(3, 1), 3);
  const sharing = page.getByRole("button", { name: "Sharing" });
  await sharing.click();
  const expiry = page.getByRole("combobox", { name: "When it expires" });
  const choose = async (item: string) => {
    await expiry.click();
    await page.getByRole("option", { name: item }).click();
  };
  await expect(expiry).toHaveText("Never expires");
  await choose("In 24 hours");
  await expect(expiry).toHaveText(/^Expires tomorrow at /);
  await info.attach("owner", { body: await page.screenshot(), contentType: "image/png" });

  const other = await (await browser.newContext(phone)).newPage();
  await other.goto(path);
  await expect(other.getByText(/, until tomorrow at /)).toBeVisible();
  await info.attach("viewer", { body: await other.screenshot(), contentType: "image/png" });

  await choose("On a date…");
  const dialog = page.getByRole("dialog", { name: "Choose when it expires" });
  await dialog.getByLabel("Date and time").fill("2020-01-01T10:00");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog.getByRole("alert")).toContainText("Choose a time between");
  await info.attach("date", { body: await page.screenshot(), contentType: "image/png" });
  const soon = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000);
  await dialog.getByLabel("Date and time").fill(`${soon.toISOString().slice(0, 10)}T10:00`);
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(expiry).toHaveText(/^Expires on /);
  await page.goto("/library");
  await expect(page.getByText(/^Expires on /)).toBeVisible();

  await page.goBack();
  await sharing.click();
  await choose("Never expires");
  await expect(expiry).toHaveText("Never expires");
});
