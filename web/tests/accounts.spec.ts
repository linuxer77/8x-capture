import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";

const password = "correct horse battery";
// Next.js keeps earlier pages in the document, hidden.
const field = (page: Page, label: string) =>
  page.getByLabel(label, { exact: true }).filter({ visible: true });
const newEmail = () => `test-${randomUUID()}@example.com`;

async function signUp(page: Page, email: string, name = "Priya Shah") {
  await field(page, "Name").fill(name);
  await field(page, "Email").fill(email);
  await field(page, "Password").fill(password);
  await page.getByRole("button", { name: "Create account" }).click();
}

test("sign up, sign out, and sign in return to the page that asked", async ({ page, context }) => {
  const email = newEmail();
  await page.goto("/");
  await page.getByRole("banner").getByRole("link", { name: "Sign in" }).click();
  await page.getByRole("link", { name: "Create an account" }).click();
  await signUp(page, email);
  await expect(page).toHaveURL("/library");
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Account, Priya Shah" }).click();
  await expect(page.getByRole("main").getByText(email)).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Account, Priya Shah" })).toBeVisible();

  const session = (await context.cookies()).find((cookie) => cookie.name === "session");
  expect(session?.httpOnly).toBe(true);
  expect(session?.sameSite).toBe("Lax");

  await page.getByRole("main").getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("banner").getByRole("link", { name: "Sign in" })).toBeVisible();

  // The stolen-cookie case: putting the old cookie back does nothing.
  await context.addCookies([session!]);
  await page.goto("/account");
  await expect(page).toHaveURL("/sign-in");

  await page.goto("/sign-in?next=/status");
  await field(page, "Email").fill(email);
  await field(page, "Password").fill(password);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL("/status");
});

test("links to other sites are ignored after signing in", async ({ page }) => {
  await page.goto("/sign-up?next=//evil.example");
  await signUp(page, newEmail());
  await expect(page).toHaveURL("/account");
});

test("mistakes are explained next to the field, keeping what was typed", async ({ page }) => {
  await page.goto("/sign-up");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("Enter your name.")).toBeVisible();
  await expect(field(page, "Name")).toBeFocused();

  const email = newEmail();
  await signUp(page, email);
  await expect(page).toHaveURL("/account");
  await page.context().clearCookies();

  await page.goto("/sign-up");
  await signUp(page, email);
  await expect(page.getByText("This email already has an account.")).toBeVisible();
  await expect(field(page, "Email")).toBeFocused();
  await expect(field(page, "Email")).toHaveValue(email);

  await page.goto("/sign-in");
  await field(page, "Email").fill(email);
  await field(page, "Password").fill("not the password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("That email and password don't match.");
  await expect(field(page, "Email")).toHaveValue(email);
});

test("a lost connection keeps the form", async ({ page, context }) => {
  await page.goto("/sign-in");
  await field(page, "Email").fill("priya@example.com");
  await field(page, "Password").fill(password);
  await context.setOffline(true);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Couldn’t reach the server");
  await expect(field(page, "Email")).toHaveValue("priya@example.com");
});

test("signing out everywhere ends the other browser too", async ({ page, browser }) => {
  const email = newEmail();
  await page.goto("/sign-up");
  await signUp(page, email);
  await expect(page).toHaveURL("/account");

  const other = await (await browser.newContext()).newPage();
  await other.goto("/sign-in");
  await field(other, "Email").fill(email);
  await field(other, "Password").fill(password);
  await other.getByRole("button", { name: "Sign in" }).click();
  await expect(other).toHaveURL("/account");

  await page.getByRole("button", { name: "Sign out on every device" }).click();
  await page.getByRole("button", { name: "Stay signed in" }).click();
  await expect(page).toHaveURL("/account");
  await page.getByRole("button", { name: "Sign out on every device" }).click();
  await page.getByRole("button", { name: "Sign out everywhere" }).click();
  await expect(page).toHaveURL("/");
  await other.reload();
  await expect(other).toHaveURL("/sign-in");
});

test("very long names fit", async ({ page }) => {
  await page.goto("/sign-up");
  await signUp(page, `${"long".repeat(14)}-${randomUUID()}@${"sub.".repeat(20)}example.com`, "W".repeat(80));
  await expect(page).toHaveURL("/account");
  await page.setViewportSize({ width: 320, height: 700 });
  const [content, screen] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
  expect(content).toBeLessThanOrEqual(screen);
  // The name is cut off in the sidebar, which stays as wide as it is.
  await page.setViewportSize({ width: 1440, height: 700 });
  const sidebar = page.getByRole("navigation", { name: "Main" });
  expect((await sidebar.boundingBox())!.width).toBe(224);
  const name = (await sidebar.getByRole("link", { name: /^Account, W/ }).boundingBox())!;
  expect(name.x + name.width).toBeLessThanOrEqual(224);
});

test("the landing page leads into the app, where everything is in the sidebar", async ({ page, isMobile }, info) => {
  await page.goto("/");
  const bar = page.getByRole("banner");
  const sidebar = page.getByRole("navigation", { name: "Main" }).filter({ visible: true });
  const shot = async (name: string) => {
    await page.waitForTimeout(400);
    await info.attach(name, { body: await page.screenshot(), contentType: "image/png" });
  };
  await expect(bar.getByRole("link", { name: "Sign in" })).toBeVisible();
  await expect(bar.getByRole("link", { name: "Dashboard" })).toHaveCount(0);
  await shot("landing-guest");
  if (!isMobile) {
    const [inside, links] = [(await bar.boundingBox())!, (await sidebar.boundingBox())!];
    expect(Math.abs(links.x + links.width / 2 - (inside.x + inside.width / 2))).toBeLessThan(6);
    await bar.getByRole("link", { name: "Privacy" }).click();
    await expect(page.getByRole("heading", { name: "What leaves your computer" })).toBeInViewport();
    await expect(bar).not.toBeInViewport();
    await page.goto("/");
  }

  // Guests can go in without an account.
  await page.getByRole("link", { name: "Start recording" }).first().click();
  await expect(page).toHaveURL("/record");
  await sidebar.getByRole("link", { name: "Recordings" }).click();
  await expect(page).toHaveURL("/library");
  await expect(page.getByRole("banner").filter({ visible: true })).toHaveCount(0);
  await expect(sidebar.getByRole("link", { name: "Recordings" })).toHaveAttribute("aria-current", "page");
  await shot("inside-guest");
  await sidebar.getByRole("link", { name: "Record", exact: true }).click();
  await expect(page).toHaveURL("/record");
  await expect(sidebar.getByRole("link", { name: "Record", exact: true })).toHaveAttribute("aria-current", "page");
  await sidebar.getByRole("link", { name: "Recordings" }).click();
  await expect(page).toHaveURL("/library");

  // Signing in or up from a page comes back to it.
  await sidebar.getByRole("link", { name: "Sign in" }).click();
  await page.getByRole("link", { name: "Create an account" }).click();
  await signUp(page, `test-${randomUUID()}@example.com`);
  await expect(page).toHaveURL("/library");
  // Now the landing page's one button is the dashboard.
  await page.goto("/");
  await expect(bar.getByRole("link", { name: "Sign in" })).toHaveCount(0);
  await expect(bar.getByRole("link", { name: "Dashboard" })).toBeVisible();
  await shot("landing-signed-in");
  await bar.getByRole("link", { name: "Dashboard" }).click();
  await expect(page).toHaveURL("/library");
  await sidebar.getByRole("link", { name: "Account, Priya Shah" }).click();
  await expect(page).toHaveURL("/account");
  // It stays in view on a long page.
  await page.mouse.wheel(0, 2000);
  await expect(sidebar.getByRole("link", { name: "Record", exact: true })).toBeInViewport();
  await shot("inside-account");
  await (isMobile ? page.getByRole("main") : sidebar).getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page).toHaveURL("/");
  await expect(bar.getByRole("link", { name: "Sign in" })).toBeVisible();
});
