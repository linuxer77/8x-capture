// node render.mjs film [samples]         renders film-silent.mp4 and flips.json
// node render.mjs still 1.5 4.3 ...      writes single pictures to $OUT
import { spawn } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
const { chromium } = createRequire(new URL('../../../web/', import.meta.url))('@playwright/test')
const [mode, ...rest] = process.argv.slice(2), out = process.env.OUT ?? '.'
const browser = await chromium.launch({ channel: 'chrome', args: ['--ignore-gpu-blocklist', '--enable-gpu', '--allow-file-access-from-files'] })
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } })
page.on('pageerror', e => { console.error(e.message); process.exit(1) })
page.on('console', m => m.type() === 'error' && console.error(m.text()))
await page.addInitScript(() => { window.stopEarly = true })
await page.goto(new URL('film.html', import.meta.url).href)
await page.evaluate(() => document.fonts.load('900 24px Overpass'))
// Words were measured before the font arrived, so plan the flips again.
await page.evaluate(() => { flips.splice(0, flips.length, ...(seed = 7, timetable())) })
if (mode === 'still') {
  for (const t of rest) {
    const a = Date.now()
    writeFileSync(`${out}/s${t}.jpg`, Buffer.from(await page.evaluate(t => still(+t, 32), t), 'base64'))
    console.log(t, Date.now() - a, 'ms')
  }
} else {
  const fps = 60, samples = +(rest[0] ?? 24)
  writeFileSync(`${out}/flips.json`, JSON.stringify(await page.evaluate(() => flips.map(([t, i, to]) => [+t.toFixed(4), i, to]))))
  writeFileSync(`${out}/path.json`, JSON.stringify(await page.evaluate(() => Array.from({ length: 150 }, (_, i) => pose(i / 10)))))
  const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-c:v', 'mjpeg', '-r', fps, '-i', '-', '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', `${out}/film-silent.mp4`], { stdio: ['pipe', 'inherit', 'inherit'] })
  const total = await page.evaluate(() => LENGTH) * fps
  for (let n = 0; n < total; n++) {
    const data = Buffer.from(await page.evaluate(([n, f, s]) => frame(n, f, s), [n, fps, samples]), 'base64')
    if (!ff.stdin.write(data)) await new Promise(r => ff.stdin.once('drain', r))
    if (n % 60 === 0) console.log(n / fps, 's')
  }
  ff.stdin.end()
  await new Promise(r => ff.on('close', r))
}
await browser.close()
