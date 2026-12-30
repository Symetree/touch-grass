// The Build tab: all that can be built, in one place. What goes on your ship, the bots and buildings of the planet that the Utilities window
// shows, and conveyor ships. What each of them does once it is there is set in its own tab.
import { PLANETS, BUILD, BASE, SHIPS, RESEARCH } from './data.js'
import { num, small } from './format.js'
import { figures } from './map.js'
import { look } from './conveyors.js'
import { game, S, shown, show, base, onIt, h, button, section, row, price } from './page.js'

const sim = () => game.sim
const known = (o) => sim().open(o.needs) // (whether what building it takes has been researched)
const uses = () => `Takes ${small(sim().botUse())} energy a second from its battery, and charges that in its pod.` // (every bot does)

// ---- on your ship -------------------------------------------------------------------------------------------------------------
const own = (id, desc) => row(BUILD[id].name, desc, price(() => sim().buildCost(id)), button('Build', () => sim().build(id), { disabled: () => !sim().has(sim().buildCost(id)) }), { hidden: () => S().built[id] > 0, 'data-row': `own-${id}` })
const ship = section('On your ship',
  own('extractor', 'Takes elements out of grass, for research and building.'),
  own('composter', 'Turns grass of any kind into fertilizer, which makes the ground it is spread on grow faster.'),
  row(() => `${BUILD.panel.name}s, ${S().built.panel} of ${BUILD.panel.max}`, BUILD.panel.desc, h('div', { hidden: () => sim().full('panel') }, price(() => sim().buildCost('panel'))),
    button(() => (sim().full('panel') ? 'Full' : 'Build'), () => sim().build('panel'), { disabled: () => sim().full('panel') || !sim().has(sim().buildCost('panel')) }), { hidden: () => !known(BUILD.panel), 'data-row': 'panel' }),
  row(() => `${BUILD.crew.name}, ${S().built.crew} of ${BUILD.crew.max}`, () => `${BUILD.crew.desc} ${uses()}`, h('div', { hidden: () => sim().full('crew') }, price(() => sim().buildCost('crew'))),
    button(() => (sim().full('crew') ? 'Full' : 'Build'), () => sim().build('crew'), { disabled: () => sim().full('crew') || !sim().has(sim().buildCost('crew')) }), { hidden: () => !known(BUILD.crew), 'data-row': 'crew' }),
  h('p', { class: 'note', hidden: () => known(BUILD.panel) || !S().built.extractor || !S().built.composter }, `Research ${RESEARCH.solar.name.toLowerCase()} to have more to build here.`))

// ---- on the planet shown: building there takes being there --------------------------------------------------------------------------
const away = () => (onIt() ? null : 'Fly here first'), there = () => PLANETS[shown()].name
const bot = (id) => row(() => `${BUILD[id].name}, ${base()?.bots[id].length ?? 0}`, () => `${BUILD[id].desc} ${uses()}`, price(() => sim().buildCost(id)),
  button('Build', () => sim().build(id), { title: away, disabled: () => !onIt() || !sim().has(sim().buildCost(id)) }), { hidden: () => !known(BUILD[id]) && !base()?.bots[id].length, 'data-row': id })
const full = (id) => !!base() && sim().baseFull(id, shown())
// how much there is room for on the planet by now, for what adds to that
const ROOMS = { store: ['grass', 'grass and element'], seedbank: ['seeds', 'seed'], silo: ['energy'] }
function room(id) {
  const [kind, each] = ROOMS[id] ?? [], most = kind && base() ? sim().limit(shown(), kind) : 0
  return !most ? '' : most === Infinity ? ' There is no limit here any more.' : ` Now there is room for ${num(most)} ${each ? `of each ${each}` : 'energy'} here.`
}
const building = (id) => row(() => (BASE[id].max > 1 ? `${BASE[id].name}, ${base()?.built[id] ?? 0} of ${BASE[id].max}` : BASE[id].name), () => BASE[id].desc + room(id),
  h('div', { hidden: () => full(id) }, price(() => sim().baseCost(id, shown()))),
  button(() => (full(id) ? (BASE[id].max > 1 ? 'Full' : 'Built') : 'Build'), () => sim().settle(id), { title: away, disabled: () => !onIt() || full(id) || !sim().has(sim().baseCost(id)) }), { hidden: () => !known(BASE[id]) && !base()?.built[id], 'data-row': id })
const planet = section(() => `On ${there()}`,
  h('div', { hidden: onIt }, h('p', { class: 'note' }, () => (S().at === shown() ? 'You can build here once you have landed.' : `You are on ${PLANETS[S().at].name}. To build here, fly here first.`)),
    h('div', { class: 'wrap', hidden: () => S().at === shown() }, button(() => `Show ${PLANETS[S().at].name}`, () => show(S().at)), button(() => (base() ? 'Fly here' : 'To the planets'), () => game.go('Planets', shown())))),
  h('div', { hidden: () => !base() },
    h('h3', { class: 'shelf' }, 'Bots'),
    h('p', { class: 'note', hidden: () => S().research.bots > 0 }, 'Research mowing bots to have something to build here.'),
    Object.keys(BUILD).filter((id) => BUILD[id].here).map(bot),
    h('h3', { class: 'shelf' }, 'Buildings'),
    h('p', { class: 'note' }, () => (Object.values(BASE).some(known) ? 'They use what is in the store here, and stay on this planet.' : `Research ${RESEARCH.furnaces.name.toLowerCase()} to have something to build here${S().research.bots ? '' : '. That takes mowing bots first'}.`)),
    Object.keys(BASE).map(building)))

// ---- conveyor ships, with what each kind can do by now --------------------------------------------------------------------------
const packed = () => !S().travel && sim().slip() === undefined // (a new one needs a dock)
const kind = (id) => row([look(() => id), () => `${BUILD[id].name}${S().built[id] ? `, ${S().built[id]}` : ''}`], BUILD[id].desc,
  [h('dl', { class: 'figures' }, figures(S(), id).map(([name], i) => h('div', {}, h('dt', {}, name), h('dd', {}, () => figures(S(), id)[i][1])))), price(() => sim().buildCost(id))],
  button('Build', () => sim().build(id), { title: () => (S().travel ? 'Once you have landed' : packed() ? 'There is no free dock for it' : null), disabled: () => !!S().travel || packed() || !sim().has(sim().buildCost(id)) }), { hidden: () => !known(BUILD[id]), 'data-row': id })
const missing = () => ['conveyor', 'blitzes', 'tankers', 'sailers'].filter((id) => !S().research[id])
const ships = section('Conveyor ships',
  h('p', { class: 'note', hidden: () => !missing().length }, () => (missing().length === 4 ? `Research ${S().research.ports ? '' : `${RESEARCH.ports.name.toLowerCase()} and then `}conveyor ships to have something to build here.` : `There is more to research: ${missing().map((id) => RESEARCH[id].name.toLowerCase()).join(', ')}.`)),
  h('p', { class: 'note', hidden: () => !known(BUILD.ship) || !packed() }, () => `A new ship needs a free dock where you are, and all are taken: ${S().planets[S().at]?.built.port ? `the ports on ${PLANETS[S().at].name} and ` : ''}the berths of your ship. Build a docking port, or wait until a ship has left.`),
  Object.keys(SHIPS).map(kind))

export const build = [ship, planet, ships]
