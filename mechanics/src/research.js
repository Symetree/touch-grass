// Research: the large window that opens with its tab, with the tree of all there is to research (tree.js), and in the tab what is picked there, with what it costs.
import { RESEARCH, BUILD, BASE } from './data.js'
import { TREE, HEADS, LINKS, needs, also, node } from './tree.js'
import { clock, first } from './format.js'
import { line as icon } from './icons.js'
import { game, S, refresh, h, button, price } from './page.js'

const sim = () => game.sim
// (the extractor and the composter are in the tree for what needs them, but they are built, not researched)
const thing = (id) => RESEARCH[id] ?? BUILD[id], cost = (id) => (RESEARCH[id] ? sim().researchCost(id) : sim().buildCost(id))
const level = (id) => S().research[id] ?? S().built[id], done = (id) => level(id) >= thing(id).max, now = (id) => S().lab?.id === id
const state = (id) => (done(id) ? 'done' : now(id) ? 'busy' : !sim().open(thing(id).needs) ? 'shut' : sim().has(cost(id)) ? 'ready' : 'open')
const SAYS = {
  done: (id) => (RESEARCH[id] ? 'done' : 'built'), busy: () => 'being researched', shut: (id) => `needs ${thing(sim().lacks(thing(id).needs)).name.toLowerCase()}`,
  ready: () => 'you have enough for it', open: () => 'costs more than you have',
}
const says = (id) => SAYS[state(id)](id)
export const studied = () => `--done: ${(100 * sim().researched()).toFixed(1)}%`

let picked = S().lab?.id ?? (TREE.find((n) => state(n.id) === 'ready') ?? TREE.find((n) => state(n.id) === 'open') ?? TREE[0]).id
export const pick = (id) => { picked = id }
const way = (id) => [id, ...needs(id).flatMap(way)] // it, and all that leads to it
const line = (from, to) => `${level(from) > 0 ? ' lit' : ''}${way(picked).includes(to) ? ' way' : ''}`

const tile = ({ id, from, row, col, deep }) => {
  const { name, desc, max } = thing(id)
  return h('button', {
    type: 'button', 'data-row': id, title: desc, 'aria-current': () => String(picked === id), 'aria-label': () => `${name}${max > 1 ? `, ${level(id)} of ${max}` : ''}, ${says(id)}`,
    class: () => `${state(id)}${RESEARCH[id] ? '' : ' made'}${from && node(from).col === col ? ' from' : ''}${from ? line(from, id) : way(picked).includes(id) ? ' way' : ''}`,
    style: () => `grid-area: ${row + 2} / ${col + 1}; --deep: ${deep}; --up: ${from ? row - node(from).row : 0}; ${now(id) ? studied() : ''}`,
    onclick: () => { pick(id); refresh() },
  }, h('span', {}, name, also(id).map((n) => h('small', {}, `and ${thing(n).name.toLowerCase()}`))), max > 1 ? h('span', { class: 'levels' }, Array.from({ length: max }, (_, i) => h('i', { class: () => (level(id) > i ? 'on' : '') }))) : null)
}
// a line across, to the column beside it or over the top of those between
const link = ({ from, to }) => {
  const over = to.col - from.col > 1
  return h('i', {
    class: () => `${over ? 'over' : to.row > from.row ? 'link down' : 'link'}${line(from.id, to.id)}`,
    style: `grid-area: ${Math.min(from.row, to.row) + 2} / ${over ? from.col + 2 : to.col + 1} / ${Math.max(from.row, to.row) + 3} / ${over ? to.col + 1 : to.col + 2}`,
  })
}

// the row in the Build tab that something leads to: once it is researched, or what has to be built itself
const opens = (id) => (RESEARCH[id] ? done(id) && [BUILD, BASE].flatMap((all) => Object.keys(all).filter((b) => all[b].needs === id))[0] : !done(id) && `own-${id}`)
const card = h('div', { class: () => (now(picked) ? 'card now' : 'card'), style: () => (now(picked) ? studied() : '') },
  h('h2', {}, () => thing(picked).name, h('span', { class: 'sum' }, () => (thing(picked).max > 1 ? `${level(picked)} of ${thing(picked).max}` : ''))),
  h('p', {}, () => thing(picked).desc),
  h('div', { hidden: () => done(picked) || now(picked) }, price(() => cost(picked))),
  h('p', { class: 'takes' }, () => (now(picked) ? `${clock(sim().researchTime(picked))} left` : done(picked) ? '' : !RESEARCH[picked] ? 'Built on your ship, without research' : S().dev ? 'Done at once' : `Takes ${clock(sim().researchTime(picked))}`)),
  button(() => (opens(picked) ? 'Build it' : now(picked) ? 'Researching' : ['done', 'shut'].includes(state(picked)) ? first(says(picked)) : 'Research'),
    () => (opens(picked) ? game.go('Build', opens(picked)) : sim().research(picked)), { disabled: () => !opens(picked) && (state(picked) !== 'ready' || !!S().lab) }))

export const research = [card, h('p', { class: 'note' }, 'One thing at a time, paid for at the start. It goes on while you mow and travel.')]
export const lab = h('section', { class: 'lab', hidden: () => game.tab !== 'Research', 'aria-label': 'Research tree' },
  h('header', {}, h('h2', {}, 'Research'), h('p', {}, 'Solid is done, white is what you can pay for now, and dark needs something else first.'),
    h('button', { type: 'button', class: 'x', 'aria-label': 'Close the research window', title: 'Close (Esc)', onclick: () => game.close() }, icon('x', 15))),
  h('div', { class: 'reach' }, h('div', { class: 'tree', style: `--cols: ${Math.max(...TREE.map((n) => n.col)) + 1}; --rows: ${Math.max(...TREE.map((n) => n.row)) + 1}` },
    HEADS.map(({ title, col, wide }) => h('h3', { style: `grid-area: 1 / ${col + 1} / auto / span ${wide}` }, title)), LINKS.map(link), TREE.map(tile))))
