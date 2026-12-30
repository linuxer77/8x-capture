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

test("sign up, sign out, and sign in return to the page that asked", async ({ page, context, isMobile }) => {
  const email = newEmail();
  await page.goto("/");
  if (isMobile) await page.getByRole("button", { name: "Menu" }).click();
  await page.getByRole(isMobile ? "menuitem" : "link", { name: "Sign in" }).click();
  await page.getByRole("link", { name: "Create an account" }).click();
  await signUp(page, email);
  await expect(page).toHaveURL("/account");
  await expect(page.getByRole("main").getByText(email)).toBeVisible();
  await expect(page.getByRole("banner").getByRole("button", { name: "Account, Priya Shah" })).toBeVisible();

  const session = (await context.cookies()).find((cookie) => cookie.name === "session");
  expect(session?.httpOnly).toBe(true);
  expect(session?.sameSite).toBe("Lax");

  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("banner").getByRole("link", { name: "Sign up" })).toBeVisible();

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
  const logo = await page.getByRole("banner").locator("img").boundingBox();
  expect(logo?.width).toBe(144);
  // The logo and the buttons used to run into each other on a phone.
  const profile = page.getByRole("banner").getByRole("button", { name: /^Account, W/ });
  expect(logo!.x + logo!.width).toBeLessThan((await profile.boundingBox())!.x);
  await profile.click();
  const box = (await page.getByRole("menu").boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(320);
});

test("the bar stays while the page scrolls, and offers what fits", async ({ page, isMobile }, info) => {
  await page.goto("/");
  const bar = page.getByRole("banner");
  const shot = async (name: string) => {
    await page.waitForTimeout(400);
    await info.attach(name, { body: await page.screenshot(), contentType: "image/png" });
  };
  await expect(bar.getByRole("link", { name: "Sign up" })).toBeVisible();
  // Nothing in it sticks out.
  const [inside, last] = [(await bar.boundingBox())!, (await bar.getByRole(isMobile ? "button" : "link").last().boundingBox())!];
  expect(last.x + last.width).toBeLessThanOrEqual(inside.x + inside.width);
  await expect(bar.getByRole("link", { name: "Sign in" })).toBeVisible({ visible: !isMobile });
  if (!isMobile) {
    const links = (await bar.getByRole("navigation", { name: "Main" }).boundingBox())!;
    expect(Math.abs(links.x + links.width / 2 - (inside.x + inside.width / 2))).toBeLessThan(6);
  }
  await shot("bar-guest");
  if (isMobile) {
    await bar.getByRole("button", { name: "Menu" }).click();
    await expect(page.getByRole("menuitem", { name: "Recordings" })).toBeVisible();
    await shot("bar-guest-menu");
    await page.keyboard.press("Escape");
    await page.evaluate(() => scrollTo({ top: 1500, behavior: "instant" }));
  } else {
    await bar.getByRole("link", { name: "Privacy" }).click();
    await expect(page.getByRole("heading", { name: "What leaves your computer" })).toBeInViewport();
    const top = (await page.getByRole("heading", { name: "What leaves your computer" }).boundingBox())!.y;
    expect(top).toBeGreaterThan(72);
  }
  await expect(bar).toBeInViewport({ ratio: 1 });
  await shot("bar-scrolled");

  // Signing up from a page comes back to it.
  await page.goto("/library");
  await bar.getByRole("link", { name: "Sign up" }).click();
  await signUp(page, `test-${randomUUID()}@example.com`);
  await expect(page).toHaveURL("/library");
  await bar.getByRole("button", { name: /^Account, / }).click();
  await shot("bar-profile");
  await page.getByRole("menuitem", { name: "Account" }).click();
  await expect(page).toHaveURL("/account");
  await bar.getByRole("button", { name: /^Account, / }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(page).toHaveURL("/");
  await expect(bar.getByRole("link", { name: "Sign up" })).toBeVisible();
});
