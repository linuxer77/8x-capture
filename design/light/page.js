'use strict'
const $ = id => document.getElementById(id)
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
const view = $('view'), pen = view.getContext('2d')
const smooth = x => { x = Math.min(1, Math.max(0, x)); return x * x * x * (x * (x * 6 - 15) + 10) }

// ---- What is being shown: the demo, or a recording made here. ----
let clip = { length: DEMO.length, video: null, bug: DEMO.bug }
let covers = [], time = 0, playing = false, last = 0, open = 0, wanted = 0, saving = null, recording = null

function paint() {
  if (clip.video) pen.drawImage(clip.video, 0, 0, view.width, view.height)
  else drawDemo(pen, time)
  paintCovers(pen, covers)
}
function showTime() {
  const k = Math.min(1, time / clip.length) * 100
  $('now').textContent = clock(time)
  $('played').style.width = $('head').style.left = k + '%'
  $('seek').value = time
  $('seek').setAttribute('aria-valuetext', `${clock(time)} of ${clock(clip.length)}`)
}
function setPlaying(on) {
  playing = on
  if (on && time >= clip.length - 0.05) seek(0)
  if (clip.video) on ? clip.video.play() : clip.video.pause()
  $('play').setAttribute('aria-label', on ? 'Pause' : 'Play')
  $('play-shape').setAttribute('d', on ? 'M5 4h3.5v12H5zM11.500 4H15v12h-3.500z' : 'M6 4l10 6-10 6z')
}
function seek(t) {
  time = Math.min(clip.length, Math.max(0, t))
  if (clip.video) clip.video.currentTime = time
  paint(); showTime()
}
function load(next) {
  if (clip.video) URL.revokeObjectURL(clip.video.src)
  clip = next
  view.width = clip.video ? clip.video.videoWidth : 1280
  view.height = clip.video ? clip.video.videoHeight : 720
  $('screen').style.aspectRatio = `${view.width} / ${view.height}`
  $('player').style.setProperty('--shape', view.width / view.height)
  $('seek').max = clip.length
  $('end').textContent = clock(clip.length)
  $('bug').hidden = !clip.bug
  $('bug').style.left = clip.bug / clip.length * 100 + '%'
  covers = []
  layCovers(); seek(0)
  say('Drag across the recording to cover something.')
}
const say = text => { $('say').textContent = text }

// ---- Covers ----
function layCovers() {
  $('covers').replaceChildren(...covers.map((c, i) => {
    const el = document.createElement('div')
    el.className = 'cover'; el.tabIndex = 0
    el.setAttribute('role', 'group')
    el.setAttribute('aria-label', `Cover ${i + 1}. Arrow keys move it, Delete removes it.`)
    el.innerHTML = '<span class="none">nothing here</span><span class="pane"></span><button aria-label="Remove this cover">×</button>'
    const place = () => Object.assign(el.style, { left: c.x * 100 + '%', top: c.y * 100 + '%', width: c.w * 100 + '%', height: c.h * 100 + '%' })
    const move = (x, y) => { c.x = Math.min(1 - c.w, Math.max(0, x)); c.y = Math.min(1 - c.h, Math.max(0, y)); place(); paint() }
    const remove = () => { covers = covers.filter(o => o !== c); layCovers(); paint(); view.focus?.() }
    place()
    el.lastChild.onclick = remove
    el.onkeydown = e => {
      const far = e.shiftKey ? 10 : 1, d = { ArrowLeft: [-far, 0], ArrowRight: [far, 0], ArrowUp: [0, -far], ArrowDown: [0, far] }[e.key]
      if (d) { e.preventDefault(); move(c.x + d[0] / view.width, c.y + d[1] / view.height) }
      if (e.key === 'Delete' || e.key === 'Backspace') remove()
    }
    el.onpointerdown = e => {
      if (e.target.tagName === 'BUTTON' || saving) return
      el.setPointerCapture(e.pointerId)
      const r = view.getBoundingClientRect(), dx = e.clientX / r.width - c.x, dy = e.clientY / r.height - c.y
      el.onpointermove = m => move(m.clientX / r.width - dx, m.clientY / r.height - dy)
      el.onpointerup = el.onpointercancel = () => { el.onpointermove = null }
    }
    return el
  }))
  $('hide').hidden = covers.length > 0
  $('hide').textContent = clip.video ? 'Add a cover' : 'Cover the private parts'
  $('under').hidden = !covers.length
}
$('hide').onclick = () => {
  covers = clip.video ? [{ x: .35, y: .4, w: .3, h: .14 }] : PRIVATE.map(c => ({ ...c }))
  layCovers(); paint()
  say(clip.video ? 'Drag the cover where you need it, or draw another.' : 'Emails and the key are covered. Try looking underneath.')
  $(clip.video ? 'covers' : 'under').focus?.({ preventScroll: true })
}
$('under').onclick = () => {
  $('covers').classList.add('looking'); $('under').disabled = true
  say('Nothing there. The pixels were replaced, not blurred.')
  setTimeout(() => { $('covers').classList.remove('looking'); $('under').disabled = false }, 2600)
}
view.onpointerdown = e => {
  if (saving || e.button) return
  view.setPointerCapture(e.pointerId)
  const r = view.getBoundingClientRect(), at = m => [Math.min(1, Math.max(0, (m.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (m.clientY - r.top) / r.height))]
  const [x, y] = at(e), c = { x, y, w: 0, h: 0 }
  covers.push(c)
  view.onpointermove = m => { const [u, v] = at(m); Object.assign(c, { x: Math.min(x, u), y: Math.min(y, v), w: Math.abs(u - x), h: Math.abs(v - y) }); paint() }
  view.onpointerup = view.onpointercancel = () => {
    view.onpointermove = view.onpointerup = view.onpointercancel = null
    if (c.w < .012 || c.h < .012) covers.pop() // a click, not a drag
    else say('Covered. Drag it to move it, or try looking underneath.')
    layCovers(); paint()
  }
}

// ---- Saving: plays the covered picture once and records that, nothing else. ----
$('save').onclick = async () => {
  if (saving) return
  const type = ['video/webm;codecs=vp9', 'video/webm', 'video/mp4'].find(t => window.MediaRecorder?.isTypeSupported(t))
  if (!type || !view.captureStream) return say('This browser can’t save video. Try Chrome or Edge on a computer.')
  setPlaying(false); seek(0)
  if (clip.video) await new Promise(done => { clip.video.onseeked = done; setTimeout(done, 800) })
  paint()
  const parts = [], recorder = new MediaRecorder(view.captureStream(30), { mimeType: type, videoBitsPerSecond: 6e6 })
  recorder.ondataavailable = e => e.data.size && parts.push(e.data)
  recorder.onstop = () => {
    const blob = new Blob(parts, { type: type.split(';')[0] }), a = document.createElement('a')
    window.lastSaved = blob
    a.href = URL.createObjectURL(blob); a.download = `8x-capture.${type.includes('mp4') ? 'mp4' : 'webm'}`; a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 60000)
    saving = null; $('save').disabled = $('seek').disabled = $('play').disabled = false; $('save').textContent = 'Save a copy'
    say(`Saved, ${(blob.size / 1e6).toFixed(1)} MB.${covers.length ? ' Covered parts are not in the file.' : ' Nothing was covered.'}`)
  }
  saving = recorder
  $('save').disabled = $('seek').disabled = $('play').disabled = true
  say('Saving takes as long as the recording. Keep this tab in front.')
  recorder.start(500); setPlaying(true)
}

// ---- Recording this computer's screen ----
$('record').onclick = async () => {
  if (recording) return recording.stop()
  let stream
  try { stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30 }, audio: false }) }
  catch (error) { return notice(error.name === 'NotAllowedError' ? 'Nothing was chosen, so nothing was recorded.' : 'This browser couldn’t start a recording. Try Chrome or Edge on a computer.') }
  shut()
  const parts = [], began = performance.now()
  recording = new MediaRecorder(stream, { videoBitsPerSecond: 8e6 })
  recording.ondataavailable = e => e.data.size && parts.push(e.data)
  stream.getVideoTracks()[0].onended = () => recording?.state === 'recording' && recording.stop()
  const tick = setInterval(() => notice(`Recording ${clock((performance.now() - began) / 1000)}`, true), 250)
  recording.onstop = async () => {
    clearInterval(tick)
    const length = (performance.now() - began) / 1000, blob = new Blob(parts, { type: recording.mimeType })
    stream.getTracks().forEach(t => t.stop())
    recording = null; $('record').textContent = 'Start recording'; $('watch').hidden = false; notice('')
    const video = document.createElement('video')
    video.muted = video.playsInline = true; video.src = URL.createObjectURL(blob)
    try {
      await new Promise((ok, no) => { video.onloadeddata = ok; video.onerror = no; setTimeout(no, 6000) })
      // Browser recordings don't say how long they are until the end is visited.
      video.currentTime = 1e7
      await new Promise(done => { video.onseeked = done; setTimeout(done, 2000) })
      load({ video, length: Number.isFinite(video.duration) ? video.duration : length, bug: 0 })
      reveal(false)
    } catch { notice('That recording was too short to open. Try again.') }
  }
  recording.start(1000)
  $('record').textContent = 'Stop recording'; $('watch').hidden = true
}
function notice(text, on = false) { $('notice').textContent = text; $('notice').classList.toggle('live', on) }

// ---- The glass, and the light that opens ----
let glass = null, pointer = 0, turn = 0, seen = true, quality = 1, slow = 0, still = 0
function measure() {
  const stage = $('stage').getBoundingClientRect(), r = $('screen').getBoundingClientRect()
  $('stage').style.setProperty('--tall', $('screen').offsetHeight + 'px')
  return { w: stage.width, h: stage.height, player: r, mid: r.height ? r.top - stage.top + r.height / 2 : 0 }
}
function fit() {
  if (!glass) return
  const { w, h } = measure(), scale = Math.min(devicePixelRatio || 1, 1.5, 1500 / w) * quality
  const W = Math.round(w * scale), H = Math.round(h * scale)
  if (Math.abs(W - (glass.w || 0)) > 2 || Math.abs(H - (glass.h || 0)) > 2) glass.resize(W, H)
}
function compose(now) {
  const m = measure(), s = glass.scene, D = 5.6, shown = smooth(open)
  turn += ((calm ? 0 : pointer) - turn) * .06
  // Closed, the X fits the stage. Open, the glass is as tall as the recording.
  const closed = Math.min(m.h * .52 / 1.09, m.w * .82 / 2), tall = m.player.height ? m.player.height / 1.09 : closed
  const unit = closed + (tall - closed) * shown, zoom = unit * D / (m.h / 2)
  const middle = m.h * .37, y = middle + ((m.mid || middle) - middle) * shown
  const lift = (y - m.h / 2) / unit // the glass sits above or below the middle
  Object.assign(s, { eye: [0, lift + .0, D], look: [0, lift, 0], zoom, waves: 6, aperture: 0 })
  const half = m.player.width / 2 / unit
  s.gap = shown * (half + .035); s.turn = turn * .16 + shown * .16
  s.lamp = (calm ? .3 : Math.sin(now / 5200) * .55) + turn * .5
  s.power = 1 - shown * .45; s.star = Math.max(0, 1 - shown * 1.6); s.line = shown * .3; s.fade = 1
  const deep = (D + .42) / D, rise = smooth((open - .22) / .78)
  s.screen = [lift * (1 - deep), half * deep * .995, Math.max(.0001, rise * m.player.height / 2 / unit * deep * .995), rise > 0 ? .5 - shown * .22 : 0]
  $('screen').style.setProperty('--shut', 50 - rise * 50 + '%')
  $('player').style.opacity = open > .22 ? 1 : 0
}
let textured = 0
function loop(now) {
  const dt = Math.min(.1, (now - last) / 1000); last = now
  if (playing) {
    time = clip.video ? clip.video.currentTime : time + dt
    if (time >= clip.length - .03 || clip.video?.ended) {
      time = clip.length; setPlaying(false)
      if (saving) { const r = saving; setTimeout(() => r.state === 'recording' && r.stop(), 200) }
    }
    paint(); showTime()
    if (saving) $('save').textContent = `Saving ${Math.min(99, Math.round(time / clip.length * 100))}%`
  } else if (clip.video && open) paint()
  if (open !== wanted) open = calm ? wanted : wanted > open ? Math.min(1, open + dt / 1.05) : Math.max(0, open - dt / .7)
  if (open === 0 && wanted === 0) $('player').hidden = true
  if (glass && seen) {
    if (open > 0 && now - textured > 160) { glass.setPicture(view); textured = now }
    fit(); compose(now)
    if (calm && open === wanted) { if (still < 60) { glass.add(still++ ? 1 : 0); glass.present() } }
    else { still = 0; const moving = open !== wanted; glass.add(moving ? .35 : .84); if (moving) glass.add(1); glass.present() }
    // Slower computers get a smaller picture instead of a jerky one.
    slow = dt > .026 ? slow + 1 : Math.max(0, slow - .5)
    if (slow > 40 && quality > .45) { quality *= .8; slow = 0 }
  } else if (!glass) { $('screen').style.setProperty('--shut', 50 - smooth(open) * 50 + '%') }
  requestAnimationFrame(loop)
}
function reveal(start = true) {
  $('player').hidden = false; wanted = 1; still = 0
  $('stage').classList.add('open'); measure()
  $('stage').scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' })
  if (start) setTimeout(() => wanted && setPlaying(true), calm ? 0 : 1000)
  setTimeout(() => $('play').focus({ preventScroll: true }), 50)
}
function shut() { setPlaying(false); wanted = 0; still = 0; $('stage').classList.remove('open') }
const watch = () => { if (clip.video) load({ length: DEMO.length, video: null, bug: DEMO.bug }); reveal() }
$('watch').onclick = watch
$('glass').onclick = () => { if (!wanted && !recording) watch() }
$('close').onclick = () => { if (saving) return; shut(); scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' }); $('watch').focus({ preventScroll: true }) }
$('play').onclick = () => setPlaying(!playing)
$('seek').oninput = e => { setPlaying(false); seek(+e.target.value) }
$('stage').onpointermove = e => { if (e.pointerType === 'mouse') pointer = e.clientX / innerWidth * 2 - 1 }

if (!navigator.mediaDevices?.getDisplayMedia) { $('record').hidden = true; $('watch').className = 'primary' }
// No film file, or one this browser can't play: show the still, never an error box.
const film = document.querySelector('video')
const noFilm = () => film.isConnected && film.replaceWith(Object.assign(new Image(), { src: 'poster.webp', alt: 'Two glass triangles meeting at a point of light', className: 'still' }))
film.onerror = noFilm
if (film.error || film.networkState === HTMLMediaElement.NETWORK_NO_SOURCE) noFilm()
$('beam').oninput = e => $('split').style.setProperty('--at', e.target.value + '%')
Promise.all(['500 17px "Instrument Sans"', '600 17px "Instrument Sans"', '500 17px "Geist Mono"'].map(f => document.fonts.load(f))).then(() => {
  load(clip)
  for (const id of ['before', 'after']) { const g = $(id).getContext('2d'); drawDemo(g, 16); if (id === 'after') paintCovers(g, PRIVATE) }
})
function poster() {
  const still = Object.assign(new Image(), { src: 'poster.webp', id: 'glass', alt: '' })
  still.onclick = $('glass').onclick
  $('glass').replaceWith(still)
}
try {
  glass = new Glass($('glass'))
  $('glass').addEventListener('webglcontextlost', () => { glass = null; poster() })
  new IntersectionObserver(([e]) => { seen = e.isIntersecting }).observe($('stage'))
} catch { poster() }
requestAnimationFrame(loop)
