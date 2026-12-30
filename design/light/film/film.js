/* The film: two pieces of glass meet, the light between them opens into the
   recording, private parts are covered, and the light closes again. */
'use strict'
const LENGTH = 14, glass = new Glass(document.getElementById('c'))
glass.resize(1280, 720)
const page = document.createElement('canvas'); page.width = 1920; page.height = 1080
const pen = page.getContext('2d')
const at = (t, keys) => { // [time, value, value…], eased between
  let i = keys.findIndex(k => k[0] > t); if (i < 0) return keys.at(-1).slice(1); if (i === 0) return keys[0].slice(1)
  const a = keys[i - 1], b = keys[i], e = smooth((t - a[0]) / (b[0] - a[0])); return a.slice(1).map((v, k) => v + (b[k + 1] - v) * e)
}
const smooth = x => x * x * x * (x * (x * 6 - 15) + 10), one = (t, keys) => at(t, keys)[0]
const OPEN = 5.0, CLOSE = 11.4

function drawPage(t) {
  const clip = Math.min(17, Math.max(10.6, 10.6 + (t - OPEN - .5) * 1.5))
  drawDemo(pen, clip)
  const covers = PRIVATE.map((c, i) => ({ ...c, h: i ? c.h : c.h * smooth(Math.min(1, Math.max(0, (t - 8.0) / .8))), w: i ? c.w * smooth(Math.min(1, Math.max(0, (t - 8.6) / .6))) : c.w }))
  paintCovers(pen, covers.filter(c => c.w > .001 && c.h > .001))
  const x = 60, w = 1800, y = 1046, k = clip / 20
  const shade = pen.createLinearGradient(0, 960, 0, 1080); shade.addColorStop(0, 'rgb(5 5 5 / 0)'); shade.addColorStop(.5, 'rgb(5 5 5 / .82)'); shade.addColorStop(1, 'rgb(5 5 5 / .95)')
  pen.fillStyle = shade; pen.fillRect(0, 960, 1920, 120)
  pen.fillStyle = 'rgb(255 255 255 / .25)'; pen.beginPath(); pen.roundRect(x, y, w, 7, 4); pen.fill()
  const light = pen.createLinearGradient(x, 0, x + w * k, 0); ['#fff', '#7deaff', '#9171ff', '#fff', '#ffb447', '#ff8cae', '#fff'].forEach((c, i) => light.addColorStop([0, .16, .32, .5, .72, .86, 1][i], c))
  pen.fillStyle = light; pen.beginPath(); pen.roundRect(x, y, w * k, 7, 4); pen.fill()
  pen.fillStyle = '#fff'; pen.beginPath(); pen.roundRect(x + w * k - 2.5, y - 13, 5, 33, 2); pen.fill()
  if (clip > 14) { pen.beginPath(); pen.arc(x + w * .7, y - 26, 9, 0, 7); pen.fill() }
  pen.font = '500 24px "Geist Mono"'; pen.textBaseline = 'middle'; pen.textAlign = 'left'; pen.fillText(clock(clip), x, 1008)
}

function pose(t) {
  const [x, y, z, lx, ly, lz] = at(t, [
    [0, -1.75, .20, 1.15, -.84, .16, 0], [2.3, -1.25, .10, 1.75, -.66, .02, 0],
    [4.4, 0, .16, 6.1, 0, -.03, 0], [OPEN + .2, 0, .14, 5.9, 0, -.03, 0], [OPEN + 1.7, .10, .05, 3.35, 0, -.015, 0],
    [8.1, .02, .04, 2.9, 0, -.01, 0], [CLOSE - .3, -.14, .05, 2.72, 0, -.01, 0], [CLOSE + 1.3, 0, .16, 6.0, 0, -.03, 0], [LENGTH, 0, .16, 6.2, 0, -.03, 0]])
  const open = one(t, [[OPEN, 0], [OPEN + 1.3, 1], [CLOSE, 1], [CLOSE + 1.1, 0]])
  const rise = one(t, [[OPEN + .25, 0], [OPEN + 1.45, 1], [CLOSE - .1, 1], [CLOSE + .8, 0]])
  const lit = one(t, [[3.95, 0], [4.15, 1.9], [4.7, 1], [OPEN + .2, 1.2], [OPEN + 1.1, 0], [CLOSE + .5, 0], [CLOSE + 1.1, 1.4], [CLOSE + 1.6, 1]])
  const apart = one(t, [[0, .62], [1.6, .50], [4.0, 0], [LENGTH, 0]])
  return {
    eye: [x, y, z], look: [lx, ly, lz], zoom: 3.4, focus: Math.hypot(x - lx, y - ly, z - lz), aperture: z < 2.4 ? .009 * (2.4 - z) / 1.2 : .0015,
    gap: apart + open * 1.0, turn: one(t, [[0, .34], [4.0, .0], [OPEN, 0], [OPEN + 1.4, .24], [CLOSE, .16], [CLOSE + 1.1, 0]]) + Math.sin(t * .8) * .02,
    lamp: one(t, [[0, -.9], [2.6, .75], [4.4, -.35], [7, .35], [CLOSE, .1], [LENGTH, .55]]), power: 1 - open * .5, star: lit, line: open * .30, waves: 5,
    fade: one(t, [[0, 0], [.7, 1], [LENGTH - .8, 1], [LENGTH, 0]]), screen: [.0, .945, Math.max(.0001, rise * .5316), rise > .001 ? 1 : 0],
  }
}
const pixel = new Float32Array(4)
/** Lets the graphics chip finish, so work never piles up until the driver gives up. */
const wait = () => glass.gl.readPixels(0, 0, 1, 1, glass.gl.RGBA, glass.gl.getParameter(glass.gl.FRAMEBUFFER_BINDING) ? glass.gl.FLOAT : glass.gl.UNSIGNED_BYTE, glass.gl.getParameter(glass.gl.FRAMEBUFFER_BINDING) ? pixel : new Uint8Array(4))
function frame(n, fps, passes) {
  const t = n / fps; if (t > OPEN && t < CLOSE + 1) { drawPage(t); glass.setPicture(page) }
  for (let i = 0; i < passes; i++) { Object.assign(glass.scene, pose(t + (i + .5) / passes * .5 / fps)); glass.add(i ? 1 : 0); if (i % 3 === 2) wait() }
  glass.present(); wait()
  if (glass.gl.isContextLost()) throw new Error(`The graphics chip stopped at ${t.toFixed(2)} s`)
  return glass.canvas.toDataURL('image/jpeg', .97).slice(23)
}
