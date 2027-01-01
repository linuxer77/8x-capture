import { randomUUID } from "node:crypto";
import { expect, type Page } from "@playwright/test";
import { addRecording } from "./recordings";

export async function signUp(page: Page, next: string, name = "Priya") {
  await page.goto(`/sign-up?next=${next}`);
  await page.getByLabel("Name").fill(name);
  await page.getByLabel("Email").fill(`${randomUUID()}@example.com`);
  await page.getByLabel("Password", { exact: true }).fill("correct horse battery");
  await page.getByRole("button", { name: "Create account" }).click();
}

/** Shares a recording from a new account, opens it, and returns its path. */
export async function shareRecording(page: Page, file: Buffer, seconds: number, edits?: object) {
  const id = await addRecording(page, file, seconds * 1000, edits);
  await signUp(page, `/edit/${id}`);
  await page.getByLabel("Title").fill("Cart total");
  await page.getByRole("button", { name: "Share", exact: true }).click();
  await expect(page.getByText("Your video is ready")).toBeVisible({ timeout: 40_000 });
  const path = (await page.getByRole("link", { name: "Open" }).getAttribute("href"))!;
  await page.goto(path);
  return path;
}

/** Opens what waits in the "More" menu beside the comments, unless it's open already. */
export async function openNotes(page: Page, name: "Handoff" | "Ask AI" | "Bookmarks") {
  const tab = page.getByRole("tab", { name });
  await expect(page.getByRole("tab").first()).toBeVisible();
  if (await tab.count()) return tab.click();
  await page.getByRole("button", { name: "More", exact: true }).click();
  await page.getByRole("menuitem", { name }).click();
}
