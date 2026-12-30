'use strict'
const $ = id => document.getElementById(id)
const calm = matchMedia('(prefers-reduced-motion: reduce)')
const canvas = $('board')

let wall, cols, rows, boxes, hidden, live = null, mode = 'log'
const now = () => performance.now() / 1000

// ---- Drawing. Only while something moves and the board can be seen. ----
let queue = [], frame = 0, seen = true, lamp = [-48, 52], lampTo = [-48, 52]
function wake() { if (!frame && seen && wall) frame = requestAnimationFrame(tick) }
function tick() {
  frame = 0
  const t = now()
  queue = queue.filter(q => {
    if (q[0] > t) return true
    wall.flip(q[1], q[2], calm.matches ? -9 : t)
    return false
  })
  if (scrub && !queue.length && t > wall.settled) forget()
  for (const k of [0, 1]) lamp[k] += (lampTo[k] - lamp[k]) * 0.08
  wall.lamp = [lamp[0] * cols / 144, lamp[1] * cols / 144, 62 * cols / 144]
  wall.power = 7600 * (cols / 144) ** 2
  // Far away and narrow, so the board fills the canvas edge to edge.
  const distance = rows * 2.2
  wall.draw(t, camera([0, 0, distance], [0, 0, 0], 2 * Math.atan(rows / 2 / distance), cols / rows))
  const moving = queue.length || scrub || t < wall.settled || Math.hypot(lampTo[0] - lamp[0], lampTo[1] - lamp[1]) > 0.3
  if (moving || live) wake()
}
// A disc remembers which way it faced before its last turn, to animate it.
// For covered discs that would still be the secret, so it is wiped.
let scrub = false
function forget() {
  scrub = false
  for (let i = 0; i < hidden.length; i++) if (hidden[i]) wall.state.set([1, 1, -9], i * 3)
  wall.dirty = true
}
const later = (i, to, delay) => queue.push([now() + (calm.matches ? 0 : delay), i, to])

function fit() {
  const width = canvas.clientWidth
  const size = innerWidth < 760 ? [104, 92] : [144, 56]
  if (size[0] !== cols) {
    [cols, rows] = size
    canvas.style.setProperty('--cols', cols)
    canvas.style.setProperty('--rows', rows)
    queue = []
    wall.resize(cols, rows)
    start()
  }
  const scale = Math.min(devicePixelRatio || 1, 2) * (innerWidth < 760 ? 1.8 : 1)
  canvas.width = Math.round(width * scale)
  canvas.height = Math.round(width * rows / cols * scale)
  wall.gl.viewport(0, 0, canvas.width, canvas.height)
  wake()
}

// ---- What the board shows. `hidden` marks covered discs; nothing else is kept. ----
function show(bits, col = 0, row = rows / 2, speed = 90) {
  queue = []
  for (let i = 0; i < cols * rows; i++) {
    const to = hidden[i] ? 1 : bits[i], c = i % cols, r = Math.floor(i / cols)
    if (wall.target(i) !== to) later(i, to, Math.hypot(c - col, r - row) / speed + Math.random() * 0.06)
  }
  wake()
}
const wide = () => cols > 120

function start() {
  mode = 'log'
  hidden = new Uint8Array(cols * rows)
  const made = wide()
    ? writeLines(cols, rows, [['POST /LOGIN', '500'], 'NINA@EXAMPLE.COM', 'TOKEN 7F3A-9C21-E0B4', 'SESSION IS NULL'], { top: 7, step: 12 })
    : writeLines(cols, rows, ['LOGIN 500', 'NINA@EXAMPLE.COM', 'TOKEN', '7F3A-9C21-E0B4', 'SESSION IS', 'NULL'], { top: 9, step: 13 })
  const [, email, third, fourth] = made.boxes
  boxes = [email, wide() ? { ...third, x: third.x + 36, w: third.w - 36 } : fourth]
  show(made.bits)
  controls()
  say('Drag across the board to hide something.')
}

function write(text) {
  mode = 'own'
  hidden = new Uint8Array(cols * rows)
  const most = Math.floor((cols - 8) / 6), lines = []
  for (let word of text.toUpperCase().split(/\s+/).filter(Boolean)) {
    while (word) {
      const last = lines.at(-1)
      if (last !== undefined && last.length + 1 + word.length <= most) { lines[lines.length - 1] += ' ' + word; word = '' }
      else { lines.push(word.slice(0, most)); word = word.slice(most) }
    }
  }
  const step = wide() ? 12 : 13, fits = lines.slice(0, Math.floor((rows - 8) / step))
  const made = writeLines(cols, rows, fits, { top: Math.round((rows - fits.length * step + 5) / 2), step })
  boxes = made.boxes
  show(made.bits)
  controls()
  say('Now drag across the part nobody should see.')
}

function cover(i, delay = 0) {
  if (hidden[i]) return 0
  hidden[i] = scrub = 1
  queue = queue.filter(q => q[1] !== i)
  if (wall.target(i) !== 1) later(i, 1, delay)
  return 1
}

const total = () => hidden.reduce((a, b) => a + b, 0)
const say = text => { $('say').textContent = text }
function controls() {
  const any = total() > 0
  $('hide').hidden = any || mode === 'screen'
  $('hide').textContent = mode === 'own' ? 'Hide all of it' : 'Hide the secrets'
  $('under').hidden = !any
  $('again').hidden = !any && mode === 'log'
  $('screen').textContent = live ? 'Stop showing my screen' : 'Show my screen on it'
}

function hideForMe() {
  for (const b of boxes) for (let r = b.y; r < b.y + b.h; r++) for (let c = b.x; c < Math.min(cols, b.x + b.w); c++) {
    if (r >= 0 && c >= 0) cover(r * cols + c, (c - b.x) / 130 + Math.random() * 0.05 + (b === boxes[1] ? 0.35 : 0))
  }
  wake()
  controls()
  say(`${total().toLocaleString()} discs turned to their blank side. Try to look underneath.`)
  $('under').focus({ preventScroll: true })
}

let looking = 0
function lookUnderneath() {
  if (looking) return
  const list = [...hidden.keys()].filter(i => hidden[i])
  const mid = list.reduce(([x, y], i) => [x + i % cols / list.length, y + Math.floor(i / cols) / list.length], [0, 0])
  let end = 0
  for (const i of list) {
    const d = Math.hypot(i % cols - mid[0], Math.floor(i / cols) - mid[1]) / 95 + Math.random() * 0.06
    later(i, 0, d)
    later(i, 1, d + 1.5)
    end = Math.max(end, d)
  }
  if (calm.matches) { queue = queue.filter(q => q[2] === 0); setTimeout(() => { for (const i of list) if (hidden[i]) wall.flip(i, 1, -9); wake() }, 1500) }
  wake()
  $('under').disabled = true
  say('Turning them back over…')
  looking = setTimeout(() => {
    say('Blank on both sides. What was there is gone.')
    looking = setTimeout(() => { looking = 0; $('under').disabled = false }, 1100)
  }, end * 1000 + 500)
}

// ---- Dragging ----
let last = null
const spot = e => {
  const r = canvas.getBoundingClientRect()
  return [(e.clientX - r.left) / r.width * cols, (e.clientY - r.top) / r.height * rows]
}
function brush([x, y]) {
  const half = 5
  for (let r = Math.max(0, Math.round(y - half)); r < Math.min(rows, y + half); r++)
    for (let c = Math.max(0, Math.round(x - 2)); c < Math.min(cols, x + 2); c++) cover(r * cols + c, Math.random() * 0.05)
}
canvas.addEventListener('pointerdown', e => {
  if (!wall || e.button || looking) return
  canvas.setPointerCapture(e.pointerId)
  last = spot(e)
  if (e.pointerType === 'mouse') { brush(last); wake() }
})
canvas.addEventListener('pointermove', e => {
  if (!wall) return
  const p = spot(e)
  lampTo = [(p[0] / cols - 0.5) * 120, 62 - p[1] / rows * 40]
  if (last) {
    // A quick drag skips points, so fill in the way between them. The height
    // stays put, like drawing along a ruler, until you clearly change line.
    if (Math.abs(p[1] - last[1]) < 6) p[1] = last[1]
    const n = Math.ceil(Math.hypot(p[0] - last[0], p[1] - last[1]) / 1.5)
    for (let k = 1; k <= n; k++) brush([last[0] + (p[0] - last[0]) * k / n, last[1] + (p[1] - last[1]) * k / n])
    last = p
  }
  wake()
})
for (const name of ['pointerup', 'pointercancel']) canvas.addEventListener(name, () => {
  if (!last) return
  last = null
  if (!total()) return
  controls()
  say(live ? 'Covered. That part of your screen is no longer read.' : `${total().toLocaleString()} discs turned to their blank side. Try to look underneath.`)
})

// ---- Your own screen, reduced to dots. It stays in this page. ----
async function shareScreen() {
  if (live) return stopScreen()
  try {
    const stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 15 }, audio: false })
    const video = document.createElement('video')
    video.muted = true
    video.srcObject = stream
    await video.play()
    const small = document.createElement('canvas')
    small.width = cols
    small.height = rows
    live = { stream, video, pen: small.getContext('2d', { willReadFrequently: true }), light: new Float32Array(cols * rows) }
    stream.getVideoTracks()[0].onended = stopScreen
    mode = 'screen'
    queue = []
    hidden = new Uint8Array(cols * rows)
    controls()
    say('This is your screen, live. Drag to cover part of it.')
    live.timer = setInterval(readScreen, 100)
  } catch (error) {
    say(error.name === 'NotAllowedError' ? 'No screen was chosen, so nothing changed.' : 'This browser can’t share a screen. Try Chrome or Edge on a computer.')
  }
}
function readScreen() {
  const { video, pen, light } = live, w = video.videoWidth, h = video.videoHeight
  if (!w || looking) return
  // Fill the board, cropping what doesn't fit.
  const s = Math.max(cols / w, rows / h)
  pen.imageSmoothingQuality = 'high'
  pen.filter = 'none'
  pen.drawImage(video, (cols - w * s) / 2, 0, w * s, h * s)
  // Covered discs are blanked before anything is read.
  pen.fillStyle = '#000'
  for (let i = 0; i < hidden.length; i++) if (hidden[i]) pen.fillRect(i % cols, Math.floor(i / cols), 1, 1)
  const d = pen.getImageData(0, 0, cols, rows).data
  let mean = 0
  for (let i = 0; i < light.length; i++) mean += light[i] = d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11
  mean /= light.length
  const invert = mean > 128
  for (let i = 0; i < light.length; i++) {
    if (hidden[i]) continue
    const c = i % cols, r = Math.floor(i / cols)
    let sum = 0, n = 0
    for (let y = Math.max(0, r - 3); y <= Math.min(rows - 1, r + 3); y++) for (let x = Math.max(0, c - 3); x <= Math.min(cols - 1, c + 3); x++) { sum += light[y * cols + x]; n++ }
    const difference = (light[i] - sum / n) * (invert ? -1 : 1), was = wall.target(i)
    const to = difference > (was ? 5 : 11) ? 1 : 0
    if (to !== was) later(i, to, Math.random() * 0.05)
  }
  wake()
}
function stopScreen() {
  if (!live) return
  clearInterval(live.timer)
  live.stream.getTracks().forEach(track => track.stop())
  live = null
  start()
}

$('hide').onclick = hideForMe
$('under').onclick = lookUnderneath
$('again').onclick = () => { if (live) stopScreen(); else start() }
$('screen').onclick = shareScreen
$('write').onsubmit = e => {
  e.preventDefault()
  const text = $('text').value.trim()
  if (!text) { $('text').focus(); return }
  if (![...text.toUpperCase()].some(letter => GLYPHS[letter])) {
    say('The board only knows the letters A to Z, numbers and simple signs.')
    return
  }
  if (live) { clearInterval(live.timer); live.stream.getTracks().forEach(t => t.stop()); live = null }
  write(text)
  $('text').value = ''
  canvas.scrollIntoView({ block: 'center', behavior: calm.matches ? 'auto' : 'smooth' })
}
if (!navigator.mediaDevices?.getDisplayMedia) $('screen').hidden = true

try {
  wall = new Wall(canvas, 1, 1)
  new ResizeObserver(fit).observe(canvas)
  new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; wake() }).observe(canvas)
} catch {
  canvas.hidden = true
  $('no-gl').hidden = false
  document.querySelector('.desk').hidden = $('write').hidden = true
}
