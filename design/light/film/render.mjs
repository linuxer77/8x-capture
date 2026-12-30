// Runs on the processor, never the graphics chip: long jobs there can freeze the desktop.
// OUT=/tmp/light node render.mjs still 1 4.3 6     single pictures
// OUT=/tmp/light node render.mjs film              every frame, then film.mp4. Stop and restart freely: finished frames are kept.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, renameSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
const { chromium } = createRequire(new URL('../../../web/', import.meta.url))('@playwright/test')
const [mode, ...rest] = process.argv.slice(2), out = process.env.OUT ?? '.', fps = 24, passes = +(process.env.PASSES ?? 9)
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files'] })
const page = await browser.newPage()
page.on('pageerror', e => { console.error(e.message); process.exit(1) })
page.setDefaultTimeout(0)
await page.goto(new URL('film.html', import.meta.url).href)
await page.evaluate(() => Promise.all(['500 17px "Instrument Sans"', '600 17px "Instrument Sans"', '500 17px "Geist Mono"'].map(f => document.fonts.load(f))))
const chip = await page.evaluate(() => glass.gl.getParameter(glass.gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL))
if (!/swiftshader/i.test(chip)) { console.error('Refusing to render on', chip); process.exit(1) }
const save = async (n, file) => { writeFileSync(file + '.part', Buffer.from(await page.evaluate(a => frame(...a), [n, fps, passes]), 'base64')); renameSync(file + '.part', file) }
if (mode === 'still') for (const t of rest) await save(Math.round(t * fps), `${out}/s${t}.jpg`)
else {
  mkdirSync(`${out}/frames`, { recursive: true })
  const total = await page.evaluate(() => LENGTH) * fps
  for (let n = 0; n < total; n++) { const file = `${out}/frames/${String(n).padStart(4, '0')}.jpg`; if (!existsSync(file)) await save(n, file) }
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', fps, '-i', `${out}/frames/%04d.jpg`, '-c:v', 'libx264', '-preset', 'slow', '-crf', '19', '-vf', 'scale=in_range=full:out_range=tv,format=yuv420p', '-movflags', '+faststart', `${out}/film.mp4`])
}
await browser.close()
