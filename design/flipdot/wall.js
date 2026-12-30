/* A wall of flip-dots: small discs, light on one side and black on the other,
   that turn over on a diagonal axle. Everything is drawn from geometry and
   light in WebGL2. The page and the film use this same file. */
'use strict'

const FLIP = 0.17 // seconds for one disc to turn over

const GLYPHS = {
  A: '0E11111F111111', B: '1E11111E11111E', C: '0E11101010110E', D: '1E11111111111E',
  E: '1F10101E10101F', F: '1F10101E101010', G: '0E11101711110F', H: '1111111F111111',
  I: '0E04040404040E', J: '0702020202120C', K: '11121418141211', L: '1010101010101F',
  M: '111B1515111111', N: '11111915131111', O: '0E11111111110E', P: '1E11111E101010',
  Q: '0E11111115120D', R: '1E11111E141211', S: '0F10100E01011E', T: '1F040404040404',
  U: '1111111111110E', V: '11111111110A04', W: '1111111515150A', X: '11110A040A1111',
  Y: '1111110A040404', Z: '1F01020408101F',
  0: '0E11131519110E', 1: '040C040404040E', 2: '0E11010204081F', 3: '1F02040201110E',
  4: '02060A121F0202', 5: '1F101E0101110E', 6: '0608101E11110E', 7: '1F010204080808',
  8: '0E11110E11110E', 9: '0E11110F01020C',
  '.': '00000000000C0C', ',': '000000000C0408', ':': '000C0C000C0C00', '-': '0000001F000000',
  '/': '00010204081000', '@': '0E11010D15150E', '!': '04040404000004', '?': '0E110102040004',
  '#': '0A0A1F0A1F0A0A', $: '040F140E051E04', '%': '18190204081303', '+': '0004041F040400',
  '=': '00001F001F0000', _: '0000000000001F', '(': '02040808080402', ')': '08040202020408',
  "'": '0C040800000000', '"': '0A0A0A00000000', '&': '0C12140815120D', '*': '0004150E150400',
}

const VERTEX = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;      // disc mesh, radius 1
layout(location=1) in vec3 aNormal;
layout(location=2) in vec3 aFlip;     // from, to, start time
layout(location=3) in float aId;
uniform mat4 uView;
uniform vec2 uGrid;
uniform float uTime;
uniform float uFlip;
out vec3 vWorld; out vec3 vNormal; out float vSide; out float vRand; out vec2 vLocal;
float hash(float n){ return fract(sin(n*12.9898)*43758.5453); }
float turn(float t){                  // fast throw, small bounce against the stop
  t = clamp(t, 0., 1.);
  float a = smoothstep(0., .72, t);
  float b = t > .72 ? sin((t-.72)/.28*3.14159)*.075*(1.-t)*3.2 : 0.;
  return a - b;
}
void main(){
  float col = mod(aId, uGrid.x), row = floor(aId/uGrid.x);
  float r1 = hash(aId+1.), r2 = hash(aId+77.), r3 = hash(aId+191.);
  float k = mix(aFlip.x, aFlip.y, turn((uTime-aFlip.z)/(uFlip*(.85+.4*r1))));
  // No two discs rest at quite the same angle, so light catches them unevenly.
  float angle = (1.-k)*3.14159 + (r2-.5)*.10;
  vec3 axle = normalize(vec3(1., 1., (r3-.5)*.06));
  float c = cos(angle), s = sin(angle);
  vec3 p = aPos*vec3(.445,.445,.445);
  vec3 q = p*c + cross(axle,p)*s + axle*dot(axle,p)*(1.-c);
  vec3 n = aNormal*c + cross(axle,aNormal)*s + axle*dot(axle,aNormal)*(1.-c);
  vec3 w = q + vec3(col-uGrid.x*.5+.5, uGrid.y*.5-.5-row, 0.);
  vWorld = w; vNormal = n; vRand = r1; vLocal = aPos.xy;
  vSide = aNormal.z;
  gl_Position = uView*vec4(w,1.);
}`

const LIGHT = `
uniform vec3 uEye; uniform vec3 uLamp; uniform float uPower;
vec3 lit(vec3 p, vec3 n, vec3 albedo, float gloss, float sheen){
  vec3 v = normalize(uEye-p), toLamp = uLamp-p;
  float d2 = dot(toLamp,toLamp); vec3 l = toLamp/sqrt(d2);
  float fall = uPower/(d2+uPower*.12);
  float diffuse = max(dot(n,l),0.);
  vec3 h = normalize(l+v);
  float spec = pow(max(dot(n,h),0.),gloss)*sheen;
  // A long tube light overhead, seen only as a reflection.
  vec3 r = reflect(-v,n);
  float tube = smoothstep(.10,.0,abs(r.y-.62))*smoothstep(1.,.2,abs(r.x))*sheen*.35;
  float fresnel = pow(1.-max(dot(n,v),0.),4.);
  vec3 warm = vec3(1.,.965,.90), cool = vec3(.62,.74,.95);
  return albedo*(warm*diffuse*fall*2.5 + cool*(.10+.09*n.y)) + warm*spec*fall + cool*(tube+fresnel*sheen*.22);
}
vec3 film(vec3 c){ c=max(c,0.); c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14); return pow(clamp(c,0.,1.),vec3(1./2.2)); }
`

const DISC = `#version 300 es
precision highp float;
in vec3 vWorld; in vec3 vNormal; in float vSide; in float vRand; in vec2 vLocal;
out vec4 color; uniform float uLinear;
${LIGHT}
void main(){
  vec3 n = normalize(vNormal);
  float r = length(vLocal);
  vec3 c;
  if (vSide > .5) {          // powder-coated light face
    n = normalize(n + vec3(vLocal,0.)*smoothstep(.86,1.,r)*.5);
    // Moulded lip, a slightly dished centre, and a little wear.
    float dish = mix(.80,1.,smoothstep(.0,.9,r)) * mix(1.,.72,smoothstep(.90,.97,r)*step(r,.985));
    float wear = fract(sin(dot(floor(vLocal*34.),vec2(12.9,78.2))+vRand*90.)*43758.5);
    n = normalize(n + vec3(-vLocal*.16,0.));
    c = lit(vWorld, n, vec3(.60,.595,.565)*(.88+.16*vRand)*dish*(.975+.05*wear), 14., .16);
  } else if (vSide < -.5) {  // satin black face
    n = normalize(n + vec3(vLocal,0.)*smoothstep(.86,1.,r)*.5);
    c = lit(vWorld, n, vec3(.012), 34., .22);
  } else c = lit(vWorld, n, vec3(.34), 20., .25);   // bare plastic edge
  color = vec4(uLinear>.5 ? c : film(c), 1.);
}`

const PANEL_V = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
uniform mat4 uView; out vec3 vWorld;
void main(){ vWorld=aPos; gl_Position=uView*vec4(aPos,1.); }`

const PANEL = `#version 300 es
precision highp float;
in vec3 vWorld; out vec4 color;
uniform vec2 uGrid; uniform sampler2D uState; uniform float uTime; uniform float uFlip; uniform float uLinear;
uniform vec3 uWallColor;
${LIGHT}
float hash(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y); }
void main(){
  vec2 half_ = uGrid*.5, p = vWorld.xy; vec3 c;
  vec2 out_ = abs(p)-half_;
  float edge = max(out_.x,out_.y);
  if (edge > 1.6) {                       // the painted wall behind
    float grain = noise(p*3.)*.5+noise(p*17.)*.5;
    vec3 n = normalize(vec3((noise(p*2.1)-.5)*.05,(noise(p*2.1+9.)-.5)*.05,1.));
    // Shadow the board throws on the wall, away from the lamp.
    vec2 off = normalize(-uLamp.xy+vec2(.001))*3.2;
    vec2 s = abs(p-off)-half_-1.2; float sd = length(max(s,0.))+min(max(s.x,s.y),0.);
    float shade = mix(.34,1.,smoothstep(-2.5,6.5,sd));
    c = lit(vWorld,n,uWallColor*(.96+.07*grain),12.,.015)*shade;
  } else if (edge > 0.) {                 // aluminium frame, painted black
    float b = edge/1.6; vec2 dir = out_.x>out_.y ? vec2(sign(p.x),0.) : vec2(0.,sign(p.y));
    float tilt = b<.12 ? -.9 : b>.86 ? .9 : 0.;
    c = lit(vWorld,normalize(vec3(dir*tilt,1.)),vec3(.030),26.,.24);
  } else {
    vec2 g = vec2(p.x+half_.x, half_.y-p.y), cell = floor(g), f = fract(g)-.5;
    f.y = -f.y;
    float r = length(f);
    vec3 toLamp = normalize(uLamp-vWorld);
    // Round well with a lit lip on the far side from the lamp.
    float well = smoothstep(.485,.455,r);
    float lip = smoothstep(.50,.475,r)*smoothstep(.445,.47,r);
    vec3 n = normalize(vec3(-f/max(r,.001)*lip*1.3 + (hash(floor(g*24.))-.5)*.10,1.));
    c = lit(vWorld,n,vec3(.020),16.,.10);
    vec3 st = texelFetch(uState, ivec2(cell), 0).xyz;
    float k = mix(st.x,st.y,smoothstep(0.,1.,(uTime-st.z)/uFlip));
    float open = 1.-abs(k*2.-1.);          // 1 while the disc stands on edge
    float deep = mix(.10,.42,open);
    c *= mix(1.,deep,well);
    // Light passing the standing disc falls on the well floor.
    vec2 sh = f + toLamp.xy*.34;
    c += vec3(.05,.048,.044)*open*well*smoothstep(.10,.32,abs(dot(sh,vec2(.7071,-.7071))));
    // Post of the electromagnet, in the corner the disc is notched for.
    vec2 post = abs(f-vec2(.36,-.36)); float pm = smoothstep(.075,.055,max(post.x,post.y));
    c = mix(c, lit(vWorld,vec3(0.,0.,1.),vec3(.05),40.,.5), pm);
    // Joints between modules of 16 by 14, and their screws.
    vec2 m = mod(g,vec2(16.,14.)); vec2 e = min(m,vec2(16.,14.)-m); float joint=min(e.x,e.y);
    c *= mix(.12,1.,smoothstep(.012,.045,joint));
  }
  color = vec4(uLinear>.5 ? c : film(c), 1.);
}`

function program(gl, vs, fs) {
  const p = gl.createProgram()
  for (const [type, source] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(type)
    gl.shaderSource(s, source)
    gl.compileShader(s)
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s))
    gl.attachShader(p, s)
  }
  gl.linkProgram(p)
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p))
  const u = {}
  for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
    const { name } = gl.getActiveUniform(p, i)
    u[name] = gl.getUniformLocation(p, name)
  }
  return { p, u }
}

/** Disc with a notch, as triangles: light face, dark face, edge. */
function discMesh(segments) {
  const ring = []
  for (let i = 0; i < segments; i++) {
    const a = i / segments * Math.PI * 2
    let d = Math.abs(((a + Math.PI / 4 + Math.PI) % (Math.PI * 2)) - Math.PI) // from the lower right
    const r = d < 0.22 ? 0.78 : 1
    ring.push([Math.cos(a) * r, Math.sin(a) * r])
  }
  const v = [], h = 0.055
  const put = (x, y, z, nx, ny, nz) => v.push(x, y, z, nx, ny, nz)
  ring.forEach(([x, y], i) => {
    const [X, Y] = ring[(i + 1) % segments]
    put(0, 0, h, 0, 0, 1); put(x, y, h, 0, 0, 1); put(X, Y, h, 0, 0, 1)
    put(0, 0, -h, 0, 0, -1); put(X, Y, -h, 0, 0, -1); put(x, y, -h, 0, 0, -1)
    const l = Math.hypot(x, y), L = Math.hypot(X, Y)
    put(x, y, h, x / l, y / l, 0); put(x, y, -h, x / l, y / l, 0); put(X, Y, h, X / L, Y / L, 0)
    put(X, Y, h, X / L, Y / L, 0); put(x, y, -h, x / l, y / l, 0); put(X, Y, -h, X / L, Y / L, 0)
  })
  return new Float32Array(v)
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const unit = a => { const l = Math.hypot(...a); return a.map(v => v / l) }

/** Camera at `eye` looking at `at`. `lens` moves the eye while `at` stays sharp. */
function camera(eye, at, fov, aspect, lens = [0, 0], jitter = [0, 0]) {
  const back0 = unit(sub(eye, at)), right0 = unit(cross([0, 1, 0], back0)), up0 = cross(back0, right0)
  const e = eye.map((v, i) => v + right0[i] * lens[0] + up0[i] * lens[1])
  const focus = Math.hypot(...sub(eye, at))
  const f = 1 / Math.tan(fov / 2), n = 0.05, far = 900
  // The view keeps its direction; the picture is sheared so the focus plane stays still.
  const sx = lens[0] / focus * f / aspect + jitter[0], sy = lens[1] / focus * f + jitter[1]
  const P = [[f / aspect, 0, -sx, 0], [0, f, -sy, 0], [0, 0, (far + n) / (n - far), 2 * far * n / (n - far)], [0, 0, -1, 0]]
  const V = [[...right0, -dot(right0, e)], [...up0, -dot(up0, e)], [...back0, -dot(back0, e)], [0, 0, 0, 1]]
  const M = new Float32Array(16)
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) for (let k = 0; k < 4; k++) M[c * 4 + r] += P[r][k] * V[k][c]
  return { matrix: M, eye: e }
}

class Wall {
  constructor(canvas, cols, rows, { linear = false, segments = 28, wall = [0.80, 0.335, 0.004] } = {}) {
    this.canvas = canvas
    const gl = this.gl = canvas.getContext('webgl2', { antialias: !linear, alpha: false, preserveDrawingBuffer: true })
    if (!gl) throw new Error('WebGL2 is not available')
    this.linear = linear
    this.wallColor = wall
    this.disc = program(gl, VERTEX, DISC)
    this.panel = program(gl, PANEL_V, PANEL)
    this.mesh = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, this.mesh)
    const data = discMesh(segments)
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW)
    this.vertices = data.length / 6
    this.flips = gl.createBuffer()
    this.ids = gl.createBuffer()
    this.discs = gl.createVertexArray()
    gl.bindVertexArray(this.discs)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.mesh)
    for (const [i, offset] of [[0, 0], [1, 12]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, offset) }
    for (const [i, buffer, size] of [[2, this.flips, 3], [3, this.ids, 1]]) {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
      gl.enableVertexAttribArray(i)
      gl.vertexAttribPointer(i, size, gl.FLOAT, false, 0, 0)
      gl.vertexAttribDivisor(i, 1)
    }
    this.plate = gl.createVertexArray()
    gl.bindVertexArray(this.plate)
    this.plateData = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, this.plateData)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0)
    this.texture = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, this.texture)
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST)
    gl.enable(gl.DEPTH_TEST)
    this.lamp = [-60, 58, 70]
    this.power = 9000
    this.log = null
    this.resize(cols, rows)
  }

  resize(cols, rows) {
    const gl = this.gl
    this.cols = cols
    this.rows = rows
    this.count = cols * rows
    this.state = new Float32Array(this.count * 3)   // from, to, start
    gl.bindBuffer(gl.ARRAY_BUFFER, this.ids)
    gl.bufferData(gl.ARRAY_BUFFER, Float32Array.from({ length: this.count }, (_, i) => i), gl.STATIC_DRAW)
    const z = -0.16, X = 600, Y = 400
    gl.bindBuffer(gl.ARRAY_BUFFER, this.plateData)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-X, -Y, z, X, -Y, z, -X, Y, z, X, Y, z]), gl.STATIC_DRAW)
    this.dirty = true
    this.settled = 0
  }

  /** Where the disc is heading: 1 light, 0 dark. */
  target(i) { return this.state[i * 3 + 1] }

  flip(i, to, at) {
    const s = this.state, k = i * 3
    if (s[k + 1] === to) return false
    s[k] = s[k + 1]
    s[k + 1] = to
    s[k + 2] = at
    this.dirty = true
    this.settled = Math.max(this.settled, at + FLIP * 1.4)
    this.log?.push([at, i, to])
    return true
  }

  draw(time, view, flip = FLIP) {
    const gl = this.gl
    if (this.dirty) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.flips)
      gl.bufferData(gl.ARRAY_BUFFER, this.state, gl.DYNAMIC_DRAW)
      gl.bindTexture(gl.TEXTURE_2D, this.texture)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB32F, this.cols, this.rows, 0, gl.RGB, gl.FLOAT, this.state)
      this.dirty = false
    }
    gl.clearColor(0, 0, 0, 1)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    for (const { p, u } of [this.panel, this.disc]) {
      gl.useProgram(p)
      gl.uniformMatrix4fv(u.uView, false, view.matrix)
      gl.uniform3fv(u.uEye, view.eye)
      gl.uniform3fv(u.uLamp, this.lamp)
      gl.uniform1f(u.uPower, this.power)
      gl.uniform2f(u.uGrid, this.cols, this.rows)
      gl.uniform1f(u.uTime, time)
      gl.uniform1f(u.uFlip, flip)
      gl.uniform1f(u.uLinear, this.linear ? 1 : 0)
      if (u.uWallColor) gl.uniform3fv(u.uWallColor, this.wallColor)
      gl.bindVertexArray(p === this.panel.p ? this.plate : this.discs)
      if (p === this.panel.p) gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
      else gl.drawArraysInstanced(gl.TRIANGLES, 0, this.vertices, this.count)
    }
  }
}

/** Writes dot-matrix text into a picture of 0s and 1s. Returns the lines' boxes. */
function writeLines(cols, rows, lines, { left = 4, top = 4, step = 11, right = true } = {}) {
  const bits = new Uint8Array(cols * rows), boxes = []
  const put = (text, x, y) => {
    for (const letter of text) {
      const g = GLYPHS[letter]
      if (g) for (let r = 0; r < 7; r++) {
        const row = parseInt(g.substr(r * 2, 2), 16)
        for (let c = 0; c < 5; c++) if (row >> (4 - c) & 1 && x + c >= 0 && x + c < cols && y + r < rows) bits[(y + r) * cols + x + c] = 1
      }
      x += 6
    }
  }
  lines.forEach((line, i) => {
    const [text, end] = Array.isArray(line) ? line : [line]
    const y = top + i * step, x = left
    put(text, x, y)
    boxes.push({ x: x - 1, y: y - 1, w: text.length * 6 + 1, h: 9 })
    if (end && right) put(end, cols - left - end.length * 6 + 1, y)
  })
  return { bits, boxes }
}

/** Sets large words in a normal typeface, reduced to dots. */
function writeLarge(cols, rows, lines, size, font = 'Overpass', { gap = 1.02, left = null, weight = 900 } = {}) {
  const c = document.createElement('canvas')
  c.width = cols; c.height = rows
  const g = c.getContext('2d', { willReadFrequently: true })
  g.fillStyle = '#fff'
  g.font = `${weight} ${size}px ${font}, sans-serif`
  g.textBaseline = 'alphabetic'
  g.letterSpacing = '0.5px'
  const step = size * gap, cap = size * 0.7
  const y0 = (rows - (step * (lines.length - 1) + cap)) / 2 + cap
  lines.forEach((t, i) => {
    const w = g.measureText(t).width
    g.fillText(t, Math.round(left ?? (cols - w) / 2), Math.round(y0 + i * step))
  })
  const d = g.getImageData(0, 0, cols, rows).data
  return Uint8Array.from({ length: cols * rows }, (_, i) => d[i * 4 + 3] > 118 ? 1 : 0)
}
