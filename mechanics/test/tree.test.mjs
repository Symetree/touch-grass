// The research tree: where each thing stands in it, and the lines between them.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { RESEARCH } from '../src/data.js'
import { TREE, HEADS, LINKS, needs, also, node } from '../src/tree.js'

const COLS = Math.max(...TREE.map((n) => n.col)) + 1

test('all that can be researched is in the tree once, in a place of its own, and few enough stand over each other for all of it to be seen at once', () => {
  for (const id in RESEARCH) assert.equal(TREE.filter((n) => n.id === id).length, 1, id)
  assert.equal(new Set(TREE.map((n) => `${n.row} ${n.col}`)).size, TREE.length)
  assert.ok(COLS <= 6 && Math.max(...TREE.map((n) => n.row)) < 12, 'more than the research window has room for') // (as its smallest tiles are in a page of 1280 x 720)
})

test('each hangs from the last of what it needs, a step further in under it or in a column further on, and the rest of that is written on it', () => {
  for (const n of TREE) {
    assert.deepEqual([n.from, ...also(n.id)].filter(Boolean).toSorted(), needs(n.id).toSorted(), n.id)
    if (!n.from) { assert.equal(n.deep, 0, n.id); continue }
    const up = node(n.from)
    if (up.col === n.col) assert.ok(n.deep === up.deep + 1 && n.row > up.row, `${n.id} under ${n.from}`)
    else assert.ok(n.deep === 0 && up.col < n.col && LINKS.some((l) => l.to === n && l.from === up), `${n.id} beside ${n.from}`)
  }
  assert.equal(LINKS.length, TREE.filter((n) => n.from && node(n.from).col !== n.col).length)
})

test('no line runs through something else or along the line of another', () => {
  for (const n of TREE) if (n.from && node(n.from).col === n.col) { // (down beside what else hangs from the same thing)
    const up = node(n.from)
    for (const o of TREE) if (o.col === n.col && o.row > up.row && o.row < n.row) assert.ok(o.deep > up.deep, `${o.id} in the way from ${up.id} to ${n.id}`)
  }
  const gaps = new Map() // (those across, in the gap before a column: whose they are)
  for (const { from, to } of LINKS) {
    if (to.col > from.col + 1) assert.ok(from.row === 0 && to.row === 0, `over the top from ${from.id} to ${to.id}`)
    else for (let r = Math.min(from.row, to.row); r <= Math.max(from.row, to.row); r++) { const at = `${r} ${to.col}`; assert.equal(gaps.get(at) ?? from.id, from.id); gaps.set(at, from.id) }
  }
  assert.ok(LINKS.filter(({ from, to }) => to.col > from.col + 1).length <= 1)
})

test('every column is under a heading', () => {
  assert.equal(HEADS.reduce((n, { col, wide }) => { assert.equal(col, n); return n + wide }, 0), COLS)
})
