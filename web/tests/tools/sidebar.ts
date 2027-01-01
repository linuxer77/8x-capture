import { expect, type Page } from "@playwright/test";

/** The main links. On a phone, and beside a video, the sidebar has to be opened first. */
export async function openSidebar(page: Page) {
  const main = page.getByRole("navigation", { name: "Main" });
  const videos = main.getByRole("link", { name: "Videos" });
  const toggle = page.getByRole("button", { name: "Show or hide the sidebar" });
  // One that is still closing counts as open at first, so look again until it stays.
  await expect(async () => {
    if (!(await videos.isVisible()) || !(await onScreen(page))) await toggle.click({ timeout: 2_000 });
    await page.waitForTimeout(350);
    await expect(videos).toBeInViewport({ ratio: 1, timeout: 500 });
  }).toPass();
  return main;
}

const onScreen = (page: Page) =>
  page.evaluate(() => {
    const nav = document.querySelector('nav[aria-label="Main"]');
    return !!nav && nav.getBoundingClientRect().left >= 0;
  });
