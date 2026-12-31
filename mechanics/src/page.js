// What all parts of the page share: the run and what is open, and a small way to build things that keep themselves up to date.
import { createSim } from './sim.js'
import { SPECIES, KEYS, PLANETS, GROWS, DROPS } from './data.js'
import { num, rate, total } from './format.js'

// sim: the run (another one after starting over); tab: the one that is open, and was: the one before it; planet: the one that you have paged to in the Utilities window,
// or null for the one you are on; view: whether that shows the 'base' or the 'store'; step: how much the buttons there move at a time; go: opens a tab, at one of its rows, and
// close: the research window, and goes back to the tab before; menu: the main menu (menu.js)
export const game = { sim: null, tab: 'Furnace', was: 'Build', planet: null, view: 'base', step: 1000, paused: false, go: null, close: null, menu: null }
const SAVE = 'touch-grass-mechanics' // (the run is kept in this browser)
try { game.sim = createSim({ saved: localStorage.getItem(SAVE) }) } catch (e) { console.warn('The saved run could not be read; starting afresh.', e); game.sim = createSim({ seed: Date.now() }) }
export function save() { try { localStorage.setItem(SAVE, game.sim.pack()) } catch (e) { console.warn('The run could not be saved.', e) } }
export function startOver() {
  const { tune } = S()
  game.sim = createSim({ seed: Date.now() })
  Object.assign(S().tune, tune)
  game.planet = null
  save()
}

export const S = () => game.sim.S
export const shown = () => game.planet ?? S().at
export const show = (p) => { game.planet = p === S().at ? null : p }
export const base = () => S().planets[shown()] // the planet shown, or null where you have not been yet
export const stocked = (n) => (S().dev ? '∞' : num(n)) // how much there is of something that dev mode never uses up
export const onIt = () => shown() === S().at && !S().travel // whether your ship is there, which building and loading take
// to the next planet that you have been to, or back
export function page(by) {
  const all = PLANETS.map((_, p) => p).filter((p) => S().planets[p]), next = by > 0 ? all.find((p) => p > shown()) ?? all[0] : all.findLast((p) => p < shown()) ?? all.at(-1)
  show(next)
  refresh()
}

// ---- a function in place of a text or an attribute is read again as the run goes on ----------------------------------------------
const live = []
export function refresh() { for (const f of live) f() }
export const always = (f) => live.push(f)
export function watch(read, write) {
  let was
  const f = () => { const v = read(); if (v !== was) write((was = v)) }
  f()
  live.push(f)
}
export function h(tag, attrs, ...kids) {
  const el = document.createElement(tag)
  for (const kid of kids.flat(Infinity)) {
    if (typeof kid === 'function') { const t = document.createTextNode(''); watch(kid, (x) => (t.data = x)); el.append(t) }
    else if (kid != null) el.append(kid)
  }
  for (const [k, v] of Object.entries(attrs ?? {})) { // (after what is in it: a menu can only show a choice that it has)
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v)
    else {
      const set = (x) => (x == null || (x === false && !(k in el)) ? el.removeAttribute(k) : k in el && (typeof x !== 'string' || k === 'value') ? (el[k] = x) : el.setAttribute(k, x))
      if (typeof v === 'function') watch(v, set)
      else set(v)
    }
  }
  return el
}
export const button = (label, onclick, attrs) => h('button', { type: 'button', onclick: () => { onclick(); refresh() }, ...attrs }, label)
export const section = (title, ...kids) => h('section', {}, h('h2', {}, title), kids)
export const row = (name, desc, cost, act, attrs = {}) => h('div', { class: 'row', ...attrs }, h('div', {}, h('h3', {}, name), h('p', {}, desc), cost), act)
// energy a second, by where it comes from and goes to
export const ledger = (sources, rates, ...more) => h('dl', { class: 'ledger' }, sources.map((s) => h('div', { hidden: () => Math.abs(rates()[s] ?? 0) < 0.05 }, h('dt', {}, s), h('dd', {}, () => rate(rates()[s] ?? 0)))),
  h('div', { class: 'sum' }, h('dt', {}, 'Net'), h('dd', {}, () => rate(total(rates())))), more)
// a few buttons of which one is on: [label, value, what it means]
export const choice = (name, all, is, set) => h('div', { class: 'group', role: 'group', 'aria-label': name }, all.map(([t, v, title]) => button(t, () => set(v), { title, 'aria-pressed': () => String(is() === v) })))
// a menu. all: [value, label, whether it can be chosen now], or [name of a group, a list of those]
export function menu(name, all, is, set, attrs = {}) {
  const option = ([v, label, there]) => h('option', { value: String(v), ...(there && { hidden: () => !there(), disabled: () => !there() }) }, label)
  return h('select', { 'aria-label': name, onchange: (e) => { set(e.target.value); refresh() }, value: () => String(is()), ...attrs }, all.map(([a, b, c]) => (Array.isArray(b) ? h('optgroup', { label: a, ...(c && { hidden: () => !c() }) }, b.map(option)) : option([a, b, c]))))
}

// what a cost asks for; what is short is marked
const NAMES = { el: (k) => k, drops: (k) => DROPS[k].name, seeds: (k) => `${SPECIES[k].name} seed` }
export function price(cost) {
  const el = h('span', { class: 'price' })
  watch(() => {
    const c = cost(), parts = c.energy ? [[`${num(c.energy)} energy`, S().energy >= c.energy]] : []
    for (const kind of ['el', 'drops', 'seeds']) for (const [k, n] of Object.entries(c[kind] ?? {})) parts.push([`${num(n)} ${NAMES[kind](k)}`, S()[kind][k] >= n])
    return JSON.stringify(!parts.length && S().dev ? [['Free', true]] : parts)
  }, (text) => el.replaceChildren(...JSON.parse(text).map(([t, ok]) => h('span', { class: ok ? '' : 'short', title: ok ? null : 'Not enough on your ship yet' }, t))))
  return el
}

// a grass that you have come across
export const seen = (k) => S().unlocked[k] || S().found[k] || S().grass[k] >= 1 || S().planets.some((P, p) => P && GROWS[p].includes(k))
export const grasses = () => KEYS.map((k) => [k, SPECIES[k].name, () => seen(k)]) // for a menu
