// The page: the header, the field, and the tabs beside it. It only shows what sim.js holds and calls its actions.
import '@fontsource-variable/inter-tight'
import './style.css'
import { createSim } from './sim.js'
import { createField } from './field.js'
import { createShipView } from './shipview.js'
import { task, able } from './ship.js'
import { num, small, rate, clock } from './format.js'
import { icon, feedIcon } from './glyphs.js'
import { line } from './icons.js'
import { GRID, KEYS, SPECIES, RARITY, ELEMENTS, PLANETS, DROPS, RESEARCH, BUILD, TUNE, RULES } from './data.js'

const SAVE = 'touch-grass-mechanics'
let tab = 'Furnace'
let sim, sowOn = false, sowHeld = false, speed = 1, paused = false
const sowing = () => sowOn || sowHeld, tool = () => (sowing() ? 'sow' : 'mow')
try { sim = createSim({ saved: localStorage.getItem(SAVE) }) } catch (e) { console.warn('The saved run could not be read; starting afresh.', e); sim = createSim({ seed: Date.now() }) }

// ---- a small way to build the page: a function in place of a text or an attribute is read again as the run goes on -------
const live = []
function watch(read, write) {
  let was
  const f = () => { const v = read(); if (v !== was) write((was = v)) }
  f()
  live.push(f)
}
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag)
  for (const kid of kids.flat(Infinity)) {
    if (typeof kid === 'function') { const t = document.createTextNode(''); watch(kid, (x) => (t.data = x)); el.append(t) }
    else if (kid != null) el.append(kid)
  }
  for (const [k, v] of Object.entries(attrs ?? {})) { // (after what is in it: a menu can only show a choice that it has)
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v)
    else {
      const set = (x) => (k in el && (typeof x !== 'string' || k === 'value') ? (el[k] = x) : x === false || x == null ? el.removeAttribute(k) : el.setAttribute(k, x))
      if (typeof v === 'function') watch(v, set)
      else set(v)
    }
  }
  return el
}
const S = () => sim.S
const time = (t) => `${Math.floor(t / 3600)}:${String(Math.floor(t / 60) % 60).padStart(2, '0')}:${String(Math.floor(t) % 60).padStart(2, '0')}`
const planet = () => S().planets[S().at]
const button = (label, onclick, attrs) => h('button', { type: 'button', onclick: () => { onclick(); refresh() }, ...attrs }, label)

// what a cost asks for; what is short is marked
const NAMES = { el: (k) => k, drops: (k) => DROPS[k].name, seeds: (k) => `${SPECIES[k].name} seed` }
function price(cost) {
  const el = h('span', { class: 'price' })
  watch(() => {
    const c = cost(), parts = c.energy ? [[`${num(c.energy)} energy`, S().energy >= c.energy]] : []
    for (const kind of ['el', 'drops', 'seeds']) for (const [k, n] of Object.entries(c[kind] ?? {})) parts.push([`${num(n)} ${NAMES[kind](k)}`, S()[kind][k] >= n])
    return JSON.stringify(parts)
  }, (text) => el.replaceChildren(...JSON.parse(text).map(([t, ok]) => h('span', { class: ok ? '' : 'short', title: ok ? null : 'Not enough yet' }, t))))
  return el
}

// ---- the bar on top: the tools, the planet, the clock, the energy, and what the two machines are doing -----------------
const setSow = (on) => { sowOn = on; refresh() }
const setSpeed = (x) => { speed = x; paused = false; refresh() }
const MACHINES = { furnace: 'Furnace', extractor: 'Extractor' }
const queued = (m) => S()[m].reduce((t, b) => t + sim.secondsLeft(m, b), 0)
const share = (b) => (b ? `${((100 * b.done) / b.n).toFixed(1)}%` : '0%')
const stalled = (m) => m === 'extractor' && S().extractor.length > 0 && S().energy < 0.05
const header = h('header', { class: 'plate' },
  h('div', { class: 'tools', role: 'group', 'aria-label': 'Tool' },
    h('button', { type: 'button', title: 'Mow by dragging over the field (M)', 'aria-pressed': () => String(!sowing()), onclick: () => setSow(false) }, line('scissors', 26), 'Mow'),
    h('button', { type: 'button', title: 'Sow by dragging over the field (hold S)', 'aria-pressed': () => String(sowing()), 'aria-expanded': () => String(sowing()), onclick: () => setSow(!sowOn) }, line('sprout', 26), 'Sow')),
  h('div', { class: 'where' },
    h('div', {}, h('h1', {}, () => PLANETS[S().at].name),
      h('p', {}, () => (S().travel ? `In flight, landing in ${Math.ceil(S().travel.left)} s` : `${sim.clock(S().at).phase}, ${sim.weather(S().at).name.toLowerCase()}`))),
    h('span', { class: 'badge', title: 'Planet number' }, () => S().at + 1)),
  h('div', { class: 'time' },
    h('div', { class: 'group', role: 'group', 'aria-label': 'Speed' },
      h('button', { type: 'button', title: 'Pause (space)', 'aria-label': 'Pause', 'aria-pressed': () => String(paused), onclick: () => { paused = !paused; refresh() } }, line('pause', 15)),
      [1, 4, 16, 60].map((x, i) => button(`${x}×`, () => setSpeed(x), { 'aria-pressed': () => String(!paused && speed === x), title: `Speed (${i + 1})` }))),
    h('p', {}, () => `${paused ? 'Paused at' : 'Run time'} ${time(S().t)}`)),
  h('div', { class: 'energy' }, h('b', {}, () => num(S().energy)), h('span', {}, () => (S().energy < 0.05 ? 'No energy, machines wait' : `energy, ${rate(sim.net())} a second`))),
  h('div', { class: 'strip' }, Object.entries(ELEMENTS).map(([k, e]) => h('span', { title: `${e.name}, ${e.kind}` }, h('b', {}, k), ' ', () => num(S().el[k]))),
    h('span', { hidden: () => !S().built.composter && S().fertilizer < 1 }, h('b', {}, 'Fertilizer'), ' ', () => num(S().fertilizer))),
  Object.entries(MACHINES).map(([m, name]) => h('button', { type: 'button', class: 'mini', title: `Open the ${name.toLowerCase()}`, style: () => `--done: ${share(S()[m][0])}`, onclick: () => { tab = name; refresh(); if (innerWidth <= 900) tabs.scrollIntoView({ block: 'start' }) } },
    h('span', {}, name), h('span', {}, () => (m === 'extractor' && !S().built.extractor ? 'Not built' : stalled(m) ? 'No energy' : S()[m].length ? clock(queued(m)) : 'Empty')))),
)

// ---- field, and over it the grasses to sow, under the tools ------------------------------------------------------------
const box = h('div', { class: 'box' }, h('p', { class: 'flight', hidden: () => !S().travel }, () => (S().travel ? `On the way to ${PLANETS[S().at].name}` : '')))
const field = createField(box, () => sim, tool)
const seen = (k) => S().unlocked[k] || S().found[k] || S().grass[k] >= 1 || S().planets.some((P, p) => P && SPECIES[k].home === PLANETS[p].key)
const ripeFor = (k) => S().unlocked[k] || sim.has(sim.unlockCost(k))
const seeds = h('div', { class: 'seeds', role: 'group', 'aria-label': 'What to sow', hidden: () => !sowing() },
  h('button', {
    type: 'button', hidden: () => !S().built.composter && S().fertilizer < 1, 'aria-pressed': () => String(S().armed === 'fertilizer'),
    title: () => `One for each cell, which then grows ${RULES.feed} times as fast for ${sim.feeds()} growths`,
    onclick: () => { S().armed = 'fertilizer'; sowOn = true; refresh() },
  }, feedIcon(20), h('span', {}, 'Fertilizer'), h('span', { class: 'n' }, () => num(S().fertilizer))),
  KEYS.map((k) => {
    const sp = SPECIES[k], home = PLANETS.find((p) => p.key === sp.home)?.name
    return h('button', {
      type: 'button', hidden: () => !seen(k), disabled: () => !ripeFor(k), 'aria-pressed': () => String(!!S().unlocked[k] && S().armed === k),
      title: () => `${RARITY[sp.rarity]}${home ? `, at home on ${home}` : ''}${S().unlocked[k] ? '' : `. Unlocking takes ${sim.unlockCost(k).seeds[k]} of its seed`}`,
      onclick: () => { if (S().unlocked[k] || sim.unlock(k)) { S().armed = k; sowOn = true } refresh() },
    }, icon(k, 20), h('span', {}, sp.name), h('span', { class: 'n' }, () => (S().unlocked[k] ? num(S().seeds[k]) : ripeFor(k) ? 'Unlock' : `${num(S().seeds[k])} of ${sim.unlockCost(k).seeds[k]}`)))
  }))
const cell = () => {
  const i = field.over(), P = planet()
  if (i < 0 || !P || S().travel) {
    if (!sowing()) return 'Drag over the field to mow. The ground stays bare until you sow it; every cut gives a seed back for that.'
    if (S().armed === 'fertilizer') return `Spreading fertilizer, ${num(S().fertilizer)} left. A cell grows ${RULES.feed} times as fast for its next ${sim.feeds()} growths`
    return S().unlocked[S().armed] ? `Sowing ${SPECIES[S().armed].name} on bare ground, ${num(S().seeds[S().armed])} seed left` : 'Unlock a grass with its own seed, which comes from mowing it'
  }
  const key = KEYS[P.sp[i]], sp = SPECIES[key], g = P.g[i], fed = P.fed[i], left = (1 - g) / (sim.growth(key, S().at) * sim.weather(S().at).grow * (fed ? RULES.feed : 1))
  const feeds = fed ? `, fertilized for ${fed} more growth${fed > 1 ? 's' : ''}` : ''
  if (g < 0) return `Bare ground${feeds}. Nothing grows here until it is sown`
  return `${sp.name}, ${g >= 1 ? 'full-grown' : `${Math.floor(g * 100)}% grown, ${Math.ceil(left)} s left`}${sp.home && sp.home !== PLANETS[S().at].key ? ', slow away from home' : ''}${feeds}`
}

// ---- tabs ----------------------------------------------------------------------------------------------
const section = (title, ...kids) => h('section', {}, h('h2', {}, title), kids)
const row = (name, desc, cost, act, attrs = {}) => h('div', { class: 'row', ...attrs }, h('div', {}, h('h3', {}, name), h('p', {}, desc), cost), act)

// a conveyor ship: what it is doing, its fuel, and the planet it serves, which you choose unless they route themselves
function craftRow(i) {
  const s = () => S().ships[i], now = () => (s() ? task(sim, sim.flights()[i]) : {})
  return h('li', { hidden: () => !s(), 'data-row': `ship-${i}`, tabindex: '-1' }, h('b', {}, i + 1),
    h('div', {}, h('h3', {}, () => now().doing ?? ''), h('p', {}, () => now().more ?? ''), h('p', {}, () => now().fuel ?? '')),
    h('span', { hidden: () => !S().auto }, () => PLANETS[s()?.home ?? 0].name),
    h('select', { hidden: () => S().auto, 'aria-label': `Planet that ship ${i + 1} serves`, onchange: (e) => { sim.send(i, +e.target.value); refresh() }, value: () => String(s()?.home ?? 0) },
      PLANETS.map((pl, p) => h('option', { value: String(p), hidden: () => !S().planets[p], disabled: () => !S().planets[p] }, pl.name))))
}

const crafts = h('ol', { class: 'fleet' })
watch(() => S().ships.length, (n) => { while (crafts.children.length < n) crafts.append(craftRow(crafts.children.length)) })
const fleet = section('Conveyor ships',
  h('div', { class: 'steer' },
    h('div', { class: 'group', role: 'group', 'aria-label': 'Who routes them' }, [['Auto', true], ['Manual', false]].map(([t, on]) => button(t, () => sim.steer(on), { 'aria-pressed': () => String(S().auto === on) }))),
    h('label', { hidden: () => !S().auto }, 'Fetch first', h('select', { onchange: (e) => { sim.steer(true, e.target.value); refresh() }, value: () => S().want },
      h('option', { value: 'grass' }, 'Any grass'), h('option', { value: 'energy' }, 'Most energy'),
      h('optgroup', { label: 'A grass' }, KEYS.map((k) => h('option', { value: k, hidden: () => !seen(k), disabled: () => !seen(k) }, SPECIES[k].name))),
      h('optgroup', { label: 'An element' }, Object.entries(ELEMENTS).map(([k, e]) => h('option', { value: k }, `${e.name}, ${k}`)))))),
  h('p', { class: 'note' }, () => (S().auto ? 'Each ship flies to where its next load counts most.' : 'Choose the planet that each ship brings grass from.')),
  crafts)
watch(() => !S().ships.length, (none) => (fleet.hidden = none))

// what one more of these takes to run
const runs = (id) => (id === 'ship' ? ` ${able(S())}` : id in S().planets[0].bots ? ` Takes ${small(RULES.botUse * S().tune.bots)} energy a second.` : '')
const SOURCES = ['Furnace', 'Biofuel', 'Solar panels', 'Life support', 'Bots', 'Extractor', 'Conveyor ships']
const ship = [
  section('Energy a second',
    h('dl', { class: 'ledger' }, SOURCES.map((s) => h('div', { hidden: () => Math.abs(S().rates[s] ?? 0) < 0.05 }, h('dt', {}, s), h('dd', {}, () => rate(S().rates[s] ?? 0)))),
      h('div', { class: 'sum' }, h('dt', {}, 'Net'), h('dd', {}, () => rate(sim.net()))))),
  section('Build',
    h('p', { class: 'note', hidden: () => S().research.bots > 0 || S().research.solar > 0 }, 'Research mowing bots or solar panels to have something to build.'),
    ['mower', 'sower', 'ship', 'panel'].map((id) => row(
      () => {
        const { name, max } = BUILD[id], n = id in S().planets[0].bots ? planet()?.bots[id].length : S().built[id] // (bots stay where they are built)
        return max ? `${name}, ${n} of ${max}` : !n ? name : `${name}, ${n}${id === 'ship' ? '' : ' here'}`
      },
      () => BUILD[id].desc + runs(id), h('div', { hidden: () => sim.full(id) }, price(() => sim.buildCost(id))),
      button(() => (sim.full(id) ? 'Full' : 'Build'), () => sim.build(id), { disabled: () => sim.full(id) || !!(BUILD[id].here && S().travel) || !sim.has(sim.buildCost(id)) }), { hidden: () => !sim.open(BUILD[id].needs), 'data-row': id })),
    h('label', { class: 'crop', hidden: () => !planet()?.bots.sower.length }, 'Sowing bots sow',
      h('select', { onchange: (e) => { if (planet()) planet().crop = e.target.value || null }, value: () => planet()?.crop ?? '' },
        h('option', { value: '' }, 'nothing'), KEYS.map((k) => h('option', { value: k, hidden: () => !S().unlocked[k], disabled: () => !S().unlocked[k] }, SPECIES[k].name)))),
    h('label', { class: 'crop', hidden: () => !planet()?.bots.sower.length || !S().research.botfeed, title: 'One for each cell they sow, while there is some. Cells that still have some are skipped.' },
      h('span', {}, 'Sowing bots spread fertilizer', h('small', {}, () => `${num(S().fertilizer)} left`)),
      h('input', { type: 'checkbox', onchange: (e) => { if (planet()) planet().feeding = e.target.checked; refresh() }, checked: () => !!planet()?.feeding }))),
  fleet,
  section('Rare finds', h('ul', { class: 'finds' }, Object.entries(DROPS).map(([k, d]) => h('li', {}, h('span', {}, d.name, h('small', {}, d.hint)), h('b', {}, () => S().drops[k]))))),
  section('Log', (() => {
    const list = h('ol', { class: 'log' })
    watch(() => { const l = S().log; return `${l.length} ${l[l.length - 1]?.t}` }, () => list.replaceChildren(...S().log.slice(-40).reverse().map((l) => h('li', { class: l.key ? 'key' : '' }, h('time', {}, time(l.t)), l.text))))
    return list
  })()),
]

// a machine: its queue in numbered slots, worked through from the first, and under it the grass there is
function gives(m, k, n) {
  if (m === 'composter') return `${small(n / sim.compostUse())} fertilizer`
  if (m === 'furnace') return `${num(n * SPECIES[k].fuel * S().tune.fuel * (S().research.biofuel && S().el.C > 0 ? RULES.biofuel : 1))} energy`
  return Object.entries(SPECIES[k].el).map(([e, x]) => `${e} ${small(n * x * S().tune.extract)}`).join(', ')
}
function slot(m, i) {
  const b = () => S()[m][i], mark = h('span', { class: 'at' })
  watch(() => b()?.key ?? '', (k) => mark.replaceChildren(k ? icon(k, 30) : String(i + 1)))
  return h('li', { class: () => (b() ? (i ? '' : 'now') : 'empty'), style: () => `--done: ${i ? '0%' : share(b())}` }, mark,
    h('div', {}, h('h3', {}, () => (b() ? SPECIES[b().key].name : 'Free'), h('small', {}, () => (b() ? `${num(Math.ceil(b().n - b().done))} grass` : ''))),
      h('p', { hidden: () => !b() }, () => (b() ? `${gives(m, b().key, b().n - b().done)} to come` : ''))),
    h('span', { class: 'left' }, () => (!b() ? '' : !i && stalled(m) ? 'No energy' : clock(sim.secondsLeft(m, b())))),
    h('button', { type: 'button', class: 'x', hidden: () => !b(), 'aria-label': 'Take it out of the queue', title: 'Take it out; what is left goes back to the inventory', onclick: () => { sim.dequeue(m, i); refresh() } }, line('x', 15)))
}
const machine = (m, note) => [
  section(['Queue', h('span', { class: 'sum' }, () => (S()[m].length ? `done in ${clock(queued(m))}` : ''))], h('ol', { class: 'queue' }, Array.from({ length: RULES.queue }, (_, i) => slot(m, i))),
    h('p', { class: 'note' }, note)),
  section('Inventory',
    h('p', { class: 'note', hidden: () => KEYS.some((k) => S().grass[k] >= 1) }, 'No grass yet. Mow some and it is kept here.'),
    h('ul', { class: 'stock' }, KEYS.map((k) => h('li', { hidden: () => !(S().grass[k] >= 1 || S().found[k]) },
      icon(k, 30),
      h('div', {}, h('h3', {}, SPECIES[k].name, h('b', {}, () => num(S().grass[k]))), h('p', {}, () => `${gives(m, k, 1)} each`)),
      h('div', { class: 'group', role: 'group', 'aria-label': `Queue ${SPECIES[k].name}` }, [['+10', 10], ['+100', 100], ['All', Infinity]].map(([t, n]) =>
        button(t, () => sim.enqueue(m, k, n), { disabled: () => S().grass[k] < 1 || !sim.room(m, k), title: () => (sim.room(m, k) ? null : 'The queue is full') }))))))),
]
const furnace = machine('furnace', () => `Burns ${sim.furnaceRate().toFixed(0)} common grass a second, rarer grass slower${S().research.biofuel ? ', as biofuel while there is carbon' : ''}.`)
const extractor = [
  h('div', { hidden: () => S().built.extractor > 0 }, row('Extractor', 'Takes elements out of grass, for research and building.', price(() => sim.buildCost('extractor')),
    button('Build', () => sim.build('extractor'), { disabled: () => !sim.has(sim.buildCost('extractor')) }))),
  h('div', { hidden: () => !S().built.extractor }, machine('extractor', () => `Works through ${RULES.extractor} common grass a second, rarer grass slower, for ${RULES.extractorUse} energy each.`)),
]

const composter = [
  h('div', { hidden: () => S().built.composter > 0 }, row('Composter', 'Turns grass of any kind into fertilizer, which makes the ground it is spread on grow faster.', price(() => sim.buildCost('composter')),
    button('Build', () => sim.build('composter'), { disabled: () => !sim.has(sim.buildCost('composter')) }))),
  h('div', { hidden: () => !S().built.composter }, machine('composter', () => `Makes ${small(sim.composterRate())} fertilizer a second, from ${sim.compostUse()} grass each. You have ${num(S().fertilizer)}. Spread it with Sow.`)),
]

const studied = () => `--done: ${(100 * sim.researched()).toFixed(1)}%`
const research = [h('p', { class: 'note' }, 'One thing at a time, paid for at the start. It goes on while you mow and travel.'), ['Mechanics', 'Efficiencies', 'Conveyor ships'].map((group) => section(group, group === 'Conveyor ships' ? h('p', { class: 'note' }, () => able(S())) : [], Object.entries(RESEARCH).filter(([, r]) => r.group === group).map(([id, r]) => {
  const done = () => S().research[id] >= r.max, now = () => S().lab?.id === id
  return row(() => (r.max > 1 ? `${r.name}, ${S().research[id]} of ${r.max}` : r.name), r.desc,
    h('div', { hidden: done }, h('div', { hidden: now }, price(() => sim.researchCost(id))), h('p', { class: 'takes' }, () => (now() ? `${clock(sim.researchTime(id))} left` : done() ? '' : `Takes ${clock(sim.researchTime(id))}`))),
    button(() => (done() ? 'Done' : now() ? 'Researching' : sim.open(r.needs) ? 'Research' : `Needs ${(RESEARCH[sim.lacks(r.needs)] ?? BUILD[sim.lacks(r.needs)]).name.toLowerCase()}`), () => sim.research(id), { disabled: () => done() || !!S().lab || !sim.open(r.needs) || !sim.has(sim.researchCost(id)) }), { class: () => (done() ? 'row done' : now() ? 'row now' : 'row'), style: () => (now() ? studied() : ''), 'data-row': id })
})))]

const total = (o) => Object.values(o).reduce((a, b) => a + b, 0)
const planets = [
  h('p', { class: 'note' }, 'Planets you have left go on growing, and their bots go on working.'),
  PLANETS.map((pl, p) => {
    const here = () => S().at === p, P = () => S().planets[p]
    return row(() => `${p + 1}. ${pl.name}`, () => {
      const life = (more) => small(sim.lifeUse(S().planets.filter(Boolean).length + more))
      if (!P()) return S().planets[p - 1] || here() ? `Grows ${sim.natives[p].map((k) => SPECIES[k].name).join(', ')}. Life support then takes ${life(1)} energy a second, up from ${life(0)}.` : `Reached from ${PLANETS[p - 1].name}`
      const { bots, depot } = P()
      const things = [[bots.mower.length, 'mowing bot'], [bots.sower.length, 'sowing bot'], [S().ships.filter((s) => s.home === p).length, 'conveyor ship']].filter(([n]) => n).map(([n, t]) => `${n} ${t}${n > 1 ? 's' : ''}`)
      return `${sim.clock(p).phase}, ${sim.weather(p).name.toLowerCase()}. ${things.join(', ') || 'No bots'}.${here() ? '' : ` ${num(total(depot.grass))} grass waiting.`}`
    }, h('div', { hidden: () => here() || !(P() || S().planets[p - 1]) }, price(() => sim.travelCost(p))),
    button(() => (here() ? (S().travel ? 'In flight' : 'You are here') : P() ? 'Travel' : 'Land first time'), () => sim.travel(p), { disabled: () => !sim.reachable(p) || !sim.has(sim.travelCost(p)) }), { 'data-row': p })
  }),
]

function skip(s) { for (let i = 0; i < s * 10; i++) sim.step(0.1) }
const give = (kind, n) => { for (const k in S()[kind]) S()[kind][k] += n }
let sure = 0
const tuning = [
  section('Multipliers', h('p', { class: 'note' }, 'They act at once. Every other number is in src/data.js.'),
    Object.entries(TUNE).map(([k, t]) => h('label', { class: 'slider' }, h('span', {}, t.name),
      h('input', { type: 'range', min: '0.1', max: '5', step: '0.1', value: () => String(S().tune[k]), oninput: (e) => { S().tune[k] = +e.target.value; refresh() } }), h('output', {}, () => `${S().tune[k].toFixed(1)}×`))),
    button('Back to 1×', () => { for (const [k, t] of Object.entries(TUNE)) S().tune[k] = t.v })),
  section('Shortcuts', h('div', { class: 'wrap' },
    button('Skip 1 minute', () => skip(60)), button('Skip 10 minutes', () => skip(600)),
    button('+1k energy', () => (S().energy += 1e3)), button('+100k energy', () => (S().energy += 1e5)),
    button('+100 of each element', () => give('el', 100)), button('+5 of each find', () => give('drops', 5)), button('+100 fertilizer', () => (S().fertilizer += 100)),
    button('+100 of each seed', () => { give('seeds', 100); for (const k of KEYS) S().found[k] = true }))),
  section('Run', button(() => (sure > performance.now() ? 'Press again to start over' : 'Start over'), () => {
    if (sure < performance.now()) { sure = performance.now() + 3000; return }
    sure = 0
    const tune = { ...S().tune }
    sim = createSim({ seed: Date.now() })
    Object.assign(sim.S.tune, tune)
    sowOn = false
    save()
  }), h('p', { class: 'note' }, 'The run is saved in this browser. Starting over keeps the multipliers.')),
]

const left = (t, s = Math.ceil(t)) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` // (short, for the tab)
const TABS = { Furnace: furnace, Extractor: extractor, Composter: composter, Ship: ship, Research: research, Planets: planets, Tuning: tuning }
const tabs = h('aside', {},
  h('nav', { role: 'tablist' }, Object.keys(TABS).map((t) => h('button', { type: 'button', role: 'tab', id: `tab-${t}`, 'aria-controls': `panel-${t}`, 'aria-selected': () => String(tab === t), style: () => (t === 'Research' ? studied() : t === 'Composter' ? `--done: ${share(S().composter[0])}` : ''), onclick: () => { tab = t; refresh(); if (t === 'Ship') reveal(hangar.el) } }, t, () => (t === 'Research' && S().lab ? `, ${left(sim.researchTime(S().lab.id))}` : '')))),
  Object.entries(TABS).map(([t, kids]) => h('div', { class: 'panel', role: 'tabpanel', id: `panel-${t}`, 'aria-labelledby': `tab-${t}`, hidden: () => tab !== t }, kids)))

// the ship drops down over the field while its tab is open. Its parts lead to the row where each is built or upgraded
const reveal = (el) => { if (innerWidth <= 900) el.scrollIntoView({ block: 'nearest' }) } // (in a narrow window it can be out of sight)
function go(to, id) {
  tab = to
  refresh()
  const row = id === undefined ? null : document.querySelector(`#panel-${to} [data-row="${id}"]`)
  if (!row) return innerWidth <= 900 && tabs.scrollIntoView({ block: 'start' })
  row.scrollIntoView({ block: 'center' })
  row.animate([{ background: '#7a4126' }, { background: 'transparent' }], 1400)
  ;[...row.querySelectorAll('button, select')].concat(row).find((el) => el.checkVisibility()).focus({ preventScroll: true })
}
const hangar = createShipView({ sim: () => sim, open: () => tab === 'Ship', paused: () => paused, go })
live.push(hangar.refresh)

document.getElementById('app').append(header, h('main', {}, seeds, h('div', { class: 'stage' }, hangar.el, box), h('p', { class: 'cell' }, () => cell())), tabs)

// ---- keys, clock and saving -------------------------------------------------------------------------------
addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest('input, select')) return
  const key = e.key.toLowerCase()
  if (key === 'm') setSow(false)
  else if (key === 's') { if (!sowHeld) { sowHeld = true; refresh() } }
  else if (key === ' ' && !e.target.closest('button')) { e.preventDefault(); paused = !paused; refresh() }
  else if ('1234'.includes(key)) setSpeed([1, 4, 16, 60][key - 1])
})
// (S sows for as long as it is held, as in paint)
const letGo = () => { if (sowHeld) { sowHeld = false; refresh() } }
addEventListener('keyup', (e) => { if (e.key.toLowerCase() === 's') letGo() })
addEventListener('blur', letGo)
function refresh() { for (const f of live) f() }
function save() { try { localStorage.setItem(SAVE, sim.pack()) } catch (e) { console.warn('The run could not be saved.', e) } }
setInterval(save, 5000)
addEventListener('pagehide', save)

let last = performance.now(), owed = 0, shown = 0
function frame(now) {
  owed += paused ? 0 : (Math.min(now - last, 250) / 1000) * speed
  last = now
  for (; owed >= 0.1; owed -= 0.1) sim.step(0.1)
  field.draw(now)
  if (now - shown > 120) { shown = now; refresh() }
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
if (import.meta.env?.DEV) window.mech = { get sim() { return sim } }
