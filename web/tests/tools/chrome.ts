import { type ChildProcess, spawn } from "node:child_process";
import { chromium, type Page } from "@playwright/test";

/** Chrome as its own process, so a test can kill it the way a crash would. */
export async function startChrome(profile: string, args: string[] = []) {
  const process: ChildProcess = spawn(
    "google-chrome-stable",
    [
      "--headless=new",
      "--remote-debugging-port=0",
      `--user-data-dir=${profile}`,
      "--no-first-run",
      "--no-default-browser-check",
      "--auto-select-tab-capture-source-by-title=Something to record",
      "--use-fake-device-for-media-stream",
      ...args,
      "about:blank",
    ],
    { detached: true, stdio: ["ignore", "ignore", "pipe"] },
  );
  const address = await new Promise<string>((resolve, reject) => {
    let output = "";
    process.stderr!.on("data", (data) => {
      output += data;
      const found = output.match(/ws:\/\/\S+/);
      if (found) resolve(found[0]);
    });
    process.once("exit", () => reject(new Error(`Chrome closed early: ${output}`)));
  });
  const browser = await chromium.connectOverCDP(address);
  const kill = async () => {
    const gone = new Promise((resolve) => process.once("exit", resolve));
    globalThis.process.kill(-process.pid!, "SIGKILL");
    await gone;
  };
  return { browser, context: browser.contexts()[0], address, kill };
}

/** A tab with a running clock, so there's always something moving. */
export async function somethingToRecord(page: Page) {
  await page.setContent(`<title>Something to record</title>
    <h1 id="clock" style="font: 80px sans-serif"></h1>
    <script>setInterval(() => (clock.textContent = (performance.now() / 1000).toFixed(2)), 33)</script>`);
}
