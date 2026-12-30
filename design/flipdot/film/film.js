/* The film: a timetable of flips, a camera path, and a renderer that averages
   many samples per frame over the shutter and the lens. */
'use strict'
const COLS = 144, ROWS = 56, LENGTH = 15, W = 1920, H = 1080

let seed = 7
const random = () => ((seed = Math.imul(seed ^ seed >>> 15, 1 | seed) + 0x6D2B79F5 | 0) >>> 0) / 4294967296
const at = (col, row) => [col - COLS / 2 + .5, ROWS / 2 - .5 - row]

function timetable() {
  const flips = [], now = new Uint8Array(COLS * ROWS)
  const set = (i, to, t) => { if (now[i] !== to) { flips.push([t, i, to]); now[i] = to } }
  const each = fn => { for (let i = 0; i < COLS * ROWS; i++) fn(i, i % COLS, Math.floor(i / COLS)) }
  /** A ring of light runs outwards; what it leaves behind is the new picture. */
  const ring = (bits, start, col, row, speed, turned = true) => each((i, c, r) => {
    const t = start + Math.hypot(c - col, r - row) / speed + random() * .05
    if (turned && !now[i] && !bits[i]) { set(i, 1, t); set(i, 0, t + .24 + random() * .05) }
    else if (turned && now[i] && bits[i]) { set(i, 0, t); set(i, 1, t + .24 + random() * .05) }
    else set(i, bits[i], t)
  })

  const { bits, boxes } = writeLines(COLS, ROWS, [['POST /LOGIN', '500'], 'NINA@EXAMPLE.COM', 'TOKEN 7F3A-9C21-E0B4', 'SESSION IS NULL'], { top: 7, step: 12 })
  // Close up: a few discs on the @ go first.
  const first = [], email = boxes[1]
  each((i, c, r) => { if (bits[i] && c > 27 && c < 34 && r > 18 && r < 26) first.push(i) })
  ;[[8, .5], [3, .95], [11, 1.08], [6, 1.3], [14, 1.36]].forEach(([k, t]) => set(first[k % first.length], 1, t))
  ring(bits, 1.62, 30, 22, 62)

  const token = { ...boxes[2], x: boxes[2].x + 36, w: boxes[2].w - 36 }
  const cover = (b, start, seconds) => each((i, c, r) => {
    if (c < b.x || c >= b.x + b.w || r < b.y || r >= b.y + b.h) return
    set(i, 1, start + (c - b.x) / b.w * seconds + random() * .06)
  })
  cover(email, 5.15, .62)
  cover(token, 6.0, .55)
  // Looking underneath: the backs are blank.
  each((i, c, r) => {
    if (c < token.x || c >= token.x + token.w || r < token.y || r >= token.y + token.h) return
    const d = Math.hypot(c - 62, r - 34.5) / 34 + random() * .07
    set(i, 0, 8.15 + d); set(i, 1, 9.75 + d * .7)
  })
  ring(writeLarge(COLS, ROWS, ['Hidden', 'means gone.'], 22), 10.75, 62, 34, 105)
  ring(writeLarge(COLS, ROWS, ['8x Capture'], 24), 12.95, 0, 28, 150)
  return flips.sort((a, b) => a[0] - b[0])
}

const PATH = [ // time, what is centred, distance, turn, tilt, lens
  [0.0, [...at(30.5, 22)], 6.2, -.62, -.42, .20],
  [1.7, [...at(31, 22)], 8.0, -.50, -.34, .20],
  [4.2, [0, 0], 126, 0, 0, .3],
  [6.75, [0, 0], 119, .03, .01, .3],
  [8.1, [...at(62, 34.5)], 15, .60, .40, .36],
  [10.5, [...at(66, 34.5)], 17.5, .44, .30, .36],
  [12.3, [0, 0], 134, -.05, .03, .3],
  [15.0, [0, 0], 126, 0, 0, .3],
]
const smoother = x => x * x * x * (x * (x * 6 - 15) + 10)
function pose(t) {
  let k = PATH.findIndex(p => p[0] > t)
  if (k < 1) k = k === 0 ? 1 : PATH.length - 1
  const a = PATH[k - 1], b = PATH[k], x = Math.min(1, (t - a[0]) / (b[0] - a[0])), e = smoother(x)
  const mix = (p, q) => p + (q - p) * e
  const distance = Math.exp(mix(Math.log(a[2]), Math.log(b[2])))
  // Centre moves with the zoom, so the subject doesn't slide out of view.
  const z = Math.abs(b[2] - a[2]) < 30 ? e : (distance - a[2]) / (b[2] - a[2])
  const c = [0, 1].map(i => a[1][i] + (b[1][i] - a[1][i]) * z)
  const turn = mix(a[3], b[3]) + Math.sin(t * .9) * .006, tilt = mix(a[4], b[4]) + Math.cos(t * .7) * .005
  const eye = [c[0] + Math.sin(turn) * Math.cos(tilt) * distance, c[1] - Math.sin(tilt) * distance, Math.cos(turn) * Math.cos(tilt) * distance]
  return { eye, look: [...c, 0], lens: mix(a[5], b[5]) * Math.min(1, distance / 9) }
}

const canvas = document.getElementById('c')
const wall = new Wall(canvas, COLS, ROWS, { linear: true, segments: 40 })
const gl = wall.gl
gl.getExtension('EXT_color_buffer_float'); gl.getExtension('EXT_float_blend')
function target(format, depth) {
  const f = gl.createFramebuffer(), t = gl.createTexture()
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, format, W, H)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
  gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0)
  if (depth) { const d = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, W, H); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d) }
  gl.activeTexture(gl.TEXTURE0)
  return { f, t }
}
const one = target(gl.RGBA16F, true), sum = target(gl.RGBA32F, false)
const FULL = `#version 300 es
void main(){ vec2 p=vec2(gl_VertexID%2,gl_VertexID/2)*4.-1.; gl_Position=vec4(p,0.,1.); }`
const add = program(gl, FULL, `#version 300 es
precision highp float; uniform sampler2D uPicture; out vec4 c; void main(){ c=vec4(min(texelFetch(uPicture,ivec2(gl_FragCoord.xy),0).rgb,vec3(12.)),1.); }`)
const finish = program(gl, FULL, `#version 300 es
precision highp float; uniform sampler2D uPicture; uniform float uSeed; out vec4 o;
float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233))+uSeed)*43758.5453); }
void main(){ ivec2 p=ivec2(gl_FragCoord.xy); vec4 s=texelFetch(uPicture,p,0); vec3 c=s.rgb/s.a;
 vec2 v=gl_FragCoord.xy/vec2(${W}.,${H}.)-.5; c*=1.-dot(v,v)*.55;
 c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14); c=pow(clamp(c,0.,1.),vec3(1./2.2));
 o=vec4(c+(h(gl_FragCoord.xy)-.5)*.014,1.); }`)
const none = gl.createVertexArray()

const flips = timetable()
let applied = 0
function frame(n, fps, samples) {
  const t0 = n / fps, shutter = .5 / fps
  while (applied < flips.length && flips[applied][0] <= t0 + shutter) { const [t, i, to] = flips[applied++]; wall.flip(i, to, t) }
  gl.viewport(0, 0, W, H)
  gl.bindFramebuffer(gl.FRAMEBUFFER, sum.f); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT)
  for (let s = 0; s < samples; s++) {
    const r = (b, i) => { let f = 1, x = 0; while (i) { f /= b; x += f * (i % b); i = Math.floor(i / b) } return x }
    const k = s + 1, t = t0 + shutter * (s + .5) / samples, p = pose(t)
    const a = r(3, k) * 6.2832, d = Math.sqrt(r(5, k)) * p.lens
    wall.lamp = [-70 + t * 7, 62 - Math.sin(t * .4) * 12, 66]
    const view = camera(p.eye, p.look, .698, W / H, [Math.cos(a) * d, Math.sin(a) * d], [(r(2, k) - .5) * 2 / W, (r(7, k) - .5) * 2 / H])
    gl.bindFramebuffer(gl.FRAMEBUFFER, one.f); gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND)
    wall.draw(t, view)
    gl.bindFramebuffer(gl.FRAMEBUFFER, sum.f); gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE)
    pass(add, one.t)
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.disable(gl.BLEND)
  pass(finish, sum.t, n % 997)
  return canvas.toDataURL('image/jpeg', .97).slice(23)
}
function pass({ p, u }, texture, value) {
  gl.useProgram(p); gl.bindVertexArray(none)
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, texture); gl.uniform1i(u.uPicture, 1)
  if (u.uSeed) gl.uniform1f(u.uSeed, value)
  gl.drawArrays(gl.TRIANGLES, 0, 3); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, wall.texture)
}
/** Jump to a moment, for checking single pictures. */
function still(t, samples) { applied = 0; wall.resize(COLS, ROWS); return frame(Math.round(t * 60), 60, samples) }
