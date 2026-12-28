// The Utilities tab: everything about the planet that the window of that name shows. What its bots and machines do, which can be set from
// anywhere, and all that is in its store, which takes being there to load. What there is to build there is in the Build tab.
import { SPECIES, KEYS, PLANETS, ELEMENTS, DROPS } from './data.js'
import { num, many } from './format.js'
import { icon } from './glyphs.js'
import { line } from './icons.js'
import { doing, errand, label } from './planet.js'
import { keeps } from './routes.js'
import { STEPS } from './windows.js'
import { game, S, shown, base, onIt, page, h, watch, button, section, choice, menu, ledger, grasses } from './page.js'

const at = (read, none = '') => () => (base() ? read(base()) : none) // (there is no planet to read from before you have been there)
const sim = () => game.sim
const arrow = (way, by, name) => button(line(way, 18), () => page(by), { class: 'arrow', title: name, 'aria-label': name })
const top = h('section', {},
  h('div', { class: 'pager' }, arrow('left', -1, 'The planet before (←)'), h('h2', {}, () => PLANETS[shown()].name), arrow('right', 1, 'The next planet (→)')),
  h('p', { class: 'note' }, () => (onIt() ? 'You are here, so you can build, load and leave things.' : S().at === shown() ? 'You are on the way there.' : base() ? `You are on ${PLANETS[S().at].name}. To build, load or leave things here, fly here first.` : 'You have not been here yet.')),
  h('div', { class: 'wrap' }, button('Build here', () => game.go('Build', 'mower'), { hidden: () => !onIt() }), button(() => (base() ? 'Fly here' : 'To the planets'), () => game.go('Planets', shown()), { hidden: () => S().at === shown() })),
  h('div', { hidden: () => !base() }, ledger(['Furnace', 'Biofuel', 'Solar arrays', 'Bots', 'Extractor', 'Conveyor ships', 'Energy shipped'], () => base()?.rates ?? {},
    h('div', {}, h('dt', {}, 'Stored'), h('dd', {}, at((P) => `${num(P.energy)} of ${num(sim().capacity(shown()))}`))))))

// ---- bots --------------------------------------------------------------------------------------------------------------------
// a utility bot: which grass it brings to which machine, and what it is at
const MACHINES = [['furnace', 'the furnaces'], ['extractor', 'the extractors'], ['composter', 'the composters']]
function job(i) {
  const b = () => base()?.bots.utility[i], set = (change) => { if (b()) Object.assign(b(), change) }
  return h('li', { hidden: () => !b() }, h('b', {}, i + 1), h('div', {},
    h('div', { class: 'order' }, 'Send', menu(`Grass that utility bot ${i + 1} sends`, [['any', 'any grass'], ...grasses()], () => b()?.grass ?? 'any', (grass) => set({ grass })),
      'to', menu(`Machine that utility bot ${i + 1} sends it to`, MACHINES.map(([m, name]) => [m, name, () => base()?.built[m] > 0 || b()?.to === m]), () => b()?.to ?? 'furnace', (to) => set({ to }))),
    h('p', {}, at(() => (b() ? errand(sim(), shown(), b()) : '')))))
}
const jobs = h('ol', { class: 'jobs' })
watch(() => base()?.bots.utility.length ?? 0, (n) => { while (jobs.children.length < n) jobs.append(job(jobs.children.length)) })
const sown = at((P) => P.bots.sower.length > 0, false)
const bots = section('Bots',
  h('p', { class: 'note' }, at(({ bots: { mower, sower, utility } }) => [[mower, 'mowing bot'], [sower, 'sowing bot'], [utility, 'utility bot']].filter(([all]) => all.length).map(([all, name]) => many(all.length, name)).join(', ') || 'None here yet.')),
  h('label', { class: 'crop', 'data-row': 'sower', hidden: () => !sown() }, 'Sowing bots sow', menu('What sowing bots sow', [['', 'nothing'], ...KEYS.map((k) => [k, SPECIES[k].name, () => S().unlocked[k]])], () => base()?.crop ?? '', (k) => { if (base()) base().crop = k || null })),
  h('label', { class: 'crop', hidden: () => !sown() || !S().research.botfeed, title: 'One for each cell they sow, while there is some. Cells that still have some are skipped.' },
    h('span', {}, 'Sowing bots spread fertilizer', h('small', {}, at((P) => `${num(P.fertilizer)} in the store here`))),
    h('input', { type: 'checkbox', onchange: (e) => { if (base()) base().feeding = e.target.checked }, checked: () => !!base()?.feeding })),
  h('div', { hidden: () => !base()?.bots.utility.length, 'data-row': 'utility' }, h('h3', { class: 'shelf' }, 'What utility bots do'), jobs))

// ---- machines: what they are at, and what they are given by hand ------------------------------------------------------------------
const chosen = {} // the grass to queue in each kind of machine, by hand
const most = (o) => KEYS.reduce((a, b) => (o[b] > o[a] ? b : a))
function hand(m) {
  const key = () => (chosen[m] ?? 'any') === 'any' ? most(base().grass) : chosen[m]
  const add = (t, n) => button(t, () => sim().enqueue(m, key(), n, base()), { disabled: at((P) => P.grass[key()] < 1 || !sim().fits(m, key(), P), true) })
  return h('div', { class: 'hand', hidden: () => !base()?.built[m], 'data-row': m }, h('h3', {}, at((P) => `${label(m)}, ${P.built[m]}`)),
    h('p', {}, at(() => doing(sim(), shown(), m))),
    h('div', { class: 'order' }, 'Add', menu('Grass to add by hand', [['any', 'any grass'], ...grasses()], () => chosen[m] ?? 'any', (k) => { chosen[m] = k }), h('div', { class: 'group' }, add('100', 100), add('1k', 1000), add('All', Infinity)),
      button('Empty it', () => { while (base()[m].length) sim().dequeue(m, 0, base()) }, { title: 'What is left goes back into the store', disabled: at((P) => !P[m].length, true) })))
}
const machines = section('Machines', h('p', { class: 'note', hidden: () => MACHINES.some(([m]) => base()?.built[m]) }, 'No furnaces, extractors or composters here yet.'), MACHINES.map(([m]) => hand(m)))

// ---- the store, one thing at a time ------------------------------------------------------------------------------------------
function item(kind, key, name, mark) {
  const has = at((P) => P[kind][key], 0), mine = () => S()[kind][key], out = `Load ${name}`, back = `Leave ${name} here`
  return h('li', { hidden: () => !(has() >= 1 || (onIt() && mine() >= 1)) }, mark, h('div', {}, h('h3', {}, name, h('b', {}, () => num(has()))), h('p', { hidden: () => !onIt() }, () => `${num(mine())} on your ship`),
    h('p', { hidden: () => !base() || onIt() || !(keeps(S(), shown(), kind, key) > 0) }, 'Used here')),
    h('div', { class: 'group', hidden: () => !onIt() }, button('Load', () => sim().move(true, kind, key, game.step), { 'aria-label': out, disabled: () => has() < 1 }), button('Leave', () => sim().move(false, kind, key, game.step), { 'aria-label': back, disabled: () => mine() < 1 })))
}
const some = (kind) => at((P) => Object.keys(P[kind]).some((k) => P[kind][k] >= 1 || (onIt() && S()[kind][k] >= 1)), false)
const shelf = (kind, title, all) => h('div', { hidden: () => !some(kind)() }, h('h3', { class: 'shelf' }, title), h('ul', { class: 'stock' }, all))
const store = section('Store',
  h('div', { class: 'steer', hidden: () => !onIt() }, h('span', {}, 'Move'), choice('How much to move at a time', STEPS, () => game.step, (v) => { game.step = v })),
  h('p', { class: 'note', hidden: () => ['grass', 'seeds', 'el', 'drops'].some((kind) => some(kind)()) }, 'Empty. Bots bring what they mow here.'),
  shelf('grass', 'Grass', KEYS.map((k) => item('grass', k, SPECIES[k].name, icon(k, 26)))), shelf('el', 'Elements', Object.keys(ELEMENTS).map((k) => item('el', k, ELEMENTS[k].name, h('b', { class: 'mark' }, k)))),
  shelf('seeds', 'Seed', KEYS.map((k) => item('seeds', k, SPECIES[k].name, icon(k, 26)))), shelf('drops', 'Finds', Object.keys(DROPS).map((k) => item('drops', k, DROPS[k].name, h('b', { class: 'mark' }, '◆')))))
store.dataset.row = 'store'

export const utilities = [top, h('div', { class: 'on-planet', hidden: () => !base() }, bots, machines, store)]
