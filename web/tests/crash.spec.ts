import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { somethingToRecord, startChrome } from "./tools/chrome";

test.skip(({ isMobile }) => isMobile, "Phones can't record.");

const TIMES = Number(process.env.CRASHES ?? 2);

for (let round = 1; round <= TIMES; round++) {
  test(`a recording survives the browser being killed (${round})`, async ({ baseURL }) => {
    const profile = await mkdtemp(join(tmpdir(), "capture-crash-"));
    let chrome = await startChrome(profile);
    try {
      await chrome.context.grantPermissions(["microphone"], { origin: baseURL });
      await somethingToRecord(await chrome.context.newPage());
      const page = await chrome.context.newPage();
      await page.goto(`${baseURL}/record`);
      await expect(page.getByRole("combobox", { name: "Microphone" })).toBeVisible();
      await page.getByRole("button", { name: "Choose what to record" }).click();
      await expect(page.getByRole("timer")).toBeVisible();
      const startedAt = Date.now();
      // Uneven lengths, so the kill lands at different points between saves.
      await page.waitForTimeout(5000 + round * 370);
      const recorded = (Date.now() - startedAt) / 1000;
      await chrome.kill();

      chrome = await startChrome(profile);
      const again = await chrome.context.newPage();
      await again.goto(`${baseURL}/record`);
      await again.getByRole("link", { name: "Recover" }).click();
      await expect(again.getByText("Recovered.")).toBeVisible();
      const video = again.locator("video").first();
      await expect.poll(() => video.evaluate((element: HTMLVideoElement) => element.duration)).toBeGreaterThan(0);
      const recovered = await video.evaluate((element: HTMLVideoElement) => element.duration);
      console.log(`round ${round}: recorded ${recorded.toFixed(2)} s, recovered ${recovered.toFixed(2)} s`);
      expect(recorded - recovered).toBeLessThan(3);
      await again.getByRole("button", { name: "Play" }).click();
      await expect
        .poll(() => video.evaluate((element: HTMLVideoElement) => element.currentTime))
        .toBeGreaterThan(1);
    } finally {
      await chrome.kill();
      await rm(profile, { recursive: true, force: true, maxRetries: 5 });
    }
  });
}
