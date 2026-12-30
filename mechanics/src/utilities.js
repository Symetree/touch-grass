// The Utilities tab: everything about the planet that the window of that name shows. What its bots and machines do, which can be set from
// anywhere, and all that is in its store, which takes being there to load. What there is to build there is in the Build tab. (mates is for the
// Ship tab too: your ship has utility bots of its own)
import { RULES, SPECIES, KEYS, PLANETS, ELEMENTS, DROPS, BASE } from './data.js'
import { num, many, clock } from './format.js'
import { icon } from './glyphs.js'
import { line } from './icons.js'
import { doing, errand, label } from './planet.js'
import { SHIP, keeps } from './routes.js'
import { STEPS } from './windows.js'
import { game, S, shown, base, onIt, page, h, watch, button, section, choice, menu, ledger, grasses } from './page.js'

const at = (read, none = '') => () => (base() ? read(base()) : none) // (there is no planet to read from before you have been there)
const sim = () => game.sim
const arrow = (way, by, name) => button(line(way, 18), () => page(by), { class: 'arrow', title: name, 'aria-label': name })
const top = h('section', {},
  h('div', { class: 'pager' }, arrow('left', -1, 'The planet before (←)'), h('h2', {}, () => PLANETS[shown()].name), arrow('right', 1, 'The next planet (→)')),
  h('p', { class: 'note' }, () => (onIt() ? 'You are here, so you can build, load and leave things.' : S().at === shown() ? 'You are on the way there.' : base() ? `You are on ${PLANETS[S().at].name}. To build, load or leave things here, fly here first.` : 'You have not been here yet.')),
  h('div', { class: 'wrap' }, button('Build here', () => game.go('Build', 'mower'), { hidden: () => !onIt() }), button(() => (base() ? 'Fly here' : 'To the planets'), () => game.go('Planets', shown()), { hidden: () => S().at === shown() })),
  h('div', { hidden: () => !base() }, ledger(['Furnace', 'Biofuel', 'Solar arrays', 'Sun catchers', 'Bots', 'Extractor', 'Conveyor ships', 'Energy shipped'], () => base()?.rates ?? {},
    h('div', {}, h('dt', {}, 'Stored'), h('dd', {}, at((P) => `${num(P.energy)} of ${num(sim().capacity(shown()))}`))))))

// ---- bots --------------------------------------------------------------------------------------------------------------------
// the utility bots of a place: who finds their work, what those that do see to first, and what each of them does. end: which place, a planet or your
// ship; of: what is there (null: you have not been there yet)
const MACHINES = [['furnace', 'the furnaces'], ['extractor', 'the extractors'], ['composter', 'the composters']]
const FAVOURS = [['', 'all machines alike', 'keep all machines busy alike'], ['furnace', 'energy', 'keep the furnaces busy first'], ['extractor', 'elements', 'keep the extractors busy first'], ['composter', 'fertilizer', 'keep the composters busy first'], ['save', 'saving the grass', 'leave the rest of the grass for conveyor ships to take along']]
export function mates(end, of) {
  const all = () => of()?.bots.utility ?? [], own = end() === SHIP, favour = () => of()?.favour ?? ''
  const job = (i) => {
    const b = () => all()[i], set = (change) => { if (b()) Object.assign(b(), change) }, feeds = () => !!b() && !b().auto && b().to !== 'ships'
    return h('li', { hidden: () => !b() }, h('b', {}, i + 1), h('div', {},
      h('div', { class: 'order' }, menu(`What utility bot ${i + 1} does`, [['auto', 'Finds its own work'], ...MACHINES.map(([m, name]) => [m, `Brings grass to ${own ? name.slice(0, -1) : name}`, () => (!!of() && sim().count(m, of()) > 0) || (feeds() && b().to === m)]), ['ships', 'Sees to conveyor ships']],
        () => (!b() || b().auto ? 'auto' : b().to), (v) => set(v === 'auto' ? { auto: true } : { auto: false, to: v }))),
      h('div', { class: 'order', hidden: () => !feeds() }, 'with', menu(`Grass that utility bot ${i + 1} brings`, [['any', 'any grass'], ...grasses()], () => b()?.grass ?? 'any', (grass) => set({ grass }))),
      h('p', {}, () => (b() ? errand(sim(), end(), b()) : ''))))
  }
  const jobs = h('ol', { class: 'jobs' })
  watch(() => all().length, (n) => { while (jobs.children.length < n) jobs.append(job(jobs.children.length)) })
  return h('div', { hidden: () => !all().length },
    h('div', { class: 'steer' },
      choice('Who finds their work', [['Auto', true, 'All of them find their own work'], ['Manual', false, 'All of them do what you set for each. Until then, what they are at now']], () => (all().every((b) => b.auto) ? true : all().some((b) => b.auto) ? null : false), (auto) => { for (const b of all()) if (b.auto !== auto) Object.assign(b, { auto, to: b.job?.to ?? b.to }) }),
      h('label', { hidden: () => !all().some((b) => b.auto) }, 'Favour', menu('What those that find their own work favour', FAVOURS.map(([v, name]) => [v, name]), favour, (v) => { if (of()) of().favour = v || null }))),
    h('p', { class: 'note', hidden: () => !all().some((b) => b.auto) }, () => `On auto they first see to energy where it is low${own ? '' : ', then to fertilizer for the sowing bots'}, then to the conveyor ships that are docked. After that they ${FAVOURS.find(([v]) => v === favour())[2]}.`), jobs)
}
const sown = at((P) => P.bots.sower.length > 0, false)
const bots = section('Bots',
  h('p', { class: 'note' }, at(({ bots: { mower, sower, utility } }) => [[mower, 'mowing bot'], [sower, 'sowing bot'], [utility, 'utility bot']].filter(([all]) => all.length).map(([all, name]) => many(all.length, name)).join(', ') || 'None here yet.')),
  h('p', { class: 'note', hidden: () => !Object.values(base()?.bots ?? {}).some((all) => all.length) }, () => `Each works for ${clock(RULES.battery / sim().botUse())} on a full battery, and then charges in its pod.`),
  h('label', { class: 'crop', 'data-row': 'sower', hidden: () => !sown() }, 'Sowing bots sow', menu('What sowing bots sow', [['', 'what grew there'], ...KEYS.map((k) => [k, SPECIES[k].name, () => S().unlocked[k]])], () => base()?.crop ?? '', (k) => { if (base()) base().crop = k || null })),
  h('label', { class: 'crop', hidden: () => !sown() || !S().research.botfeed, title: 'One for each cell they sow, while there is some. Cells that still have some are skipped.' },
    h('span', {}, 'Sowing bots spread fertilizer', h('small', {}, at((P) => `${num(P.fertilizer)} in the store here`))),
    h('input', { type: 'checkbox', onchange: (e) => { if (base()) base().feeding = e.target.checked }, checked: () => !!base()?.feeding })),
  h('div', { hidden: () => !base()?.bots.utility.length, 'data-row': 'utility' }, h('h3', { class: 'shelf' }, 'Utility bots'), mates(shown, base)))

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
  const has = at((P) => P[kind][key], 0), mine = () => S()[kind][key], out = `Load ${name}`, back = `Leave ${name} here`, full = at((P) => has() > sim().limit(shown(), kind) - 5, false)
  return h('li', { hidden: () => !(has() >= 1 || (onIt() && mine() >= 1)) }, mark, h('div', {}, h('h3', {}, name, h('b', {}, () => num(has()))), h('p', { hidden: () => !onIt() }, () => `${num(mine())} on your ship`),
    h('p', { hidden: () => !base() || (!full() && (onIt() || !(keeps(S(), shown(), kind, key) > 0))) }, () => (full() ? 'No room for more' : 'Used here'))),
    h('div', { class: 'group', hidden: () => !onIt() }, button('Load', () => sim().move(true, kind, key, game.step), { 'aria-label': out, disabled: () => has() < 1 }), button('Leave', () => sim().move(false, kind, key, game.step), { 'aria-label': back, disabled: () => mine() < 1 || full() })))
}
const room = (kind) => at(() => { const n = sim().limit(shown(), kind); return n === Infinity ? 'any amount' : num(n) })
const some = (kind) => at((P) => Object.keys(P[kind]).some((k) => P[kind][k] >= 1 || (onIt() && S()[kind][k] >= 1)), false)
const shelf = (kind, title, all) => h('div', { hidden: () => !some(kind)() }, h('h3', { class: 'shelf' }, title), h('ul', { class: 'stock' }, all))
const store = section('Store',
  h('div', { class: 'steer', hidden: () => !onIt() }, h('span', {}, 'Move'), choice('How much to move at a time', STEPS, () => game.step, (v) => { game.step = v })),
  h('p', { class: 'note' }, () => `Room for ${room('grass')()} of each grass and element, and for ${room('seeds')()} of each seed. What bots mow over that is lost. Once there is room for neither a grass nor its seed they leave it standing.`),
  button(() => (sim().open(BASE.store.needs) ? 'Build a store' : 'Research stores'), () => (sim().open(BASE.store.needs) ? game.go('Build', 'store') : game.go('Research', 'stores')), { hidden: () => !base() || base().built.store > 0 }),
  h('p', { class: 'note', hidden: () => ['grass', 'seeds', 'el', 'drops'].some((kind) => some(kind)()) }, 'Empty. Bots bring what they mow here.'),
  shelf('grass', 'Grass', KEYS.map((k) => item('grass', k, SPECIES[k].name, icon(k, 26)))), shelf('el', 'Elements', Object.keys(ELEMENTS).map((k) => item('el', k, ELEMENTS[k].name, h('b', { class: 'mark' }, k)))),
  shelf('seeds', 'Seed', KEYS.map((k) => item('seeds', k, SPECIES[k].name, icon(k, 26)))), shelf('drops', 'Finds', Object.keys(DROPS).map((k) => item('drops', k, DROPS[k].name, h('b', { class: 'mark' }, '◆')))))
store.dataset.row = 'store'

export const utilities = [top, h('div', { class: 'on-planet', hidden: () => !base() }, bots, machines, store)]
