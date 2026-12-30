import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";

test("home leads to a status page with live values", async ({ page, request }) => {
  const problems: string[] = [];
  page.on("console", (message) => message.type() === "error" && problems.push(message.text()));
  page.on("pageerror", (error) => problems.push(error.message));

  await page.goto("/");
  await page.getByRole("link", { name: "See what’s running" }).click();
  await expect(page.getByRole("heading", { name: "System status" })).toBeVisible();
  await expect(page.getByText("Connected")).toHaveCount(2);

  const live = await (await request.get("/api/v1/status")).json();
  await expect(page.getByText(live.starts.toLocaleString("en-US"), { exact: true })).toBeVisible();

  const width = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
  expect(width[0]).toBeLessThanOrEqual(width[1]);
  expect(problems).toEqual([]);
});

test("a lost connection is explained and can be retried", async ({ page, context }) => {
  await page.goto("/status");
  await expect(page.getByText("Connected")).toHaveCount(2);

  await context.setOffline(true);
  await page.getByRole("button", { name: "Check again" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("didn’t answer");

  await context.setOffline(false);
  await page.getByRole("button", { name: "Check again" }).click();
  await expect(page.getByText("Connected")).toHaveCount(2);
});

test("a page can upload straight to storage", async ({ page }) => {
  const url = execFileSync("target/debug/capture-api", ["probe-upload-url"], { cwd: "../api" })
    .toString()
    .trim();
  await page.goto("/");
  const result = await page.evaluate(async (target) => {
    const response = await fetch(target, { method: "PUT", body: "from the browser" });
    return { ok: response.ok, etag: response.headers.get("etag") };
  }, url);
  expect(result.ok).toBe(true);
  expect(result.etag).toBeTruthy();
});
