// The research tree, worked out of `needs` in data.js: where each thing stands, and what it hangs from. It grows to the right. A branch starts
// beside what it hangs from, the small ones first, and each tree moves up as far as there is room for it and its lines.
import { RESEARCH } from './data.js'

const IDS = Object.keys(RESEARCH)
export const needs = (id) => [RESEARCH[id]?.needs ?? []].flat() // (what has to be built, like the extractor, needs nothing)
const col = (id) => Math.max(0, ...needs(id).map((n) => col(n) + 1))
const from = (id) => needs(id).toSorted((a, b) => col(b) - col(a))[0] // of more than one, what is furthest to the right. LINKS has the others
const root = (id) => (from(id) ? root(from(id)) : id)
const rows = (branch) => 1 + Math.max(...branch.map((n) => n.row))

// a thing and all that hangs from it, in rows counted from its own
function grow(id) {
  const out = [{ id, from: from(id), row: 0, col: col(id) }]
  let row = 0
  for (const branch of IDS.filter((k) => from(k) === id).map(grow).toSorted((a, b) => rows(a) - rows(b))) {
    out.push(...branch.map((n) => ({ ...n, row: n.row + row })))
    row += rows(branch)
  }
  return out
}

// up: how many rows above it stands what it hangs from
const taken = new Set()
export const TREE = [...new Set(IDS.map(root))].flatMap((top) => {
  const all = grow(top).map((n, _, tree) => ({ ...n, up: n.row - (tree.find((o) => o.id === n.from) ?? n).row }))
  // each takes its place and the gap to its right, and the gap before it for as far as its line goes up
  const spots = all.flatMap(({ row, col, up }) => [[row, col], [row, col + 0.5], ...Array.from({ length: up }, (_, i) => [row - i, col - 0.5])])
  let down = 0
  while (spots.some(([r, c]) => taken.has(`${r + down} ${c}`))) down++
  for (const [r, c] of spots) taken.add(`${r + down} ${c}`)
  return all.map((n) => ({ ...n, row: n.row + down }))
})

// from everything else that something needs, a line across
export const LINKS = TREE.flatMap((to) => needs(to.id).filter((id) => id !== to.from).map((id) => ({ from: TREE.find((n) => n.id === id), to })))
