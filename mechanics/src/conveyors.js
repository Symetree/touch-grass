// The Conveyors tab: building conveyor ships of each kind, how they are steered, and what each of them is doing.
import { RULES, ELEMENTS, PLANETS, BUILD, SHIPS, RESEARCH } from './data.js'
import { craft } from './draw.js'
import { num } from './format.js'
import { SHIP, size, specs } from './routes.js'
import { task, figures } from './map.js'
import { game, S, h, always, watch, button, section, row, choice, menu, price, grasses } from './page.js'

const sim = () => game.sim
function look(kind, load = () => 0) {
  const t = document.createElement('template')
  t.innerHTML = '<svg class="kind" viewBox="-33 -13 66 26" aria-hidden="true"></svg>'
  const svg = t.content.firstChild
  watch(() => craft(kind(), S().research, { load: load() }), (x) => (svg.innerHTML = x))
  return svg
}
const elements = Object.entries(ELEMENTS).map(([k, e]) => [k, `${e.name}, ${k}`])

// ---- what there is to build, with what each kind can do by now ------------------------------------------------------------------
const kind = (id) => row([look(() => id), () => `${BUILD[id].name}${S().built[id] ? `, ${S().built[id]}` : ''}`], BUILD[id].desc,
  [h('dl', { class: 'figures' }, figures(S(), id).map(([name], i) => h('div', {}, h('dt', {}, name), h('dd', {}, () => figures(S(), id)[i][1])))), price(() => sim().buildCost(id))],
  button('Build', () => sim().build(id), { disabled: () => !!S().travel || !sim().has(sim().buildCost(id)) }), { hidden: () => !sim().open(BUILD[id].needs), 'data-row': id })
const missing = () => ['conveyor', 'blitzes', 'tankers', 'sailers'].filter((id) => !S().research[id])
const build = section('Build',
  h('p', { class: 'note', hidden: () => !missing().length }, () => (missing().length === 4 ? `Research ${S().research.ports ? '' : `${RESEARCH.ports.name.toLowerCase()} and then `}conveyor ships to have something to build here.` : `There is more to research: ${missing().map((id) => RESEARCH[id].name.toLowerCase()).join(', ')}.`)),
  Object.keys(SHIPS).map(kind))

// ---- all of them, and one by one ------------------------------------------------------------------------------------------------
const auto = () => S().ships.some((s) => s.auto) || S().auto
const steer = h('section', { hidden: () => !S().ships.length }, h('h2', {}, 'All ships'),
  h('div', { class: 'steer' },
    choice('Who finds their trips', [['Auto', true, 'All of them find their own trips'], ['Manual', false, 'All of them make the trip that you set for each']], () => (S().ships.every((s) => s.auto === S().auto) ? S().auto : null), (on) => sim().steer(on)),
    h('label', { hidden: () => !auto() }, 'Bring me first', menu('What they bring you first', [['any', 'what is worth most'], ['grass', 'any grass'], ['energy', 'the most energy'], ['el', 'any element'], ['fertilizer', 'fertilizer'], ['A grass', grasses()], ['An element', elements]], () => S().want, (v) => sim().want(v)))),
  h('p', { class: 'note' }, () => (auto() ? `On auto they first help planets that run low: on energy under ${100 * RULES.low}% of what is stored there, or on carbon, seed or fertilizer that bots and machines need. Then they bring you the rest. They never take the last ${num(RULES.keep.energy)} energy of your ship.` : 'Each makes the trip that you set below, over and over or just once.')))

const end = (p) => [String(p), () => `${PLANETS[p].name}${S().planets[p]?.built.port ? '' : ', no port'}`, () => !!S().planets[p]]
const ENDS = [[String(SHIP), 'your ship'], ...PLANETS.map((_, p) => end(p))]
const LOADS = [['any', 'whatever is worth most'], ['energy', 'energy'], ['grass', 'any grass'], ['el', 'any element'], ['fertilizer', 'fertilizer'], ['seeds', 'seed'], ['A grass', grasses()], ['An element', elements]]
const MODES = [['auto', 'Finds its own trips'], ['repeat', 'Repeats a trip'], ['once', 'Makes one trip'], ['off', 'Stands by']]
let told = [] // (what each is doing, told once for all of them each time the page is brought up to date)
always(() => { if (game.tab === 'Conveyors') told = sim().flights().map((f) => task(sim(), f)) })
function ship(i) {
  const s = () => S().ships[i], now = () => told[i] ?? {}, plan = () => s()?.plan ?? { from: 0, to: SHIP, what: 'any', mode: 'off' }
  const mode = () => (!s() || s().auto ? 'auto' : plan().mode), set = (part, v) => sim().order(i, { [part]: v })
  return h('li', { hidden: () => !s(), 'data-row': `ship-${i}`, tabindex: '-1' },
    h('div', {}, h('b', {}, i + 1), look(() => s()?.kind ?? 'ship', () => (s()?.hold ? size(s().hold) / specs(S(), s().kind).hold : 0))),
    h('div', {}, h('h3', {}, () => (s() ? BUILD[s().kind].name : '')), h('p', { class: 'doing' }, () => now().doing ?? ''), h('p', {}, () => now().more ?? ''), h('p', {}, () => now().fuel ?? ''),
      h('div', { class: 'order' }, menu(`What ship ${i + 1} does`, MODES, mode, (v) => (v === 'auto' ? sim().steer(true, i) : set('mode', v)))),
      h('div', { class: 'order', hidden: () => mode() === 'auto' }, 'From', menu(`Where ship ${i + 1} loads`, ENDS, () => plan().from, (v) => set('from', +v)), 'to', menu(`Where ship ${i + 1} unloads`, ENDS, () => plan().to, (v) => set('to', +v))),
      h('div', { class: 'order', hidden: () => mode() === 'auto' }, 'with', menu(`What ship ${i + 1} carries`, LOADS, () => plan().what, (v) => set('what', v)))))
}
const ships = h('ol', { class: 'fleet' })
watch(() => S().ships.length, (n) => { while (ships.children.length < n) ships.append(ship(ships.children.length)) })
export const conveyors = [steer, build, h('section', { hidden: () => !S().ships.length }, h('h2', {}, () => `Ships, ${S().ships.length}`), ships)]
