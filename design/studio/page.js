const $ = id => document.getElementById(id)
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
function statusIcon(el, playing, name) {
  el.setAttribute('aria-label', (playing ? 'Pause ' : 'Play ') + name)
  el.querySelector('use').setAttribute('href', playing ? '#pause' : '#play')
}

// The loop runs only while the artwork is visible.
const glass = $('prism')
let motion = !reduced.matches, visible = true
function sync() {
  if (motion && visible && !document.hidden && !$('recorder').open && !running)
    glass.play().catch(() => statusIcon($('motion'), false, 'animation'))
  else glass.pause()
}
glass.onplay = glass.onpause = () => statusIcon($('motion'), !glass.paused, 'animation')
$('motion').onclick = () => { motion = glass.paused; demo(false) }
reduced.onchange = () => { motion = !reduced.matches; sync() }
new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync() }).observe(glass)
document.addEventListener('visibilitychange', sync)

// An animated example with fictional checkout data, seekable without loading a second video.
let running = false, seconds = 0, origin, raf
const chapters = document.querySelectorAll('[data-time]')
const format = t => '00:' + String(Math.floor(t)).padStart(2, '0')
function paint(t) {
  seconds = t
  const part = t < 4 ? 0 : t < 8 ? 1 : 2
  chapters.forEach((el,i) => el.setAttribute('aria-current', String(i===part)))
  $('timeline').value = t
  $('timeline').style.setProperty('--played', t/14*100 + '%')
  $('clock').textContent = format(t) + ' / 00:14'
  $('caption').textContent = t < 4 ? '01  Choose the checkout tab' :
    t < 8 ? '02  Draw a cover over the email' :
    t < 10.8 ? '03  Double-click Pay to reproduce' : 'Two payments. One order.'
  const reveal = Math.min(1, Math.max(0,(t-5.1)/1.4))
  $('email').style.setProperty('--cover', (1-reveal)*100+'%')
  const pointer = document.querySelector('.pointer')
  const points = [[0,27,69],[2,47,4],[3.8,47,4],[5.1,49,33],[6.5,78,39],[7.7,78,39],[9.6,51,58],[11,51,58],[12,79,72],[14,79,72]]
  const index = points.findIndex(p => p[0]>=t) || 1
  const [a,x,y] = points[index-1], [b,X,Y] = points[index]
  let k = (t-a)/(b-a)
  if (reduced.matches) k = +(k>.5)
  else k = k*k*(3-2*k)
  pointer.style.left = x+(X-x)*k+'%'
  pointer.style.top = y+(Y-y)*k+'%'
  const pay = document.querySelector('.pay')
  pay.hidden = t >= 10.8
  pay.classList.toggle('pressed', (t>=10.1 && t<10.26)||(t>=10.45 && t<10.64))
  document.querySelectorAll('.charge').forEach((el,i) => el.hidden = t < 10.8+i*.46)
}
function tick(now) {
  if (!running) return
  paint(Math.min(14, Math.max(0,(now-origin)/1000)))
  if (seconds>=14) demo(false)
  else raf = requestAnimationFrame(tick)
}
function demo(start, time = seconds) {
  cancelAnimationFrame(raf)
  running = start
  paint(start && time>=14 ? 0 : time)
  statusIcon($('toggle'), running, 'demo')
  if (start) {
    origin = performance.now()-seconds*1000
    raf = requestAnimationFrame(tick)
  }
  sync()
}
$('watch').onclick = () => {
  const player = document.querySelector('.demo')
  player.scrollIntoView({block:'center'})
  player.classList.remove('reveal')
  void player.offsetWidth
  player.classList.add('reveal')
  $('toggle').focus({preventScroll:true})
  demo(true,0)
}
$('toggle').onclick = () => demo(!running)
$('timeline').oninput = e => demo(running,Number(e.target.value))
chapters.forEach(el => el.onclick = () => demo(true,Number(el.dataset.time)))
paint(0)

// Temporary, local-only recorder for the design preview. The output stream
// comes from the composited canvas, never the original display track.
const modal = $('recorder'), src = $('source'), canvas = $('surface')
const ctx = canvas.getContext('2d',{alpha:false})
let capture, encoder, boxes, anchor, timer, url, drawFrame
function release() {
  cancelAnimationFrame(drawFrame)
  clearInterval(timer)
  if (capture) capture.getTracks().forEach(track => track.stop())
  src.srcObject = null
  capture = null
}
function reset() {
  release()
  if (url) URL.revokeObjectURL(url)
  url = null
  $('result').removeAttribute('src')
  $('result').load()
  $('save').removeAttribute('href')
  $('save').hidden = $('result').hidden = $('undo').hidden = canvas.hidden = true
  canvas.width = 0
  boxes = []
  anchor = null
  encoder = null
  $('rec-title').textContent = 'Record your screen'
  $('notice').textContent = 'Select a tab, window or display. Add covers before recording. This local preview captures video without audio.'
  $('go').textContent = 'Choose screen'
  $('go').disabled = false
  if (!navigator.mediaDevices?.getDisplayMedia || !window.MediaRecorder || !canvas.captureStream) {
    $('go').disabled = true
    $('notice').textContent = 'Open this preview in desktop Chrome or Edge to record your screen.'
  }
}
document.querySelectorAll('[data-open]').forEach(el => el.onclick = () => {
  reset()
  modal.showModal()
  demo(false)
})
function dismiss() {
  if (encoder?.state==='recording') { encoder.stop(); return }
  if (encoder && !url) return
  modal.close()
}
modal.oncancel = e => { e.preventDefault(); dismiss() }
$('dismiss').onclick = dismiss
modal.onclose = () => { reset(); sync() }
function point(e) {
  const r = canvas.getBoundingClientRect()
  return [(e.clientX-r.left)*canvas.width/r.width, (e.clientY-r.top)*canvas.height/r.height]
}
canvas.onpointerdown = e => {
  if (encoder || anchor || !e.isPrimary) return
  canvas.setPointerCapture(e.pointerId)
  anchor = point(e)
  boxes.push([...anchor,0,0])
}
canvas.onpointermove = e => {
  if (!anchor || !e.isPrimary) return
  const [x,y] = point(e)
  boxes[boxes.length-1] = [...anchor,x-anchor[0],y-anchor[1]]
}
canvas.onlostpointercapture = () => {
  if (!anchor) return
  const [, ,w,h] = boxes.at(-1)
  if (Math.abs(w)<2 || Math.abs(h)<2) boxes.pop()
  anchor = null
  $('undo').disabled = !boxes.length
}
$('undo').onclick = () => { boxes.pop(); $('undo').disabled = !boxes.length }
function draw() {
  ctx.drawImage(src,0,0,canvas.width,canvas.height)
  ctx.fillStyle = 'black'
  for (const [x,y,w,h] of boxes) ctx.fillRect(Math.floor(Math.min(x,x+w)), Math.floor(Math.min(y,y+h)), Math.ceil(Math.abs(w))+1, Math.ceil(Math.abs(h))+1)
}
function preview() {
  draw()
  drawFrame = requestAnimationFrame(preview)
}
async function choose() {
  $('go').disabled = true
  try {
    const stream = await navigator.mediaDevices.getDisplayMedia({video:true,audio:false})
    if (!modal.open) { stream.getTracks().forEach(t=>t.stop()); return }
    capture = stream
    capture.getVideoTracks()[0].onended = () => {
      if (encoder?.state==='recording') encoder.stop()
      else if (!encoder) reset()
    }
    src.srcObject = capture
    await src.play()
    canvas.width = src.videoWidth
    canvas.height = src.videoHeight
    canvas.hidden = $('undo').hidden = false
    $('undo').disabled = true
    $('notice').textContent = 'Drag to cover private details. Covers stay fixed as you scroll. Keep this tab visible alongside the captured window.'
    $('go').textContent = 'Record'
    preview()
  } catch (e) {
    reset()
    $('notice').textContent = e.name==='NotAllowedError' ? 'Screen selection cancelled or denied. Choose a screen to try again.' : 'Unable to capture. Try a desktop Chrome or Edge window.'
  } finally { $('go').disabled = false }
}
function record() {
  const chunks = []
  draw()
  const stream = canvas.captureStream(30)
  const recorder = new MediaRecorder(stream,{mimeType:'video/webm'})
  recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data) }
  recorder.onstop = () => {
    release()
    stream.getTracks().forEach(track=>track.stop())
    if (!chunks.length) { reset(); $('notice').textContent='No frames saved. Try again.'; return }
    url = URL.createObjectURL(new Blob(chunks,{type:recorder.mimeType}))
    $('result').src = $('save').href = url
    canvas.hidden = true
    $('result').hidden = $('save').hidden = false
    $('rec-title').textContent = 'Review your recording'
    $('notice').textContent = 'Check every cover before sharing. Save your clip before closing this window.'
    $('go').textContent = 'Record again'
  }
  recorder.start()
  encoder = recorder
  $('go').textContent = 'Stop recording'
  $('undo').hidden = true
  const started = performance.now()
  const showTime = () => {
    let t = Math.floor((performance.now()-started)/1000)
    $('rec-title').textContent = 'Recording · ' + Math.floor(t/60) + ':' + String(t%60).padStart(2,'0')
  }
  showTime()
  timer = setInterval(showTime,500)
}
$('go').onclick = () => {
  if (url) reset()
  else if (encoder?.state==='recording') encoder.stop()
  else if (!capture) choose()
  else if (!encoder) {
    try { record() }
    catch { reset(); $('notice').textContent = 'WebM capture is unavailable in this browser.' }
  }
}
