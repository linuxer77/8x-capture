/* The recording used in the page and the film: a small invented app with a real
   looking bug. Drawn from the time, so it can be played, scrubbed and exported. */
'use strict'
const DEMO = { width: 1280, height: 720, length: 20, bug: 14 }
const PEOPLE = [
  ['Ines Okafor', 'ines@example.com', 'Team', '€240'], ['Tomas Lind', 'tomas.lind@example.com', 'Solo', '€12'],
  ['Mei Tanaka', 'mei@example.org', 'Team', '€240'], ['Ravi Menon', 'ravi.menon@example.com', 'Team', '€180'],
  ['Clara Voss', 'clara@example.net', 'Solo', '€12'], ['Jonah Reed', 'jonah.reed@example.org', 'Team', '€320'],
]
/** What the demo suggests hiding: the email column and the key. */
const PRIVATE = [{ x: 0.462, y: 0.332, w: 0.215, h: 0.578 }, { x: 0.622, y: 0.128, w: 0.196, h: 0.066 }]

const ease = x => { x = Math.min(1, Math.max(0, x)); return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2 }
const clock = t => `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(Math.floor(t % 60)).padStart(2, '0')}`

function drawDemo(g, t) {
  const { width: W, height: H } = DEMO, sans = '"Instrument Sans", sans-serif', mono = '"Geist Mono", monospace'
  const text = (s, x, y, size = 17, color = '#17171a', weight = 500, face = sans) => { g.font = `${weight} ${size}px ${face}`; g.fillStyle = color; g.fillText(s, x, y) }
  const box = (x, y, w, h, r, fill, line) => { g.beginPath(); g.roundRect(x, y, w, h, r); if (fill) { g.fillStyle = fill; g.fill() } if (line) { g.strokeStyle = line; g.lineWidth = 1.5; g.stroke() } }
  g.save()
  g.scale(g.canvas.width / W, g.canvas.height / H)
  g.textBaseline = 'middle'; g.textAlign = 'left'
  g.fillStyle = '#f3f3f1'; g.fillRect(0, 0, W, H)
  g.fillStyle = '#e8e8e5'; g.fillRect(0, 0, 212, H)
  box(28, 30, 22, 22, 6, '#17171a'); text('Harbor', 62, 42, 19, '#17171a', 600)
  for (const [i, name] of ['Home', 'Customers', 'Invoices', 'Exports', 'Settings'].entries()) {
    if (i === 1) box(16, 90 + i * 44, 180, 36, 8, '#fbfbfa')
    text(name, 32, 109 + i * 44, 16, i === 1 ? '#17171a' : '#66666b', i === 1 ? 600 : 500)
  }
  text('Customers', 252, 62, 32, '#17171a', 600)
  text('38 people', 252, 100, 16, '#66666b')
  text('API key', 716, 116, 15, '#66666b')
  text('hb_test_7f3a9c21e0', 806, 116, 16, '#17171a', 500, mono)

  const click = 11.2, waiting = t > click && t < 13.6, done = t >= 13.6
  const press = Math.abs(t - click) < .14 ? .96 : 1
  g.save(); g.translate(1158, 116); g.scale(press, press)
  box(-82, -23, 164, 46, 10, waiting ? '#55555a' : '#17171a')
  g.textAlign = 'center'; text(waiting ? 'Exporting…' : 'Export all', 0, 1, 17, '#fff', 600); g.restore()

  box(252, 170, 988, 504, 12, '#fff', '#dededa')
  for (const [s, x] of [['Name', 280], ['Email', 608], ['Plan', 920], ['Paid', 1120]]) text(s, x, 204, 15, '#77777c', 600)
  // Halfway through, the pointer travels down the list to show there are people in it.
  const over = t > 3 && t < 8 ? Math.min(5, Math.floor((t - 3) / 5 * 6)) : -1
  PEOPLE.forEach(([name, email, plan, paid], i) => {
    const y = 268 + i * 72
    g.fillStyle = '#ecece8'; g.fillRect(253, y - 36, 986, 1.5)
    if (over === i) { g.fillStyle = '#f5f5f2'; g.fillRect(254, y - 34, 984, 70) }
    text(name, 280, y, 18, '#17171a', 600); text(email, 608, y, 17, '#3a3a3f'); text(plan, 920, y, 17, '#3a3a3f'); text(paid, 1120, y, 17, '#17171a', 500, mono)
  })
  if (done) {
    const k = ease((t - 13.6) / .4)
    g.globalAlpha = k; g.translate(0, (1 - k) * 18)
    g.shadowColor = 'rgb(0 0 0 / .22)'; g.shadowBlur = 40; g.shadowOffsetY = 14
    box(886, 520, 330, 92, 14, '#fff'); g.shadowColor = 'transparent'
    box(886, 520, 330, 92, 14, null, '#d23a32')
    g.beginPath(); g.arc(912, 554, 6, 0, 7); g.fillStyle = '#d23a32'; g.fill()
    text('Exported 0 of 38 customers', 928, 555, 18, '#17171a', 600); text('customers.csv is empty', 928, 584, 15, '#66666b')
    g.globalAlpha = 1; g.translate(0, -(1 - k) * 18)
  }
  // Pointer: waits, reads down the list, goes to Export, then points at the result.
  const path = [[0, 700, 460], [2.4, 700, 460], [3.2, 470, 268], [7.8, 500, 628], [9.2, 540, 600], [10.8, 1172, 122], [13.9, 1172, 122], [15.2, 1090, 590], [20, 1090, 590]]
  let i = path.findIndex(p => p[0] > t); if (i < 1) i = path.length - 1
  const a = path[i - 1], b = path[i], e = ease((t - a[0]) / (b[0] - a[0])), x = a[1] + (b[1] - a[1]) * e, y = a[2] + (b[2] - a[2]) * e
  const ring = (t - click) / .5
  if (ring > 0 && ring < 1) { g.beginPath(); g.arc(x, y, 10 + ring * 30, 0, 7); g.strokeStyle = `rgb(23 23 26 / ${1 - ring})`; g.lineWidth = 3; g.stroke() }
  g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 27); g.lineTo(x + 7, y + 21); g.lineTo(x + 12, y + 32); g.lineTo(x + 17, y + 30); g.lineTo(x + 12, y + 19); g.lineTo(x + 21, y + 19); g.closePath()
  g.fillStyle = '#17171a'; g.strokeStyle = '#fff'; g.lineWidth = 3; g.lineJoin = 'round'; g.stroke(); g.fill()
  g.restore()
}
/** Replaces covered parts with solid black. After this the pixels are gone. */
function paintCovers(g, covers) {
  const { width: W, height: H } = g.canvas
  g.fillStyle = '#0b0b0c'
  for (const c of covers) { // round outwards, so no edge of what's covered is left
    const x = Math.floor(c.x * W) - 1, y = Math.floor(c.y * H) - 1
    g.fillRect(x, y, Math.ceil((c.x + c.w) * W) + 1 - x, Math.ceil((c.y + c.h) * H) + 1 - y)
  }
}
