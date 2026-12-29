// The Conveyors tab: how conveyor ships are steered, what each of them is doing, and to load, unload and refuel those that are docked where you are
// by hand. They are built in the Build tab.
import { ELEMENTS, PLANETS, BUILD } from './data.js'
import { craft, load } from './draw.js'
import { SHIP, landed, doing } from './routes.js'
import { task } from './map.js'
import { game, S, h, always, watch, button, section, choice, menu, grasses } from './page.js'

const sim = () => game.sim
// (full: how much of its hold is)
export function look(kind, full = () => 0) {
  const t = document.createElement('template')
  t.innerHTML = '<svg class="kind" viewBox="-33 -13 66 26" aria-hidden="true"></svg>'
  const svg = t.content.firstChild
  watch(() => craft(kind(), S().research), (x) => (svg.innerHTML = x))
  watch(() => `${(100 * full()).toFixed(1)}%`, (x) => svg.style.setProperty('--full', x))
  return svg
}
const elements = Object.entries(ELEMENTS).map(([k, e]) => [k, `${e.name}, ${k}`])

// ---- all of them, and one by one ------------------------------------------------------------------------------------------------
const auto = () => S().ships.some((s) => s.auto) || S().auto
const steer = h('section', { hidden: () => !S().ships.length }, h('h2', {}, 'All ships'),
  h('div', { class: 'steer' },
    choice('Who finds their trips', [['Auto', true, 'All of them find their own trips'], ['Manual', false, 'All of them make the trip that you set for each']], () => (S().ships.every((s) => s.auto === S().auto) ? S().auto : null), (on) => sim().steer(on)),
    h('label', { hidden: () => !auto() }, 'Bring me first', menu('What they bring you first', [['any', 'what is worth most'], ['grass', 'any grass'], ['energy', 'the most energy'], ['el', 'any element'], ['fertilizer', 'fertilizer'], ['A grass', grasses()], ['An element', elements]], () => S().want, (v) => sim().want(v)))),
  h('p', { class: 'note' }, () => (auto() ? 'On auto they first help planets that run low on energy, or on the fertilizer, carbon or seed that is used there. Then they bring you the rest. They take on loads where there are utility bots, and leave your ship at least half of its energy.' : 'Each makes the trip that you set below, over and over or just once.')))

const end = (p) => [String(p), () => `${PLANETS[p].name}${S().planets[p]?.built.port ? '' : ', no port'}`, () => !!S().planets[p]]
const ENDS = [[String(SHIP), 'your ship'], ...PLANETS.map((_, p) => end(p))]
const LOADS = [['any', 'whatever is worth most'], ['energy', 'energy'], ['grass', 'any grass'], ['el', 'any element'], ['fertilizer', 'fertilizer'], ['seeds', 'seed'], ['A grass', grasses()], ['An element', elements]]
const MODES = [['auto', 'Finds its own trips'], ['repeat', 'Repeats a trip'], ['once', 'Makes one trip'], ['off', 'Stands by']]
let told = [] // (what each is doing, told once for all of them each time the page is brought up to date)
always(() => { if (game.tab === 'Conveyors') told = sim().flights().map((f) => task(sim(), f)) })
function ship(i) {
  const s = () => S().ships[i], now = () => told[i] ?? {}, plan = () => s()?.plan ?? { from: 0, to: SHIP, what: 'any', mode: 'off' }
  const mode = () => (!s() || s().auto ? 'auto' : plan().mode), set = (part, v) => sim().order(i, { [part]: v })
  const here = () => game.tab === 'Conveyors' && !!s() && !s().up && (s().dock === SHIP || landed(S(), s().dock)) && (doing(S(), s()) !== 'idle' || sim().hand(i, 'fuel', true)) // (whether you can lend a hand)
  const byHand = [['unload', 'Unload', 'Take all of its load off'], ['load', 'Load', 'Load all that it can take along. It leaves with that'], ['fuel', 'Refuel', 'Fill its tank']].map(([task, name, title]) => button(name, () => sim().hand(i, task), { title, 'aria-label': `${name} ship ${i + 1}`, disabled: () => !here() || !sim().hand(i, task, true) }))
  return h('li', { hidden: () => !s(), 'data-row': `ship-${i}`, tabindex: '-1' },
    h('div', {}, h('b', {}, i + 1), look(() => s()?.kind ?? 'ship', () => (s() ? load(S(), s()) : 0))),
    h('div', {}, h('h3', {}, () => (s() ? BUILD[s().kind].name : '')), h('p', { class: 'doing' }, () => now().doing ?? ''), h('p', {}, () => now().more ?? ''), h('p', {}, () => now().fuel ?? ''),
      h('div', { class: 'group', role: 'group', 'aria-label': `Ship ${i + 1}, by hand`, hidden: () => !here() }, byHand),
      h('div', { class: 'order' }, menu(`What ship ${i + 1} does`, MODES, mode, (v) => (v === 'auto' ? sim().steer(true, i) : set('mode', v)))),
      h('div', { class: 'order', hidden: () => mode() === 'auto' }, 'From', menu(`Where ship ${i + 1} loads`, ENDS, () => plan().from, (v) => set('from', +v)), 'to', menu(`Where ship ${i + 1} unloads`, ENDS, () => plan().to, (v) => set('to', +v))),
      h('div', { class: 'order', hidden: () => mode() === 'auto' }, 'with', menu(`What ship ${i + 1} carries`, LOADS, () => plan().what, (v) => set('what', v)))))
}
const ships = h('ol', { class: 'fleet' })
watch(() => S().ships.length, (n) => { while (ships.children.length < n) ships.append(ship(ships.children.length)) })
const none = h('div', { hidden: () => S().ships.length > 0 }, section('Ships', h('p', { class: 'note' }, 'None built yet. They carry things from planet to planet, and to you.'), button('Build one', () => game.go('Build', 'ship'))))
export const conveyors = [none, steer, h('section', { hidden: () => !S().ships.length }, h('h2', {}, () => `Ships, ${S().ships.length}`), ships)]
