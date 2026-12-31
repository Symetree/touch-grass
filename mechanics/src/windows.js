// The three windows over the field, which are always up: what is on one planet at a time (Utilities), your ship, and what is on its way (Navigation).
// planet.js, ship.js and map.js have the drawings and the words; this puts them on the page, keeps them up to date, and has the parts
// pointed at and clicked. Each window can be dragged to the spot of another, which then takes its own (spots.js).
import { PLANETS, KEYS, SPECIES, ELEMENTS, DROPS, RESEARCH } from './data.js'
import { globe } from './draw.js'
import { num, small, clock, total } from './format.js'
import { keeps } from './routes.js'
import { line } from './icons.js'
import { VIEW, drawing, there, glow, about as aboutShip } from './ship.js'
import { PLAN, plan, things, about as aboutPlanet } from './planet.js'
import { route, fleet, voyage, nameRoom, about as aboutMap } from './map.js'
import { arranged, swap, heights, width, under } from './spots.js'
import { game, S, shown, show, base, onIt, page, refresh, h, watch, button, choice } from './page.js'

const NS = 'http://www.w3.org/2000/svg'
export const groups = (...names) => names.map((n) => `<g data-group="${n}"></g>`).join('')
// a part that can be pointed at: hit is where, as [x, y, width, height], for what is not solid
const part = (id, inside, ...hit) => `<g class="part" role="button" tabindex="0" data-part="${id}">${hit.map(([x, y, w, h]) => `<rect class="hit" x="${x}" y="${y}" width="${w}" height="${h}"/>`).join('')}${inside}</g>`
export function picture(name, inside, size) {
  const t = document.createElement('template')
  t.innerHTML = `<svg role="group" aria-label="${name}" ${size ? `viewBox="0 0 ${size.join(' ')}"` : ''}>${inside}</svg>`
  return t.content.firstChild
}
const y = VIEW[1] / 2
const SHIP = picture('The ship from above', [
  part('dock', groups('dock'), [508, y - 102, 120, 60], [508, y + 42, 120, 60]), part('panels', groups('wings', 'rails', 'tiles')), groups('hull', 'flame'), part('crew', groups('crew'), [354, y - 38, 84, 14], [354, y + 24, 84, 14]),
  part('furnace', groups('engine'), [92, y - 30, 148, 60]), part('composter', groups('drum'), [260, y - 28, 82, 56]),
  part('control', groups('control'), [350, y - 28, 112, 56]), part('extractor', groups('funnel'), [480, y - 28, 60, 56]), part('cockpit', groups('cockpit'), [566, y - 24, 62, 48]), groups('moored'),
].join(''), VIEW)
const lots = (id, ...hit) => part(id, groups(id), hit)
const BASE = picture('The planet\'s base from above', [
  part('field', groups('field'), [6, 1, 90, 17]), part('store', groups('store'), [6, 20, 90, 138]), part('pad', groups('pad'), [6, 202, 92, 136]),
  lots('silo', 102, 4, 244, 62), lots('array', 354, 4, 280, 62), lots('furnace', 102, 67, 170, 91), lots('extractor', 278, 67, 170, 91), lots('composter', 454, 67, 114, 91), lots('seedbank', 574, 67, 62, 91),
  lots('port', 102, 186, 532, 152), groups('road'), part('pods', groups('pods', 'tugs')), part('utility', groups('utility', 'bots'), [6, 160, 88, 54]), groups('ships'),
].join(''), PLAN)
const MAP = picture('The planets, and the ships on their way', groups('route', 'crafts', 'planets', 'own'))

// draws pieces into their groups: touches only what has changed. What is new since the last time pops in, unless all of it is (of: what is shown)
export function drawn(svg) {
  const had = new Map()
  let was
  return (pieces, of) => {
    const now = new Set(), fresh = [], turned = of !== was
    was = of
    if (turned) { for (const g of had.values()) g.remove(); had.clear() }
    for (const { group, key, svg: look, at, big = 1, turn, full, part } of pieces) {
      const name = `${group}/${key}`
      now.add(name)
      let g = had.get(name)
      if (!g) {
        g = svg.querySelector(`[data-group="${group}"]`).appendChild(document.createElementNS(NS, 'g'))
        had.set(name, g)
        if (at) g.classList.add('moves')
        else if (!turned) fresh.push(g)
        if (part) { g.classList.add('part'); for (const [k, v] of [['role', 'button'], ['tabindex', 0], ['data-part', part]]) g.setAttribute(k, v) }
      }
      if (g.look !== look) g.innerHTML = g.look = look
      if (at) g.style.transform = `translate(${at[0].toFixed(1)}px, ${at[1].toFixed(1)}px) scale(${big.toFixed(3)})${turn === undefined ? '' : ` rotate(${turn.toFixed(1)}deg)`}`
      if (full !== undefined) g.style.setProperty('--full', `${(100 * full).toFixed(1)}%`)
    }
    for (const [name, g] of had) if (!now.has(name)) { g.remove(); had.delete(name) }
    for (const g of fresh) { g.classList.add('new'); setTimeout(() => g.classList.remove('new'), 400) }
  }
}

// ---- what is in the store of the planet shown, with the buttons that load it onto your ship or leave some of yours there ---------
export const STEPS = [['100', 100, '100 at a time'], ['1k', 1000, '1,000 at a time'], ['All', Infinity, 'All of it at a time']]
const much = () => (game.step === Infinity ? 'all' : `up to ${num(game.step)}`)
const crop = () => base()?.crop ?? 'wild'
// [kind, name, how much of it a stock has, what Load takes, what Leave leaves, and the one thing of that kind that it leaves, if not all]
const STOCK = [
  ['energy', 'Energy', (o) => o.energy, () => `Load ${much()} energy`, () => `Leave ${much()} energy here, as far as there is room`],
  ['grass', 'Grass', (o) => total(o.grass), () => `Load ${much()} of each grass`, () => `Leave ${much()} of each grass here`],
  ['el', 'Elements', (o) => total(o.el), () => `Load ${much()} of each element`, () => `Leave ${much()} carbon here, for biofuel`, () => 'C'],
  ['seeds', 'Seed', (o) => total(o.seeds), () => `Load ${much()} of each seed${base()?.bots.sower.length ? ', but what the sowing bots here need' : ''}`, () => `Leave ${much()} seed of ${SPECIES[crop()].name} here, for sowing bots`, crop],
  ['fertilizer', 'Fertilizer', (o) => o.fertilizer, () => `Load ${much()} fertilizer`, () => `Leave ${much()} fertilizer here, for sowing bots`],
  ['drops', 'Finds', (o) => total(o.drops), () => 'Load all rare finds'],
]
const full = () => base().energy >= game.sim.capacity(shown()) - 0.5
const most = (kind) => game.sim.limit(shown(), kind)
const inside = { grass: (P) => things(P.grass, SPECIES, most('grass')), el: (P) => things(P.el, ELEMENTS, most('el')), seeds: (P) => things(P.seeds, SPECIES, most('seeds')), drops: (P) => things(P.drops, DROPS) } // (what there is most of)
const room = () => { const [each, seed] = ['grass', 'seeds'].map((kind) => (most(kind) === Infinity ? 'any amount' : num(most(kind)))); return [`Room for ${each} each, ${seed} of seed`, `Room for ${each} of each grass and element, and ${seed} of each seed`] }
const stock = h('div', { class: 'store', hidden: () => !base() || game.view !== 'store' },
  h('div', { class: 'steps' }, h('span', { title: () => (base() ? room()[1] : null) }, () => (base() ? `${room()[0]}${onIt() ? '' : '. With what it gains a second. Fly here to load and leave things'}` : '')),
    h('div', { hidden: () => !onIt() }, 'Move', choice('How much to move at a time', STEPS, () => game.step, (v) => { game.step = v })), button('One by one', () => game.go('Utilities', 'store'), { title: 'Every grass, element and find by itself, in the Utilities tab' })),
  h('ul', {}, STOCK.map(([kind, name, amount, load, leave, one]) => {
    const has = () => (base() ? amount(base()) : 0), mine = () => (one ? S()[kind][one()] : amount(S())), gains = () => (base() ? amount(base().made) : 0)
    const loose = () => (kind === 'seeds' && base() ? KEYS.reduce((n, k) => n + Math.max(0, base().seeds[k] - keeps(S(), shown(), kind, k)), 0) : has()) // (what Load would take)
    return h('li', { class: kind === 'energy' ? 'fuel' : '', style: () => (kind === 'energy' && base() ? `--full: ${((100 * has()) / game.sim.capacity(shown())).toFixed(1)}%` : null) },
      h('div', {}, h('span', {}, name), h('b', {}, () => num(has())), kind === 'energy' ? h('small', {}, () => (base() ? `of ${num(game.sim.capacity(shown()))}` : '')) : null,
        h('p', { class: 'mine', hidden: () => !onIt() }, () => `${num(mine())}${one ? ` ${one() === 'C' ? 'carbon' : SPECIES[one()].name}` : ''} on ship`),
        inside[kind] ? h('p', { class: 'inside' }, () => (base() ? inside[kind](base()).join(', ') : '')) : null),
      h('span', { class: 'gains', hidden: () => onIt() || Math.abs(gains()) < 0.005 }, () => `${gains() < 0 ? '−' : '+'}${small(Math.abs(gains()))}`),
      h('div', { class: 'group', hidden: () => !onIt() },
        button('Load', () => game.sim.move(true, kind, undefined, kind === 'drops' ? Infinity : game.step), { title: load, 'aria-label': load, disabled: () => loose() < 1 }),
        leave ? button('Leave', () => game.sim.move(false, kind, one?.(), game.step), { title: leave, 'aria-label': leave, disabled: () => mine() < 1 || (kind === 'energy' && (!base() || full())) }) : null))
  })))

// ---- the windows ---------------------------------------------------------------------------------------------------------------
const SAVE = 'touch-grass-mechanics-windows' // (where they stand is kept in this browser, apart from the run)
let spots = arranged(localStorage.getItem(SAVE)) // the window in the large spot, and the two beside it
// the line on top of a window, by which it is dragged too
const bar = (what, ...more) => h('div', { class: 'bar' }, h('p', { class: 'about', title: 'Drag it to the spot of another window' }, h('b', {}, () => what().name), ' ', h('span', {}, () => what().more)), more)
const state = () => {
  const p = shown()
  if (S().at === p) return S().travel ? `You land in ${clock(S().travel.left)}` : `You are here. ${game.sim.clock(p).phase}, ${game.sim.weather(p).name.toLowerCase()}`
  return base() ? `${game.sim.clock(p).phase}, ${game.sim.weather(p).name.toLowerCase()}` : 'Not reached yet'
}
const fuel = () => (base() ? `${num(base().energy)} of ${num(game.sim.capacity(shown()))} energy` : '')
const ball = (p) => { const svg = picture('', '', [32, 32]); svg.setAttribute('viewBox', '-16 -16 32 32'); svg.setAttribute('aria-hidden', 'true'); watch(() => globe(game.sim, p), (x) => (svg.innerHTML = x)); return svg }
const none = () => !Object.keys(RESEARCH).some((id) => RESEARCH[id].group === 'Planet buildings' && S().research[id]) // (nothing can be built yet)
const utilities = h('section', { class: 'pane utilities', 'data-window': 'planet', 'aria-label': 'Utilities' },
  bar(() => ({ name: `Utilities on ${PLANETS[shown()].name}`, more: [state(), fuel()].filter(Boolean).join('. ') }),
    h('div', { class: 'view', hidden: () => !base() }, choice('What to see of it', [['Base', 'base', 'Its field and buildings, from above'], ['Store', 'store', 'What is in its store, to load and to leave']], () => game.view, (v) => { game.view = v }))),
  h('div', { class: 'plan', hidden: () => !base() || game.view === 'store' }, BASE, h('p', { class: 'hint', hidden: () => !none() }, 'Room for furnaces, fuel silos, extractors, docking ports and more, once you have researched them.')),
  h('p', { class: 'unseen', hidden: () => !!base() }, () => (S().travel && S().at === shown() ? `You land here in ${clock(S().travel.left)}` : S().dev || S().planets[shown() - 1] ? 'Land here, from the Planets tab, to start a base' : `Reached from ${PLANETS[shown() - 1]?.name}`)),
  h('nav', { class: 'globes', 'aria-label': 'Planets' },
    button(line('left', 20), () => page(-1), { class: 'arrow', title: 'The planet before (←)', 'aria-label': 'The planet before' }),
    PLANETS.map((pl, p) => button(ball(p), () => show(p), { class: 'globe', 'aria-label': pl.name, title: () => { const { name, more } = aboutMap(game.sim, `planet-${p}`); return `${name}. ${more}` }, 'aria-current': () => String(shown() === p) })),
    button(line('right', 20), () => page(1), { class: 'arrow', title: 'The next planet (→)', 'aria-label': 'The next planet' })))
utilities.insertBefore(stock, utilities.lastChild)
const ship = h('section', { class: 'pane ship', 'data-window': 'ship', 'aria-label': 'Your ship' }, bar(() => aboutShip(game.sim, 'ship')), SHIP)
const navigation = h('section', { class: 'pane map', 'data-window': 'map', 'aria-label': 'Navigation' }, bar(() => aboutMap(game.sim, 'flights')), MAP)
const tip = h('p', { class: 'tip', 'aria-hidden': 'true', hidden: true }, h('b'), h('span'))
const hole = h('div', { class: 'hole', hidden: true }) // (the spot that a window is being dragged from)
export const windows = h('div', { class: 'windows' }, utilities, ship, navigation, hole, tip)

// ---- where they stand, and dragging them ------------------------------------------------------------------------------------------
const panes = { planet: utilities, ship, map: navigation }
function place() {
  spots.forEach((id, i) => { panes[id].dataset.spot = i })
  heights(spots).forEach((row, i) => windows.style.setProperty(i ? '--low' : '--top', row))
  fitted()
}
function fitted() {
  const wide = `${width(spots, [windows.clientWidth - 12, windows.clientHeight - 8], PLAN)}px`
  if (windows.style.getPropertyValue('--large') !== wide) windows.style.setProperty('--large', wide)
}
place()
const rects = () => Object.fromEntries(Object.entries(panes).map(([id, el]) => [id, el.getBoundingClientRect()]))
// each goes to its spot, from wherever it is now
function settle(next) {
  const from = rects()
  if (next.join() !== spots.join()) {
    spots = next
    try { localStorage.setItem(SAVE, JSON.stringify(spots)) } catch (e) { console.warn('Where the windows stand could not be saved.', e) }
  }
  for (const el of Object.values(panes)) { el.classList.remove('dragged', 'target'); el.style.translate = el.style.scale = el.style.transformOrigin = '' }
  hole.hidden = true
  place()
  refresh()
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const to = rects()
  for (const id in panes) {
    const a = from[id], b = to[id]
    if (Math.abs(a.x - b.x) + Math.abs(a.y - b.y) + Math.abs(a.width - b.width) + Math.abs(a.height - b.height) < 1) continue
    panes[id].animate([{ transformOrigin: '0 0', transform: `translate(${a.x - b.x}px, ${a.y - b.y}px) scale(${a.width / b.width}, ${a.height / b.height})` }, { transformOrigin: '0 0', transform: 'none' }], { duration: 220, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1)' })
  }
}
// a mouse can take hold of a window anywhere but on its buttons, a finger only by the line on top, as it scrolls the page elsewhere. It only
// counts as dragging after a few pixels, so that parts can still be clicked. The window then gets small, not to hide where it can go
let drag = null, dragged = false
windows.addEventListener('pointerdown', (e) => {
  dragged = false
  const pane = e.target.closest('.pane')
  if (drag || !pane || !e.isPrimary || e.button || e.target.closest('button, select, input') || (e.pointerType !== 'mouse' && !e.target.closest('.bar'))) return
  drag = { id: pane.dataset.window, pointer: e.pointerId, x: e.clientX, y: e.clientY, rects: null, over: null }
})
windows.addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.pointer) return
  if (!e.buttons) return drop(false) // (let go where the page could not see it)
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y, el = panes[drag.id]
  if (!drag.rects) {
    if (Math.hypot(dx, dy) < 6) return
    dragged = true
    drag.rects = rects()
    const r = drag.rects[drag.id]
    windows.setPointerCapture(drag.pointer)
    hole.dataset.spot = el.dataset.spot
    hole.hidden = false
    el.classList.add('dragged')
    el.style.transformOrigin = `${drag.x - r.x}px ${drag.y - r.y}px`
    el.style.scale = Math.min(1, 340 / r.width)
  }
  el.style.translate = `${dx}px ${dy}px`
  drag.over = under(drag.rects, [e.clientX, e.clientY], drag.id)
  for (const id in panes) panes[id].classList.toggle('target', id === drag.over)
})
function drop(done) {
  if (!drag) return
  const { id, over, rects } = drag
  drag = null
  if (rects) settle(done && over ? swap(spots, id, over) : spots)
}
windows.addEventListener('pointerup', (e) => { if (e.pointerId === drag?.pointer) drop(true) })
windows.addEventListener('pointercancel', () => drop(false))
addEventListener('keydown', (e) => { if (e.key === 'Escape') drop(false) })

const about = (el) => {
  const id = el.dataset.part, window = el.closest('.pane').dataset.window
  return id.startsWith('flight-') ? aboutMap(game.sim, id) : window === 'planet' ? aboutPlanet(game.sim, shown(), id) : (window === 'map' ? aboutMap : aboutShip)(game.sim, id)
}
// the label over what is pointed at, or over the part that the keyboard is on. Where there is no room above, it goes below
let pointer = [0, 0]
function tell() {
  const hover = windows.querySelector('.part:hover'), over = hover ?? windows.querySelector('.part:focus-visible')
  tip.hidden = !over || !!drag?.rects
  if (tip.hidden) return
  const { name, more } = about(over)
  ;[name, more].forEach((text, i) => { if (tip.children[i].textContent !== text) tip.children[i].textContent = text })
  const all = windows.getBoundingClientRect(), r = over.getBoundingClientRect(), [px, py] = pointer
  const [x, y, under] = hover && px >= r.x && px <= r.right && py >= r.y && py <= r.bottom ? [px, py, py + 20] : [r.x + r.width / 2, r.y, r.bottom]
  const left = Math.max(4, Math.min(x - all.x - tip.offsetWidth / 2, all.width - tip.offsetWidth - 4)), top = y - all.y - tip.offsetHeight - 14
  tip.style.transform = `translate(${Math.round(left)}px, ${Math.round(top < 4 ? under - all.y + 8 : top)}px)`
}
const partOf = (e) => e.target.closest?.('.part') ?? null
function follow(p) {
  if (!p) return
  if (p.dataset.part === 'store' && about(p).to[0] === 'Utilities') { game.view = 'store'; return refresh() } // (until it is built it leads to where that is done)
  const { to, planet } = about(p)
  if (planet === undefined) game.go(...to)
  else { show(planet); game.go('Utilities') }
}
windows.addEventListener('pointermove', (e) => { pointer = [e.clientX, e.clientY]; tell() })
for (const e of ['pointerleave', 'focusin', 'focusout']) windows.addEventListener(e, tell)
windows.addEventListener('click', (e) => { if (!dragged) follow(partOf(e)); dragged = false })
windows.addEventListener('keydown', (e) => {
  if ((e.key !== 'Enter' && e.key !== ' ') || !partOf(e)) return
  e.preventDefault()
  e.stopPropagation() // (space is pause everywhere else)
  follow(partOf(e))
})

const draw = { ship: drawn(SHIP), base: drawn(BASE), map: drawn(MAP) }, lanes = [], kept = new Map()
let run = null, runs = 0
export function drawWindows() {
  fitted()
  const { sim } = game, p = shown(), room = [MAP.clientWidth, MAP.clientHeight]
  // in a large window all of the map is larger, not only longer. In a very low one it is smaller, for the ships to stay inside
  const least = 113 + nameRoom(room[0]), zoom = room[1] < least ? Math.max(0.5, room[1] / least) : Math.max(1, Math.min(room[0] / (62 * PLANETS.length), room[1] / (least + 21), 2.2)), size = room.map((v) => v / zoom), box = `0 0 ${size.map((v) => v.toFixed(1)).join(' ')}`
  if (size[0] && size[1] && MAP.getAttribute('viewBox') !== box) MAP.setAttribute('viewBox', box)
  if (run !== sim) { run = sim; runs++; lanes.length = 0; kept.clear() } // (started over)
  draw.ship(drawing(sim, kept), runs)
  if (size[0]) draw.map([...route(sim, size), ...fleet(sim, size, lanes), ...voyage(sim, size)], runs)
  if (base()) draw.base(plan(sim, p, kept), `${runs} ${p}`)
  windows.style.setProperty('--glow', glow(sim).toFixed(2))
  windows.classList.toggle('paused', game.paused)
  // the names on the plan stay readable where it is small, for as long as there is room for them
  const scale = Math.min(BASE.clientWidth / PLAN[0], BASE.clientHeight / PLAN[1])
  BASE.classList.toggle('tiny', scale < 0.6)
  BASE.style.setProperty('--label', `${Math.max(12.5, Math.min(9.5 / scale, 15)).toFixed(1)}px`)
  // parts that are not there yet, and what the others are called
  const onShip = there(sim)
  for (const el of windows.querySelectorAll('.part')) {
    const id = el.dataset.part, own = el.closest('svg'), off = id.startsWith('flight-') ? false : own === SHIP ? !onShip.includes(id) : own === BASE && !!base() && !['field', 'store', 'pad'].includes(id) && !el.querySelector('[data-group] > *')
    el.toggleAttribute('hidden', off)
    if (off || (own === BASE && !base())) continue
    const { name, more } = about(el), label = more ? `${name}. ${more}` : name
    if (el.getAttribute('aria-label') !== label) el.setAttribute('aria-label', label)
  }
  tell()
}
