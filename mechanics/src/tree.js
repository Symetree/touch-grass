// The research tree, worked out of `needs` in data.js: where each thing stands, and what it hangs from. The main branches stand side by side in columns. Under
// each hangs all that needs it, a step further in than what it hangs from, the small branches first.
import { RESEARCH } from './data.js'

// the columns: a heading (none: it belongs to the one before), and what stands at the top of each branch in it
const COLUMNS = [['On your ship', 'furnace', 'biofuel', 'extractor'], [null, 'composter', 'solar'], ['Bots', 'bots'], ['On planets', 'furnaces'], ['Conveyor ships', 'ports'], [null, 'blitzes', 'tankers', 'sailers']]
export const HEADS = COLUMNS.flatMap(([title], col) => (title ? [{ title, col, wide: [...COLUMNS.slice(col + 1).map(([t]) => t), title].findIndex(Boolean) + 1 }] : []))

const IDS = Object.keys(RESEARCH), tops = new Set(COLUMNS.flatMap(([, ...ids]) => ids))
export const needs = (id) => [RESEARCH[id]?.needs ?? []].flat() // (what has to be built, like the extractor, needs nothing)
const far = (id) => Math.max(0, ...needs(id).map((n) => far(n) + 1))
const from = (id) => needs(id).toSorted((a, b) => far(b) - far(a))[0] // of more than one, what comes last
export const also = (id) => needs(id).filter((n) => n !== from(id)) // and the others
const root = (id) => (from(id) ? root(from(id)) : id)
const strays = [...new Set(IDS.map(root))].filter((id) => !tops.has(id)) // (something new that no column names comes under the first one)

const grow = (id, deep = 0) => [{ id, deep, from: from(id) }, ...IDS.filter((k) => from(k) === id && !tops.has(k)).map((k) => grow(k, deep + 1)).toSorted((a, b) => a.length - b.length).flat()]
export const TREE = COLUMNS.flatMap(([, ...ids], col) => {
  let row = 0
  return [...ids, ...(col ? [] : strays)].flatMap((id) => { const all = grow(id).map((n) => ({ ...n, col, row: row++ })); row++; return all }) // (with a free row between two branches)
})
export const node = (id) => TREE.find((n) => n.id === id)
// what hangs from something in another column has a line across from there: to the next one, or over the top to one further on
export const LINKS = TREE.filter((n) => n.from && node(n.from).col !== n.col).map((to) => ({ from: node(to.from), to }))
