// The game as the field of the mechanics tool (mechanics/src/field.js), which shows this page in a frame, with ?hosted.
//
// The tool keeps the run: what grows in each cell and how far, the seed, the hour, the weather, the bots. Here it is only
// drawn, and the hand's strokes are told to it. Its plot is a square of cells round the middle of the map, which a string
// on stakes marks; past that nothing can be mown or sown. Nothing of the tool's is known here but what it passes in:
//
//   open(map, weather, grow)   go to a map; grow: { species: seconds from cut or seed to full-grown }
//   lay(sp, g)                 every cell as it stands: its species (by `kinds`), how far it has grown (0 .. 1)
//   change(list)               what has become of some of them: { i, k, how: 'sow' | 'stray' | 'cut', hand }
//   run({ grown, hour, pace, weather, held, speed, paused, sowing, armed, bots })   once a frame (pace: hours a minute)
//   ground()                   what each cell can hold: 0 nothing, 1 only what is sown there, 2 grass
//   over()                     the cell under the cursor, or -1
//   onmow, onsow               (x, y, r) in cells: the hand has been there, r to either side
//   show(on)                   the game's own HUD and panel over the field, or not; shown: whether they are
//   ask(what, value)           what is asked for with them that is the tool's to do: map, weather ('' lets it change), hour,
//                              pace, speed, sow, seed, clear
//
// The grass's clock (state.now) runs in the tool's time, as fast as grass grows there now: so what is seen grows just as
// the tool counts it. The wind, the clippings and the weather keep to a pace that can be watched.
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { regrowS } from './species.js'

const CELL = 0.375 // m: a cell of the tool's
const FASTEST = 8 // x: how fast the wind and the weather run at most, however fast the run goes
const LOUD = 24 // of the cells changed in one frame, so many throw up clippings
const HOVER = 0.72 // m over the ground: the bots, clear of most of the grass
const INK = [1, 0.447, 0.212], DARK = [0.16, 0.15, 0.15], PALE = [1, 0.945, 0.91]
const STORE = { meadow: 'meadow', snow: 'snow', desert: 'sand', marsh: 'marsh', stream: 'marsh', volcano: 'volcano', exotic: 'exotic', pink: 'pink', beach: 'beach', basalt: 'basalt' } // where each map keeps its weather

// the settings the tool decides, set before the game is: as they are here they count as unchanged
const ASKED = new URLSearchParams(globalThis.location?.search ?? '')
export function forTool(D) {
  D.species.field = 'wild'
  D.mow.radius = D.species.radius = CELL * (+ASKED.get('brush') || 1.7)
  D.tod.speed = +ASKED.get('pace') || 6
  D.volcano.fires = 0 // (they would burn grass that the tool counts as standing)
}

export function createHosted(o) {
  const { THREE, P, U, SPECIES, SP, state, pointer, keys, fields, hud, panel } = o
  const plot = { n: 48, cell: CELL, sub: 3, half: 9 } // (sub: the game's own cells to one of these)
  const WILD = SP.wild
  let ids = [], ground = null, shown = null, tex = null, data = null, map = null, fresh = false
  const host = { onmow: null, onsow: null, ask() {}, plot, shown: false, held: false, speed: 1 }

  document.body.classList.add('clean', 'hosted')
  // what the tool decides stays as it is when a whole look is taken up in the panel
  const brushR = P.mow.radius
  let pace = P.tod.speed
  host.hold = () => {
    P.tod.speed = pace
    P.volcano.fires = 0
    P.mow.radius = P.species.radius = brushR
    P.species.field = 'wild'
    P.species.speed = 1
  }
  // the HUD and the panel, as the game has them by itself: there all at once, or not at all
  let notes = true // (whether the panel was open when they were last there)
  host.show = (on = !host.shown) => {
    if (on === host.shown) return
    if (!on) {
      notes = panel.el.classList.contains('open')
      document.activeElement?.blur() // (a list that is open shuts, a number being typed is taken)
      P.interact.drag = 'mow'
    }
    host.shown = on
    document.body.classList.toggle('clean', !on)
    panel.toggle(on && notes)
    hud.stats()
  }
  host.press = (key) => { if (host.shown && o.shortcuts[key]) { o.shortcuts[key](); o.keySounds[key]?.() } }

  host.setup = ({ n, kinds, speeds }) => {
    plot.n = n
    plot.half = (n * plot.cell) / 2
    for (const b of document.querySelectorAll('#hud [data-sp]')) if (kinds.includes(b.dataset.sp)) b.title += ': unlocks it, with 100 seeds'; else b.remove()
    for (const [act, from, to] of [['map', 'M: the map', 'the map'], ['speed', '1× / 2× / 4× / 8×', speeds.map((x) => `${x}×`).join(' / ')]]) {
      const el = document.querySelector(`#hud [data-act=${act}]`).closest('[title]')
      el.title = el.title.replace(from, to)
    }
    ids = kinds.map((k) => SP[k])
    data = new Float32Array(n * n * 4)
    tex = new THREE.DataTexture(data, n, n, THREE.RGBAFormat, THREE.FloatType)
    shown = new Uint8Array(n * n)
  }
  const corner = (i) => [(i % plot.n) * plot.cell - plot.half, Math.floor(i / plot.n) * plot.cell - plot.half]
  const cellAt = (x, z) => [(x + plot.half) / plot.cell, (z + plot.half) / plot.cell]
  const inside = (x, z) => Math.max(Math.abs(x), Math.abs(z)) < plot.half
  const put = (i, how, id, end) => { data[i * 4] = how; data[i * 4 + 1] = id; data[i * 4 + 2] = end }
  const send = () => { tex.needsUpdate = true; fields.setCells(tex, plot, state.now, WILD) }

  host.open = (name, weather, grow) => {
    P[STORE[name]].weather = weather
    for (const k in grow) Object.assign(SPECIES[SP[k]], { growT: grow[k], regrow: 0 })
    state.now = 10
    o.setMap(name)
    map = name
    fresh = true
    edge()
  }
  host.lay = (sp, g) => {
    if (!fresh) o.clear()
    fresh = false
    let last = state.now
    for (let i = 0; i < sp.length; i++) {
      const id = ids[sp[i]], end = state.now + (1 - g[i]) * regrowS(P, id), [x, z] = corner(i)
      o.setCell(x, z, plot.sub, id, null, end)
      put(i, 2, id === WILD ? 0 : id + 1, end)
      last = Math.max(last, end)
    }
    shown.set(sp)
    o.grown(last)
    send()
  }
  host.change = (list) => {
    if (!list.length) return
    data.fill(0)
    let loud = 0
    for (const { i, k, how, hand } of list) {
      const id = ids[k], [x, z] = corner(i), mx = x + plot.cell / 2, mz = z + plot.cell / 2
      if (how === 'cut') {
        const end = state.now + regrowS(P, id)
        if (loud++ < LOUD) o.aside((still) => { still(mx, mz); o.mowStamp(mx, mz, plot.cell * 0.62, 0, 0, 1) })
        o.setCell(x, z, plot.sub, id, undefined, end)
        o.grown(end)
        put(i, 3, 0, end)
        continue
      }
      // (what stood there goes first; a stray comes up where the mower has just been)
      if (how === 'sow' && loud++ < LOUD) {
        if (hand) o.mowStamp(mx, mz, plot.cell * 0.7, 0, 0, 1, id)
        else o.aside((still) => { still(mx, mz); o.mowStamp(mx, mz, plot.cell * 0.7, 0, 0, 1, id) })
      }
      if (hand) o.handSound.sow(SPECIES[id].key, plot.cell * plot.cell)
      o.setCell(x, z, plot.sub, id, state.now, -Infinity)
      put(i, 1, id + 1, 0)
      shown[i] = k
    }
    send()
  }
  host.ground = () => {
    ground = new Uint8Array(plot.n * plot.n)
    for (let i = 0; i < ground.length; i++) { const [x, z] = corner(i); ground[i] = o.groundAt(x + plot.cell / 2, z + plot.cell / 2) }
    return ground
  }
  host.reach = (x, z) => (inside(x, z) ? 1 : 0)
  host.mow = (x, z) => host.onmow?.(...cellAt(x, z), P.mow.radius / plot.cell)
  host.sow = (x, z) => host.onsow?.(...cellAt(x, z), P.species.radius / plot.cell)
  host.over = () => {
    if (!pointer.over || pointer.rock || !inside(pointer.x, pointer.z)) return -1
    const [x, y] = cellAt(pointer.x, pointer.z), i = Math.floor(y) * plot.n + Math.floor(x)
    return ground && (ground[i] === 0 || (ground[i] === 1 && ids[shown[i]] === WILD)) ? -1 : i
  }
  host.key = (key, down) => { if (down) keys.add(key); else keys.delete(key) } // (a, d: they turn the view)
  host.letGo = () => keys.clear()

  let told = ''
  host.run = ({ grown, hour, pace: asked, weather, held, speed, paused, sowing, armed, bots }) => {
    if (P.tod.speed !== pace) host.ask('pace', (pace = P.tod.speed)) // (set in the panel)
    else P.tod.speed = pace = asked
    state.now += grown
    state.speed = Math.min(speed, FASTEST)
    state.paused = paused
    if (weather) P[STORE[map]].weather = weather
    P.tod.hour = hour
    if (Math.abs(hour - o.day.applied) > 0.004) { o.sync(); if (host.shown) hud.clock() }
    o.sow.on = sowing
    P.species.sow = armed
    host.held = held
    host.speed = speed
    const now = [weather, held, speed, pace, sowing, armed].join()
    if (now !== told) { told = now; hud.stats() }
    want = bots
  }

  // ---- the string round the plot, and the bots ---------------------------------------------------------------------
  // (in three flat tones by how they face the light, as the grass is; by night as dark as that is then)
  const uLit = { value: new THREE.Vector3(1, 1, 1) }
  const paint = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: { uLit, uSunDir: U.uSunDir },
    vertexShader: 'in vec3 color; out vec3 vC, vN; void main() { vC = color; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 uLit, uSunDir; in vec3 vC, vN; out vec4 o; void main() { float d = dot(normalize(vN), normalize(uSunDir)); o = vec4(vC * uLit * (0.62 + 0.2 * smoothstep(-0.05, 0.05, d) + 0.18 * smoothstep(0.5, 0.6, d)), 1.0); }',
  })
  const part = (g, c, x = 0, y = 0, z = 0) => {
    g.translate(x, y, z)
    const n = g.attributes.position.count
    g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => c[i % 3]), 3))
    g.deleteAttribute('uv')
    return g
  }
  const box = (w, h, d, ...rest) => part(new THREE.BoxGeometry(w, h, d), ...rest)
  const string = new THREE.Mesh(new THREE.BufferGeometry(), paint)
  string.frustumCulled = false
  o.scene.add(string)
  function edge() {
    const parts = [], H = plot.half, EVERY = 3, TALL = 0.66, round = []
    const sides = Math.round((2 * H) / EVERY), at = (k) => -H + (k * 2 * H) / sides
    for (let k = 0; k < sides; k++) round.push([at(k), -H])
    for (let k = 0; k < sides; k++) round.push([H, at(k)])
    for (let k = 0; k < sides; k++) round.push([-at(k), H])
    for (let k = 0; k < sides; k++) round.push([-H, -at(k)])
    const tops = round.map(([x, z]) => new THREE.Vector3(x, o.standsAt(x, z) + TALL, z))
    tops.forEach((a, k) => {
      parts.push(box(0.05, TALL + 0.3, 0.05, DARK, a.x, a.y - (TALL + 0.3) / 2, a.z), box(0.075, 0.09, 0.075, INK, a.x, a.y + 0.03, a.z))
      // (it hangs a little between them, and never into the ground)
      const b = tops[(k + 1) % tops.length], on = (u) => {
        const v = new THREE.Vector3().lerpVectors(a, b, u)
        v.y = Math.max(v.y - 0.09 * 4 * u * (1 - u), o.standsAt(v.x, v.z) + 0.3)
        return v
      }
      for (let s = 0; s < 6; s++) {
        const p = on(s / 6), q = on((s + 1) / 6), g = box(0.022, 0.022, p.distanceTo(q), INK), m = new THREE.Matrix4().lookAt(p, q, new THREE.Vector3(0, 1, 0))
        g.applyMatrix4(m).translate((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2)
        parts.push(g)
      }
    })
    string.geometry.dispose()
    string.geometry = mergeGeometries(parts)
  }
  // a bot is as broad as its lane. The mower: a deck over its blades, and a pod on it; the sower: a dark one, with a hopper
  const LANE = 3 * plot.cell
  const pod = (body, trim) => [
    box(0.26, 0.1, LANE * 0.96, body), box(0.3, 0.03, LANE * 0.98, trim, 0, -0.06, 0), box(0.4, 0.17, 0.36, body, 0, 0.1, 0),
    box(0.03, 0.08, 0.26, trim, 0.2, 0.12, 0), box(0.12, 0.13, 0.05, trim, 0, 0.02, LANE * 0.48), box(0.12, 0.13, 0.05, trim, 0, 0.02, -LANE * 0.48),
  ]
  const MODEL = {
    mower: mergeGeometries([...pod(INK, DARK), ...[-0.3, 0.3].map((z) => part(new THREE.CylinderGeometry(0.24, 0.24, 0.02, 14), PALE, 0, -0.1, z * LANE))].map((g) => g.toNonIndexed())),
    sower: mergeGeometries([...pod(DARK, INK), part(new THREE.CylinderGeometry(0.2, 0.09, 0.2, 12), PALE, 0, 0.28, 0), ...[-0.4, -0.2, 0, 0.2, 0.4].map((z) => box(0.04, 0.16, 0.04, PALE, 0, -0.12, z * LANE))].map((g) => g.toNonIndexed())),
  }
  let want = []
  const crew = []
  function drive(dt) {
    while (crew.length > want.length) o.scene.remove(crew.pop().mesh)
    want.forEach((b, k) => {
      const x = b.x * plot.cell - plot.half, z = b.y * plot.cell - plot.half
      let c = crew[k]
      if (!c) {
        c = crew[k] = { mesh: new THREE.Mesh(MODEL[b.kind], paint), x, z, y: o.standsAt(x, z), head: b.back ? Math.PI : 0 }
        o.scene.add(c.mesh)
      }
      c.mesh.geometry = MODEL[b.kind]
      const e = 1 - Math.exp(-dt * 9)
      c.x += (x - c.x) * e
      c.z += (z - c.z) * e
      c.y += (Math.max(o.standsAt(c.x, c.z), o.standsAt(c.x, c.z - LANE / 2), o.standsAt(c.x, c.z + LANE / 2)) - c.y) * (1 - Math.exp(-dt * 5))
      c.head += ((b.back ? Math.PI : 0) - c.head) * (1 - Math.exp(-dt * 4))
      c.mesh.position.set(c.x, c.y + HOVER + 0.025 * Math.sin(state.time * 2.1 + k * 1.7), c.z)
      c.mesh.rotation.set(0, c.head, 0.03 * Math.sin(state.time * 1.6 + k))
    })
  }

  let beyond = false
  host.frame = (dt) => {
    drive(dt)
    // how light it is: by the light end of the grass's own ramp, as the hour has it (0.9 or so at noon)
    const [r, g, b] = o.lut.at(0, 0.95).match(/\d+/g).map((v) => v / 255), l = Math.min(1, Math.max(0.22, (0.3 * r + 0.55 * g + 0.15 * b) / 0.88))
    uLit.value.set(l * (0.75 + 0.25 * l), l * (0.85 + 0.15 * l), Math.min(1, l * 1.08))
    const out = pointer.over && !inside(pointer.x, pointer.z)
    if (out !== beyond) { beyond = out; document.body.classList.toggle('beyond', out) }
  }
  return host
}
