// The main menu: the planet that you are on, blown up (orb.js), with your ship on its way over it and conveyor ships between two more behind, and in the middle a
// button to start. The picture follows from the time alone, and is drawn anew for each frame. Your ship in it is the one of the run, as far as it is built.
import { PLANETS, RESEARCH } from './data.js'
import { GROUND, PALE, WARM, FAINT, MUTED, craft, flames } from './draw.js'
import { INK } from './glyphs.js'
import { createOrb } from './orb.js'
import { VIEW, drawing } from './ship.js'
import { picture, groups, drawn } from './windows.js'
import { h } from './page.js'

const TAU = 2 * Math.PI, ENTER = 1.8, DIVE = 1.15 // s that it all takes to come in, and to go down to the planet once you start
const luck = (a, b = 0) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x) } // (a number from 0 to 1, the same one each time)
const clamp = (v) => Math.min(1, Math.max(0, v))

// what stands on a planet, all the way round: the same few things again and again, so many in all
const round = (n, ...kinds) => Array.from({ length: n }, (_, i) => [kinds[i % kinds.length], (TAU * i) / n])
// the two planets behind: where (shares of the screen), how large, and the rest as orb.js has it
const FAR = [
  { x: 0.13, y: 0.2, r: 155, wide: 0.5, fill: 0.52, turns: -0.035, tilt: 0.4, roll: 2, ring: 0.075, light: [0.3, -0.22], town: round(5, 'port', 'array', 'silos', 'dome', 'bot'), tall: 0.26 },
  { x: 0.9, y: 0.37, r: 115, wide: 0.5, fill: 0.52, turns: 0.05, tilt: 0.4, roll: -0.8, ring: 0.075, light: [-0.3, -0.22], town: round(5, 'silos', 'bot', 'port', 'dome', 'array'), tall: 0.3 },
]
// and the one below. The light is behind it
const NEAREST = { wide: 0.126, fill: 0.78, turns: 0.021, tilt: 0, ring: 0.02, light: [0, 0.1], behind: true, town: round(36, 'silos', 'port', 'bot', 'dome', 'array', 'bot'), tall: 0.06 }
// the ships that follow its edge, two behind what stands there and one before it: which kind (or any), how high over it, how large, s from one side to the other, s until the next one,
// and how far it is at first
const NEAR = [['blitz', 0.095, 1.35, 13, 40, 0.3], ['blitz', 0.07, 1.35, 13, 40, 0.29], [null, -0.07, 3.3, 36, 36, 0.1]]
const ANY = ['ship', 'tanker', 'ship', 'sailer', 'ship', 'tanker', 'sailer']
const LIGHTS = [INK, WARM, PALE] // what the stars shine in, the small ones first
const CALM = { kick: 0, snares: [0, 0, 0, 0], glow: 0 } // (and what they go by while nothing is heard)

// a conveyor ship with all its upgrades as a picture, facing right (BOX: around its middle, in the units of draw.js), without its flames
const ALL = Object.fromEntries(Object.entries(RESEARCH).map(([id, { max }]) => [id, max])), BOX = [-44, -24, 88, 48], FINE = 5
function model(kind) {
  const el = document.createElement('canvas'), img = new Image()
  el.width = BOX[2] * FINE
  el.height = BOX[3] * FINE
  img.onload = () => el.getContext('2d').drawImage(img, 0, 0, el.width, el.height)
  img.src = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${BOX.join(' ')}" width="${el.width}" height="${el.height}" style="color: ${INK}">${craft(kind, ALL)}</svg>`)}`
  return { el, fires: flames(kind, ALL) }
}

// start: what is done as the button is pressed. open: whether the menu is up, and seen: whether anything of it is still to be drawn
export function createMenu(sim, start) {
  const models = Object.fromEntries(['ship', 'blitz', 'tanker', 'sailer'].map((kind) => [kind, model(kind)]))
  const sky = h('canvas', { 'aria-hidden': 'true' }), q = sky.getContext('2d', { alpha: false })
  const ship = picture('', groups('dock', 'wings', 'rails', 'tiles', 'hull', 'flame', 'crew', 'engine', 'drum', 'control', 'funnel', 'cockpit'), VIEW), put = drawn(ship)
  ship.setAttribute('aria-hidden', 'true')
  const button = h('button', { type: 'button', class: 'start', onclick: () => it.leave() }, 'Start')
  const still = matchMedia('(prefers-reduced-motion: reduce)') // (then it is a picture that does not move)
  let since = 0, left = null, below, behind, last = 0
  let pointer = [0, 0], look = [0, 0] // where the pointer is from the middle, and the view, which follows it a little
  addEventListener('pointermove', (e) => { pointer = [e.clientX / innerWidth - 0.5, e.clientY / innerHeight - 0.5] }, { passive: true })

  // what an engine leaves behind: a streak to the left from (x, y), so long and half as wide
  function streak(x, y, long, half) {
    const fade = q.createLinearGradient(x, 0, x - long, 0)
    fade.addColorStop(0, 'rgb(255 114 54 / 0.5)')
    fade.addColorStop(1, 'rgb(255 114 54 / 0)')
    q.fillStyle = fade
    q.fillRect(x - long, y - half, long, 2 * half)
  }
  // a conveyor ship on its way: where its middle is, how large it is, and where it heads. i: so that not all flames flicker together
  function fly(kind, x, y, size, heads, t, i) {
    const { el, fires } = models[kind], cos = Math.cos(heads) * size, sin = Math.sin(heads) * size
    q.setTransform(cos, sin, -sin, cos, x, y)
    for (const [fx, fy, half, long] of fires) {
      const tip = long * (0.75 + 0.35 * luck(Math.floor(t * 14) + i * 7, fy))
      streak(fx, fy, 70, half * 0.45)
      for (const [ink, part] of [[WARM, 1], [PALE, 0.5]]) {
        q.fillStyle = ink
        q.beginPath()
        q.moveTo(fx, fy - half * part)
        q.lineTo(fx - tip * part, fy)
        q.lineTo(fx, fy + half * part)
        q.fill()
      }
    }
    q.drawImage(el, ...BOX)
    q.setTransform(1, 0, 0, 1, 0, 0)
  }

  // once a frame, for as long as it is seen. show: what the song is doing (beat.js), which the stars go by
  function draw(now, show) {
    const d = Math.min(2, devicePixelRatio || 1), W = Math.round(it.el.clientWidth * d), H = Math.round(it.el.clientHeight * d), U = Math.max(Math.min(W, H * 1.6), H * 0.62) / 1000 // (U: what sizes go by)
    if (sky.width !== W || sky.height !== H) { sky.width = W; sky.height = H }
    // coming in, 0 to 1, and going down to the planet: gone, and dive, which is that as a fall
    const t = still.matches ? 30 : now / 1000, come = still.matches ? 1 : 1 - (1 - clamp((now - since) / 1000 / ENTER)) ** 3
    const gone = left === null ? 0 : clamp((now - left) / 1000 / (still.matches ? 0.25 : DIVE)), dive = still.matches ? 0 : gone ** 2.2
    if (gone === 1) { it.el.hidden = true; it.seen = false; return }
    it.el.style.opacity = 1 - clamp((gone - 0.55) / 0.45)
    button.style.opacity = 1 - clamp(gone * 5)
    const ease = Math.min(1, (now - last) / 250)
    last = now
    look = look.map((v, i) => v + ((still.matches ? 0 : pointer[i]) - v) * ease)
    const shift = (near) => [-look[0] * near * 40 * U, -look[1] * near * 26 * U] // how far something is moved by that, the more the nearer it is

    q.fillStyle = GROUND
    q.fillRect(0, 0, W, H)
    // stars, near and far, which are the lights of a show: all of them swell with a kick, one bank after the other flares up with a snare, and else they only rise and fall a little with the song
    const { kick, snares, glow } = (!still.matches && show) || CALM
    for (let i = 0; i < 170; i++) {
      const near = i % 3, [sx, sy] = shift(0.12 * (near + 1)), room = 1.1 * W, snare = snares[i % 4], size = Math.max(1, [1.3, 1.9, 2.6][near] * U * (1 + 0.5 * glow + 1.5 * kick + 1.5 * snare))
      const x = ((((luck(i, 1) * room - t * (near + 1) * 2.4 * U) % room) + room) % room) + sx, y = (luck(i, 2) * 0.86 - dive * (near + 1) * 0.1) * H + sy
      const spot = (ink, light) => { q.globalAlpha = light; q.fillStyle = ink; q.fillRect(x - size / 2, y - size / 2, size, size) }
      spot(i % 11 ? (near ? MUTED : FAINT) : PALE, 1)
      spot(LIGHTS[near], Math.max(kick, 0.35 * glow))
      if (snare > 0.02) { // a star with four points
        const long = (near ? 3.2 : 1.6) * size * snare, thick = 0.42 * size
        q.fillStyle = PALE
        q.globalAlpha = Math.min(1, 1.5 * snare)
        q.beginPath()
        for (let j = 0; j < 8; j++) { const far = j % 2 ? thick : Math.max(thick, long), a = (j * TAU) / 8; q.lineTo(x + far * Math.cos(a), y + far * Math.sin(a)) }
        q.fill()
      }
      q.globalAlpha = 1
    }
    // two planets, and the conveyor ships that go from one to the other and back, each way in an arc of its own
    const ends = FAR.map((o, i) => { const [sx, sy] = shift(0.45 - 0.1 * i); return { x: o.x * W + sx, y: (o.y - dive * 0.6 + (1 - come) * (i ? 0.05 : -0.05)) * H + sy, r: o.r * U * (1 + 0.3 * dive) } })
    for (const back of [false, true]) {
      const off = back ? -0.3 : 0.4, [a, b] = ends.map(({ x, y, r }) => [x, y + off * r]), top = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - (back ? 0.36 : 0.48) * H]
      const at = (u) => [0, 1].map((k) => (1 - u) ** 2 * a[k] + 2 * u * (1 - u) * top[k] + u * u * b[k])
      for (let i = 0; i < 6; i++) {
        const go = t / 58 + i / 6 + 0.03 * luck(i, +back), turn = Math.floor(go), u = back ? 1 - (go - turn) : go - turn, [x, y] = at(u), [x2, y2] = at(u + (back ? -0.004 : 0.004))
        fly(ANY[Math.floor(luck(turn * 6 + i, 5 + back) * ANY.length)], x, y, (0.65 + 0.55 * Math.sin(Math.PI * u)) * U, Math.atan2(y2 - y, x2 - x), t, i + 9 * back)
      }
    }
    const docked = models.ship.el
    ends.forEach((o, i) => behind[i](q, o, t, docked))

    // the planet that you are on, and the ships along its edge
    const [px, py] = shift(1), size = Math.max(0.92 * W, 0.85 * H), R = size * (1 + 1.5 * dive), x = W / 2 + px, y = (0.68 + 0.2 * (1 - come) - 1.15 * dive) * H + py + R
    const along = (before) => NEAR.forEach(([kind, high, size, time, every, first], i) => {
      const go = t / every + first, turn = Math.floor(go), a = (((go - turn) * every) / time - 0.5) * 1.9, far = R + high * H
      if (high < 0 === before) fly(kind ?? ANY[(turn * 3 + i) % ANY.length], x + far * Math.sin(a), y - far * Math.cos(a), size * U, a, t, 20 + i)
    })
    along(false)
    below(q, { x, y, r: R, high: Math.min(NEAREST.tall, (0.08 * H) / size) }, t, docked) // (they stay clear of the button)
    along(true)

    // your ship, which comes in from the left and is off to the right. (It is not on the canvas, so in the page's pixels: k is how large it is there)
    const [sx, sy] = shift(1.7), k = (460 * U) / VIEW[0], cx = (0.5 - 0.75 * (1 - come) + 1.3 * dive) * W + sx, cy = 0.3 * H + sy + 5 * d * Math.sin(t * 0.7), lean = 1.2 * Math.sin(t * 0.43) - 2 * dive
    ship.style.width = `${(VIEW[0] * k) / d}px`
    ship.style.transform = `translate(${(cx - (VIEW[0] * k) / 2) / d}px, ${(cy - (VIEW[1] * k) / 2) / d}px) rotate(${lean}deg)`
    q.translate(cx, cy)
    q.rotate((lean * TAU) / 360)
    for (const y of [-19, 0, 19]) streak(-280 * k, y * k, (y ? 420 : 620) * k * (1 + dive), (y ? 3 : 7) * k)
    q.setTransform(1, 0, 0, 1, 0, 0)
  }

  const it = {
    el: h('div', { class: 'menu', hidden: true }, sky, ship, button), open: false, seen: false, draw,
    show() {
      const p = sim().S.at, n = PLANETS.length
      since = performance.now()
      left = null
      below = createOrb(p, NEAREST)
      behind = [1, 5].map((far, i) => createOrb((p + far) % n, FAR[i]))
      // (in flight, so with nothing docked)
      put(drawing({ ...sim(), S: { ...sim().S, travel: true } }).filter((o) => o.group !== 'moored' && !/^(free|tank|in|out|fuel)\d/.test(o.key)), since)
      it.open = it.seen = true
      it.el.hidden = false
      document.body.classList.add('in-menu')
      button.focus({ preventScroll: true })
    },
    leave() {
      if (!it.open) return
      it.open = false
      left = performance.now()
      document.body.classList.remove('in-menu')
      start()
    },
  }
  return it
}
