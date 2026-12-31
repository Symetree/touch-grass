// The page: the header, the windows over the field, the field, and the tabs beside them. It only shows what sim.js holds and calls its actions.
import '@fontsource-variable/inter-tight'
import './style.css'
import { createField } from './field.js'
import { windows, drawWindows } from './windows.js'
import { build } from './build.js'
import { utilities, mates } from './utilities.js'
import { conveyors } from './conveyors.js'
import { research, lab, pick, studied } from './research.js'
import { player, playing } from './player.js'
import { hand, hear, keys, lights, menuSong, music, sound } from './audio.js'
import { createMenu } from './menu.js'
import { num, small, rate, clock, total, many } from './format.js'
import { icon, feedIcon } from './glyphs.js'
import { line } from './icons.js'
import { SHIP } from './routes.js'
import { KEYS, SPECIES, RARITY, ELEMENTS, PLANETS, GROWS, DROPS, RESEARCH, BUILD, BASE, TUNE, RULES } from './data.js'
import { game, S, shown, base, stocked, page, refresh, always, save, startOver, h, watch, button, section, row, price, ledger, seen } from './page.js'

let sowOn = false, sowHeld = false, speed = 1
const sowing = () => sowOn || sowHeld, tool = () => (sowing() ? 'sow' : 'mow'), sim = () => game.sim
const time = (t) => `${Math.floor(t / 3600)}:${String(Math.floor(t / 60) % 60).padStart(2, '0')}:${String(Math.floor(t) % 60).padStart(2, '0')}`

// ---- the bar on top: the tools, the planet, the clock, the energy, and what the two machines are doing -----------------
const setSow = (on) => { sowOn = on; refresh() }
const setSpeed = (x) => { speed = x; game.paused = false; refresh() }
const MACHINES = { furnace: 'Furnace', extractor: 'Extractor' }
const share = (b) => (b ? `${((100 * b.done) / b.n).toFixed(1)}%` : '0%')
const stalled = (m) => m === 'extractor' && S().extractor.length > 0 && S().energy < 0.05 && !S().dev
// (data-act and data-sp: which sound a button has, ../../paint/src/uisounds.js)
const header = h('header', { class: 'plate' },
  h('div', { class: 'tools', role: 'group', 'aria-label': 'Tool' },
    h('button', { type: 'button', title: 'Mow by dragging over the field (M)', 'data-act': 'mow', 'aria-pressed': () => String(!sowing()), onclick: () => setSow(false) }, line('scissors', 26), 'Mow'),
    h('button', { type: 'button', title: 'Sow by dragging over the field (hold S)', 'data-act': 'sow', class: () => (sowing() ? 'on' : ''), 'aria-pressed': () => String(sowing()), 'aria-expanded': () => String(sowing()), onclick: () => setSow(!sowOn) }, line('sprout', 26), 'Sow')),
  h('div', { class: 'where' },
    h('div', {}, h('h1', {}, () => PLANETS[S().at].name),
      h('p', {}, () => (S().travel ? `In flight, landing in ${clock(S().travel.left)}` : `${sim().clock(S().at).phase}, ${sim().weather(S().at).name.toLowerCase()}`))),
    h('button', { type: 'button', class: 'dev', hidden: () => !S().dev, title: 'Everything is free and done at once. Switch it off in the Tuning tab', onclick: () => game.go('Tuning', 'dev') }, 'Dev mode'),
    playing,
    h('span', { class: 'badge', title: 'Planet number' }, () => S().at + 1)),
  h('div', { class: 'time' },
    h('div', { class: 'group', role: 'group', 'aria-label': 'Speed' },
      h('button', { type: 'button', title: 'Pause (space)', 'aria-label': 'Pause', 'data-act': 'play', 'data-icon': () => String(!game.paused), 'aria-pressed': () => String(game.paused), onclick: () => { game.paused = !game.paused; refresh() } }, line('pause', 15)),
      [1, 4, 16, 60].map((x, i) => button(`${x}×`, () => setSpeed(x), { 'aria-pressed': () => String(!game.paused && speed === x), title: `Speed (${i + 1})`, 'data-act': 'speed' }))),
    h('p', {}, () => `${game.paused ? 'Paused at' : 'Run time'} ${time(S().t)}`)),
  h('div', { class: 'energy' }, h('b', {}, () => stocked(S().energy)), h('span', {}, () => (S().energy < 0.05 && !S().dev ? 'No energy, machines wait' : `energy, ${rate(sim().net())} a second`))),
  h('div', { class: 'strip' }, Object.entries(ELEMENTS).map(([k, e]) => h('span', { title: `${e.name}, ${e.kind}` }, h('b', {}, k), ' ', () => num(S().el[k]))),
    h('span', { hidden: () => !S().built.composter && S().fertilizer < 1 }, h('b', {}, 'Fertilizer'), ' ', () => stocked(S().fertilizer))),
  Object.entries(MACHINES).map(([m, name]) => h('button', { type: 'button', class: 'mini', title: `Open the ${name.toLowerCase()} on your ship`, style: () => `--done: ${share(S()[m][0])}`, onclick: () => game.go(name) },
    h('span', {}, name), h('span', {}, () => (m === 'extractor' && !S().built.extractor ? 'Not built' : stalled(m) ? 'No energy' : S()[m].length ? clock(sim().busy(m)) : 'Empty')))),
)

// ---- the field, and under it the grasses to sow while you do, or what you point at -------------------------------------------------
const box = h('div', { class: 'box' }, h('div', { class: 'flight', hidden: () => !S().travel, style: () => (S().travel ? `--done: ${(100 * (1 - S().travel.left / S().travel.time)).toFixed(1)}%` : '') },
  h('h2', {}, () => (S().travel ? `On the way to ${PLANETS[S().at].name}` : '')), h('p', {}, () => (S().travel ? `Landing in ${clock(S().travel.left)}` : ''))))
const field = createField(box, sim, tool, hand)
const ripeFor = (k) => S().unlocked[k] || sim().has(sim().unlockCost(k))
const seeds = h('div', { class: 'seeds', role: 'group', 'aria-label': 'What to sow', hidden: () => !sowing() },
  h('button', {
    type: 'button', hidden: () => !S().built.composter && S().fertilizer < 1, 'aria-label': 'Fertilizer', 'data-sp': 'fertilizer', 'aria-pressed': () => String(S().armed === 'fertilizer'),
    title: () => `Fertilizer. One for each cell, which then grows ${sim().feedPower()} times as fast for ${sim().feeds()} growths`,
    onclick: () => { S().armed = 'fertilizer'; sowOn = true; refresh() },
  }, feedIcon(22), h('span', {}, () => stocked(S().fertilizer))),
  KEYS.map((k) => {
    const sp = SPECIES[k], home = sp.home && PLANETS.filter((_, p) => GROWS[p].includes(k)).map((pl) => pl.name).join(', ')
    return h('button', {
      type: 'button', hidden: () => !seen(k), disabled: () => !ripeFor(k), 'aria-label': sp.name, 'data-sp': k, 'aria-pressed': () => String(!!S().unlocked[k] && S().armed === k),
      title: () => `${sp.name}. ${RARITY[sp.rarity]}${home ? `, at home on ${home}` : ''}${S().unlocked[k] ? '' : `. Unlocking takes ${sim().unlockCost(k).seeds[k]} of its seed`}`,
      onclick: () => { if (S().unlocked[k] || sim().unlock(k)) { S().armed = k; sowOn = true } refresh() },
    }, icon(k, 22), h('span', {}, () => (S().unlocked[k] ? stocked(S().seeds[k]) : ripeFor(k) ? 'Unlock' : `${num(S().seeds[k])}/${sim().unlockCost(k).seeds[k]}`)))
  }))
const cell = () => {
  const i = field.over(), P = S().planets[S().at]
  if (S().travel) return 'You can mow and sow again once you have landed.'
  if (i < 0 || !P) {
    if (!sowing()) return 'Drag over the field to mow. The ground stays bare until you sow it; every cut gives a seed back for that.'
    if (S().armed === 'fertilizer') return `Spreading fertilizer. A cell grows ${sim().feedPower()} times as fast for its next ${sim().feeds()} growths`
    return S().unlocked[S().armed] ? `Drag over bare ground to sow ${SPECIES[S().armed].name}` : 'Unlock a grass with its own seed, which comes from mowing it'
  }
  const key = KEYS[P.sp[i]], sp = SPECIES[key], g = P.g[i], fed = P.fed[i], left = (1 - g) / (sim().growth(key, S().at) * sim().weather(S().at).grow * (fed ? sim().feedPower() : 1))
  const feeds = fed ? `, fertilized for ${fed} more growth${fed > 1 ? 's' : ''}` : ''
  if (g < 0) return `Bare ground${feeds}. Nothing grows here until it is sown`
  return `${sp.name}, ${g >= 1 ? 'full-grown' : `${Math.floor(g * 100)}% grown, ${Math.ceil(left)} s left`}${sp.home && !GROWS[S().at].includes(key) ? ', slow away from home' : ''}${feeds}`
}

// ---- tabs for what is on your ship. (build.js, utilities.js and conveyors.js have those for building, planets and conveyor ships) -----
const ship = [
  section('Energy a second', ledger(['Furnace', 'Biofuel', 'Solar panels', 'Sun catchers', 'Life support', 'Bots', 'Extractor', 'Conveyor ships', 'Energy shipped'], () => S().rates)),
  h('section', { hidden: () => !sim().open(BUILD.crew.needs), 'data-row': 'crew' }, h('h2', {}, () => `Utility bots, ${S().bots.utility.length} of ${BUILD.crew.max}`),
    h('div', { hidden: () => S().bots.utility.length > 0 }, h('p', { class: 'note' }, 'None on your ship yet. They keep its machines going, and see to the conveyor ships that dock there. Without them that is up to you.'), button('Build one', () => game.go('Build', 'crew'))), mates(() => SHIP, S)),
  section('Rare finds', h('ul', { class: 'finds' }, Object.entries(DROPS).map(([k, d]) => h('li', {}, h('span', {}, d.name, h('small', {}, d.hint)), h('b', {}, () => num(S().drops[k])))))),
  section('Log', (() => {
    const list = h('ol', { class: 'log' })
    watch(() => { const l = S().log; return `${l.length} ${l[l.length - 1]?.t}` }, () => list.replaceChildren(...S().log.slice(-40).reverse().map((l) => h('li', { class: l.key ? 'key' : '' }, h('time', {}, time(l.t)), l.text))))
    return list
  })()),
]

// a machine: its queue in numbered slots, worked through from the first, and under it the grass there is
function gives(m, k, n) {
  if (m === 'composter') return `${small(n / sim().compostUse())} fertilizer`
  if (m === 'furnace') return `${num(n * sim().heatOf(k))} energy`
  return Object.entries(SPECIES[k].el).map(([e, x]) => `${e} ${small(n * x * sim().fine())}`).join(', ')
}
function slot(m, i) {
  const b = () => S()[m][i], mark = h('span', { class: 'at' })
  watch(() => b()?.key ?? '', (k) => mark.replaceChildren(k ? icon(k, 30) : String(i + 1)))
  return h('li', { class: () => (b() ? (i ? '' : 'now') : 'empty'), style: () => `--done: ${i ? '0%' : share(b())}` }, mark,
    h('div', {}, h('h3', {}, () => (b() ? SPECIES[b().key].name : 'Free'), h('small', {}, () => (b() ? `${num(Math.ceil(b().n - b().done))} grass` : ''))),
      h('p', { hidden: () => !b() }, () => (b() ? `${gives(m, b().key, b().n - b().done)} to come` : ''))),
    h('span', { class: 'left' }, () => (!b() ? '' : !i && stalled(m) ? 'No energy' : clock(sim().secondsLeft(m, b())))),
    h('button', { type: 'button', class: 'x', hidden: () => !b(), 'aria-label': 'Take it out of the queue', title: 'Take it out; what is left goes back to the inventory', onclick: () => { sim().dequeue(m, i); refresh() } }, line('x', 15)))
}
const machine = (m, note) => [
  section(['Queue', h('span', { class: 'sum' }, () => (S()[m].length ? `done in ${clock(sim().busy(m))}` : ''))], h('ol', { class: 'queue' }, Array.from({ length: RULES.queue }, (_, i) => slot(m, i))),
    h('p', { class: 'note' }, note)),
  section('On your ship',
    h('p', { class: 'note', hidden: () => KEYS.some((k) => S().grass[k] >= 1) }, 'No grass yet. Mow some, or load it from a planet\'s store in the Utilities window.'),
    h('ul', { class: 'stock' }, KEYS.map((k) => h('li', { hidden: () => !(S().grass[k] >= 1 || S().found[k]) },
      icon(k, 30),
      h('div', {}, h('h3', {}, SPECIES[k].name, h('b', {}, () => num(S().grass[k]))), h('p', {}, () => `${gives(m, k, 1)} each`)),
      h('div', { class: 'group', role: 'group', 'aria-label': `Queue ${SPECIES[k].name}` }, [['+10', 10], ['+100', 100], ['All', Infinity]].map(([t, n]) =>
        button(t, () => sim().enqueue(m, k, n), { disabled: () => S().grass[k] < 1 || !sim().fits(m, k), title: () => (sim().fits(m, k) ? null : 'The queue is full') }))))))),
]
const furnace = machine('furnace', () => `Burns ${sim().furnaceRate().toFixed(0)} common grass a second, rarer grass slower${S().research.biofuel ? ', as biofuel while there is carbon' : ''}.`)
const first = (id, desc) => h('div', { hidden: () => S().built[id] > 0 }, h('p', { class: 'note' }, desc), button('Build it', () => game.go('Build', `own-${id}`)))
const extractor = [
  first('extractor', 'Not built yet. An extractor takes elements out of grass, for research and building.'),
  h('div', { hidden: () => !S().built.extractor }, machine('extractor', () => `Works through ${small(sim().extractorRate())} common grass a second, rarer grass slower, for ${small(sim().extractorUse())} energy each.`)),
]
const composter = [
  first('composter', 'Not built yet. A composter turns grass of any kind into fertilizer, which makes the ground it is spread on grow faster.'),
  h('div', { hidden: () => !S().built.composter }, machine('composter', () => `Makes ${small(sim().composterRate() / sim().compostUse())} fertilizer a second, from ${sim().compostUse()} grass each. You have ${num(S().fertilizer)}. Spread it with Sow.`)),
]

const planets = [
  h('p', { class: 'note' }, 'Planets you have left go on growing, and their bots and machines go on working, on their own energy.'),
  PLANETS.map((pl, p) => {
    const here = () => S().at === p, P = () => S().planets[p], near = () => S().dev || P() || S().planets[p - 1] // (whether you can fly there)
    return row(() => `${p + 1}. ${pl.name}`, () => {
      const life = (more) => small(sim().lifeUse(S().planets.filter(Boolean).length + more))
      if (!P()) return near() || here() ? `Grows ${sim().natives[p].map((k) => SPECIES[k].name).join(', ')}. Life support then takes ${life(1)} energy a second, up from ${life(0)}.` : `Reached from ${PLANETS[p - 1].name}`
      const { bots, built } = P(), things = [...['mower', 'sower', 'utility'].map((k) => [bots[k].length, BUILD[k].name.toLowerCase()]), ...Object.keys(BASE).map((k) => [built[k], BASE[k].name.toLowerCase()])].filter(([n]) => n).map(([n, t]) => many(n, t))
      return `${sim().clock(p).phase}, ${sim().weather(p).name.toLowerCase()}. ${things.join(', ') || 'Nothing built'}. ${num(P().energy)} of ${num(sim().capacity(p))} energy and ${num(total(P().grass))} grass in its store.`
    }, h('div', { hidden: () => here() || !near() }, price(() => sim().travelCost(p)), h('p', { class: 'takes' }, () => (S().dev ? 'You are there at once' : `${clock(sim().tripTime(p))} to fly there`))),
    button(() => (here() ? (S().travel ? 'In flight' : 'You are here') : P() ? 'Travel' : 'Land first time'), () => { if (sim().travel(p)) game.planet = null /* (the Utilities window comes along) */ }, { disabled: () => !sim().reachable(p) || !sim().has(sim().travelCost(p)) }), { 'data-row': p })
  }),
]

function skip(s) { for (let i = 0; i < s * 10; i++) sim().step(0.1) }
const give = (kind, n, o = S()) => { for (const k in o[kind]) o[kind][k] += n }
let sure = 0
const tuning = [
  section('Dev mode',
    h('label', { class: 'crop', 'data-row': 'dev' }, h('span', {}, 'Everything free, and done at once'), h('input', { type: 'checkbox', checked: () => S().dev, onchange: (e) => { sim().dev(e.target.checked); refresh() } })),
    h('p', { class: 'note' }, 'For trying things out on this run: research and your own flights take no time, you can land on any planet, all grasses are unlocked, and energy, seed and fertilizer are not used up. What you get this way stays when you switch it off.'),
    button('Research everything', () => sim().learnAll(), { hidden: () => !S().dev, disabled: () => Object.keys(RESEARCH).every((id) => S().research[id] >= RESEARCH[id].max) })),
  section('Multipliers', h('p', { class: 'note' }, 'They act at once. Every other number is in src/data.js.'),
    Object.entries(TUNE).map(([k, t]) => h('label', { class: 'slider' }, h('span', {}, t.name),
      h('input', { type: 'range', min: '0.1', max: '5', step: '0.1', value: () => String(S().tune[k]), oninput: (e) => { S().tune[k] = +e.target.value; refresh() } }), h('output', {}, () => `${S().tune[k].toFixed(1)}×`))),
    button('Back to 1×', () => { for (const [k, t] of Object.entries(TUNE)) S().tune[k] = t.v })),
  section('Shortcuts', h('div', { class: 'wrap' },
    button('Skip 1 minute', () => skip(60)), button('Skip 10 minutes', () => skip(600)),
    button('+1k energy', () => (S().energy += 1e3)), button('+100k energy', () => (S().energy += 1e5)),
    button('+100 of each element', () => give('el', 100)), button('+5 of each find', () => give('drops', 5)), button('+100 fertilizer', () => (S().fertilizer += 100)),
    button('+100 of each seed', () => { give('seeds', 100); for (const k of KEYS) S().found[k] = true }),
    button(() => `Fill the energy store on ${PLANETS[shown()].name}`, () => { if (base()) base().energy = sim().capacity(shown()) }, { disabled: () => !base() }),
    button(() => `+1k ${SPECIES.wild.name} in the store there`, () => { if (base()) base().grass.wild += 1000 }, { disabled: () => !base() }))),
  section('Run', button(() => (sure > performance.now() ? 'Press again to start over' : 'Start over'), () => {
    if (sure < performance.now()) { sure = performance.now() + 3000; return }
    sure = 0
    sowOn = false
    startOver()
  }), h('p', { class: 'note' }, 'The run is saved in this browser. Starting over keeps the multipliers.')),
]

const left = (t, s = Math.ceil(t)) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` // (short, for the tab)
const TABS = { Build: build, Furnace: furnace, Extractor: extractor, Composter: composter, Ship: ship, Utilities: utilities, Conveyors: conveyors, Research: research, Planets: planets, Tuning: tuning, Sound: player }
const tabs = h('aside', {},
  h('nav', {}, h('div', { role: 'tablist' }, Object.keys(TABS).map((t) => h('button', { type: 'button', role: 'tab', id: `tab-${t}`, 'aria-controls': `panel-${t}`, 'aria-selected': () => String(game.tab === t), style: () => (t === 'Research' ? studied() : t === 'Composter' ? `--done: ${share(S().composter[0])}` : ''), onclick: () => game.go(t) }, t, t === 'Research' ? h('small', { hidden: () => !S().lab }, () => (S().lab ? left(sim().researchTime(S().lab.id)) : '')) : null))), h('button', { type: 'button', title: 'Back to the main menu. The run waits until you start again', onclick: () => toMenu() }, 'Menu')),
  Object.entries(TABS).map(([t, kids]) => h('div', { class: 'panel', role: 'tabpanel', id: `panel-${t}`, 'aria-labelledby': `tab-${t}`, hidden: () => game.tab !== t }, kids)))

// opens a tab, and shows one of its rows: where the thing pointed at is built or upgraded
game.go = (to, id) => {
  if (to !== game.tab) Object.assign(game, { was: game.tab, tab: to })
  if (to === 'Research' && id) pick(id)
  refresh()
  const row = id === undefined ? null : document.querySelector(`${to === 'Research' ? '.lab' : `#panel-${to}`} [data-row="${id}"]`)
  if (!row?.checkVisibility()) return innerWidth <= 1000 && tabs.scrollIntoView({ block: 'start' })
  row.scrollIntoView({ block: row.offsetHeight > 400 ? 'start' : 'center' })
  row.animate([{ background: '#7a4126', offset: 0 }], 1400)
  ;[...row.querySelectorAll('button, select')].concat(row).find((el) => el.checkVisibility())?.focus({ preventScroll: true })
}

game.close = () => { game.go(game.was); document.getElementById(`tab-${game.tab}`).focus({ preventScroll: true }) }

const app = document.getElementById('app')
app.append(header, h('main', {}, h('div', { class: 'stage' }, windows, box), h('div', { class: 'foot' }, seeds, h('p', { class: 'cell' }, cell))), tabs, lab)
always(drawWindows)

// the main menu, which the page begins with. The run waits while it is open
const menu = (game.menu = createMenu(sim, () => { app.inert = false; menuSong(false); refresh() }))
document.body.append(menu.el)
function toMenu() {
  save()
  letGo()
  app.inert = true
  menuSong(true)
  menu.show()
}

// ---- keys, clock and saving -------------------------------------------------------------------------------
addEventListener('keydown', (e) => {
  if (menu.open || e.ctrlKey || e.metaKey || e.altKey || e.target.closest('input, select')) return
  const key = e.key.toLowerCase(), sounds = (act, i = 0) => keys.press(header.querySelectorAll(`[data-act="${act}"]`)[i])
  if (key === 'm') { setSow(false); sounds('mow') }
  else if (key === 's') { if (!sowHeld) { sowHeld = true; refresh(); sounds('sow') } }
  else if (key === ' ' && !e.target.closest('button')) { e.preventDefault(); game.paused = !game.paused; refresh(); sounds('play') }
  else if (key === 'escape' && game.tab === 'Research') { game.close(); keys.play('click') }
  else if (key === 'arrowleft' || key === 'arrowright') { page(key === 'arrowleft' ? -1 : 1); keys.play('click') }
  else if ('1234'.includes(key)) { setSpeed([1, 4, 16, 60][key - 1]); sounds('speed', key - 1) }
})
// (S sows for as long as it is held, as in paint)
const letGo = () => { if (sowHeld) { sowHeld = false; refresh() } }
addEventListener('keyup', (e) => { if (e.key.toLowerCase() === 's') letGo() })
addEventListener('blur', letGo)
setInterval(save, 5000)
addEventListener('pagehide', save)

let last = performance.now(), owed = 0, drawn = 0
function frame(now) {
  requestAnimationFrame(frame) // (first, so that the run goes on whatever fails below)
  const dt = Math.min(now - last, 250) / 1000
  last = now
  if (menu.seen) menu.draw(now, lights())
  hear(dt, sim(), menu.open, game.paused ? 0 : speed, field.moving(dt))
  if (menu.open) return
  owed += game.paused ? 0 : dt * speed
  for (; owed >= 0.1; owed -= 0.1) sim().step(0.1)
  field.draw(now, owed / 0.1)
  if (now - drawn > 120) { drawn = now; refresh() }
}
toMenu()
requestAnimationFrame(frame)
if (import.meta.env?.DEV) window.mech = { get sim() { return game.sim }, game, refresh, music, sound }
