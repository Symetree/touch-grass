// The research tree: where each thing stands in it, and the lines between them.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { RESEARCH } from '../src/data.js'
import { TREE, LINKS, needs } from '../src/tree.js'

const at = Object.fromEntries(TREE.map((n) => [n.id, n]))

test('all that can be researched is in the tree once, in a place of its own, to the right of everything it needs', () => {
  for (const id in RESEARCH) assert.equal(TREE.filter((n) => n.id === id).length, 1, id)
  assert.equal(new Set(TREE.map((n) => `${n.row} ${n.col}`)).size, TREE.length)
  for (const { id, col } of TREE) for (const need of needs(id)) assert.ok(at[need].col < col, `${need}, then ${id}`)
})

test('a line leads to each thing from everything it needs', () => {
  for (const { id, from } of TREE) assert.deepEqual([from, ...LINKS.filter((l) => l.to.id === id).map((l) => l.from.id)].filter(Boolean).toSorted(), needs(id).toSorted(), id)
})

test('a branch starts beside what it hangs from, and no line runs along another one or ends beside a stranger', () => {
  const lines = new Map() // (in the gap before a column, row by row: whose it is)
  for (const { id, from, row, col, up } of TREE) {
    if (!from) continue
    assert.deepEqual([row - up, col - 1], [at[from].row, at[from].col], id)
    for (let r = row - up; r <= row; r++) { assert.equal(lines.get(`${r} ${col}`) ?? from, from, id); lines.set(`${r} ${col}`, from) }
  }
  for (const { id, row, col } of TREE) assert.equal(lines.get(`${row} ${col + 1}`) ?? id, id)
  for (const from of new Set(lines.values())) assert.ok(TREE.some((n) => n.from === from && !n.up), from)
})
