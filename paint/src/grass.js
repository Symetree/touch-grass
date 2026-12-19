import * as THREE from 'three'

function mulberry32(a) {
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// One blade: a tapered card in `rows` rows ending in a point. x: -1..1 across, y: 0..1 up.
function bladeGeometry(rows) {
  const pos = []
  for (let i = 0; i < rows; i++) {
    const t = i / rows
    pos.push(-1, t, 0, 1, t, 0)
  }
  pos.push(0, 1, 0)
  const idx = []
  for (let i = 0; i < rows - 1; i++) {
    const a = i * 2
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
  }
  idx.push((rows - 1) * 2, (rows - 1) * 2 + 1, rows * 2)
  const g = new THREE.InstancedBufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  return g
}

// Blades come in clumps: a tuft shares a height and a tone, and its blades fan outward from
// its centre. Clump centres sit on a jittered grid over a square tile of side `tile`. The vertex
// shader wraps roots around the focus, so the tile repeats endlessly; tone comes from the world
// fields, so the repeat never shows.
export function buildBlades({ tile, density, perClump, clumpR, rows = 5, seed = 7 }) {
  const rand = mulberry32(seed)
  const n0 = Math.max(1, Math.round(tile / Math.sqrt(perClump / density)))
  const spacing = tile / n0 // exact divisor of the tile: clumps tile seamlessly across the wrap
  const roots = []
  for (let j = 0; j < n0; j++) {
    for (let i = 0; i < n0; i++) {
      const cx = (i + 0.5 + (rand() - 0.5) * 0.9) * spacing
      const cz = (j + 0.5 + (rand() - 0.5) * 0.9) * spacing
      const clumpH = rand(), clumpTone = rand()
      const n = Math.max(2, Math.round(perClump * (0.6 + rand() * 0.8)))
      for (let b = 0; b < n; b++) {
        const a = rand() * Math.PI * 2
        const rr = Math.sqrt(rand())
        const ox = Math.cos(a) * rr, oz = Math.sin(a) * rr
        roots.push(cx + ox * clumpR, cz + oz * clumpR, ox, oz, clumpH * 0.65 + rand() * 0.35, rand(), rand(), clumpTone * 0.6 + rand() * 0.4)
      }
    }
  }
  const count = roots.length / 8
  const root = new Float32Array(count * 4), sd = new Float32Array(count * 4)
  for (let i = 0; i < count; i++) {
    for (let c = 0; c < 4; c++) {
      root[i * 4 + c] = roots[i * 8 + c]
      sd[i * 4 + c] = roots[i * 8 + 4 + c]
    }
  }
  const g = bladeGeometry(rows)
  g.setAttribute('aRoot', new THREE.InstancedBufferAttribute(root, 4))
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(sd, 4))
  g.instanceCount = count
  return g
}
