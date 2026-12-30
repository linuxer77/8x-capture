import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Browser } from "@playwright/test";

/** Every one of these is invented. */
const PAGE = `<!doctype html><meta charset="utf-8"><style>
*{box-sizing:border-box}body{margin:0;font:16px/1.5 sans-serif;color:#1c1c1f;background:#f6f6f7}
header{position:fixed;inset:0 0 auto;height:56px;background:#fff;border-bottom:1px solid #ddd;padding:16px 32px;font-weight:600;z-index:1}
main{padding:88px 32px 700px;width:1000px;margin:auto}h2{margin:32px 0 12px;font-size:22px}
.card{background:#fff;border:1px solid #ddd;border-radius:8px;padding:8px 20px}
.row{display:flex;justify-content:space-between;padding:11px 0;border-bottom:1px solid #eee}
pre{background:#17171a;color:#e4e4e7;padding:20px;border-radius:8px;font:15px/1.7 monospace;margin:0}
</style><header>Harbor admin</header><main>
<h2>Customers</h2><div class="card">
<div class="row"><b>Weekly report</b><span>Sent to the whole team on Monday</span></div>
<div class="row"><span>Main contact</span><span data-private>maren.holt@northpier.example</span></div>
<div class="row"><span>Billing</span><span data-private>accounts@tidewater-labs.example</span></div>
<div class="row"><span>Phone</span><span data-private>+44 7700 900 461</span></div>
<div class="row"><span>Card</span><span data-private>4242 4242 4242 4242</span></div>
<div class="row"><span>Plan</span><span>Business, 24 seats, renews in March</span></div></div>
<h2>Environment</h2><pre>NODE_ENV=production
PORT=8080
DATABASE_URL=<span data-private>postgres://harbor:tR4wLq92xz@db.internal:5432/app</span>
PAYMENTS_KEY=<span data-private>hb_live_9fQ2mXv7LkR3bTz8WcY5</span>
ADMIN_PASSWORD=<span data-private>copper-Lantern-58</span>
LOG_LEVEL=info</pre>
<h2>What changed this week</h2><div class="card">
<div class="row"><span>Invoices load twice as fast</span><span>Done</span></div>
<div class="row"><span>Search remembers your filters</span><span>In review</span></div>
<div class="row"><span>Export to a spreadsheet</span><span>Planned</span></div></div></main>`;

const FPS = 10;
export type Place = { text: string; x: number; y: number; width: number; height: number };

/** An admin page that stands still, scrolls, and stands still again, with where each private detail is. */
export async function makePrivateVideo(browser: Browser) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.setContent(PAGE);
  const folder = mkdtempSync(join(tmpdir(), "capture-private-"));
  try {
    const frames: Place[][] = [];
    for (let index = 0; index < 80; index++) {
      const scroll = Math.min(Math.max(index - 30, 0), 20) * 28;
      if (index && (index <= 30 || index > 50)) frames.push(frames[index - 1]);
      else {
        frames.push(
          await page.evaluate((to) => {
            scrollTo(0, to);
            return [...document.querySelectorAll("[data-private]")].flatMap((element) => {
              const { x, y, width, height } = element.getBoundingClientRect();
              if (y < 56 || y + height > innerHeight) return [];
              return [{ text: element.textContent!, x: x / innerWidth, y: y / innerHeight, width: width / innerWidth, height: height / innerHeight }];
            });
          }, scroll),
        );
        writeFileSync(join(folder, "last.png"), await page.screenshot());
      }
      writeFileSync(join(folder, `${String(index).padStart(3, "0")}.png`), readFileSync(join(folder, "last.png")));
    }
    const file = join(folder, "video.mp4");
    const input = ["-v", "error", "-framerate", String(FPS), "-i", join(folder, "%03d.png")];
    const sound = ["-f", "lavfi", "-i", "anullsrc", "-shortest", "-c:a", "aac", "-r", "30"];
    execFileSync("ffmpeg", [...input, ...sound, "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "20", file]);
    return { video: readFileSync(file), durationMs: (frames.length / FPS) * 1000, at: (time: number) => frames[Math.floor(time * FPS)] ?? [] };
  } finally {
    await page.close();
    rmSync(folder, { recursive: true });
  }
}
