import * as THREE from 'three'

// Clippings: what the mower cuts off. Two kinds:
//  - tops: the cut-off upper part of a blade. Each starts exactly where a blade top was, standing as
//    tall and wide as that part of the blade and in its colour, so the grass looks sliced rather than
//    vanishing. It hangs there an instant, then is tossed up and back, tips over and falls.
//  - flecks: small chopped bits flung higher, tumbling fast.
// Both drift with the wind, land on the stubble, turn to lie flat, stay a while, then shrink away.
// Simulated on the CPU, drawn as one instanced leaf shape each: broadest a third of the way up, ending in a point.
export function createClippings(material, terrainHeight, max = 8000) {
  const geo = new THREE.InstancedBufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 0.36, 0, 1, 0.36, 0, 0, 1, 0], 3))
  geo.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4])
  const attr = (n) => new THREE.InstancedBufferAttribute(new Float32Array(max * n), n).setUsage(THREE.DynamicDrawUsage)
  const iPos = attr(3), iQuat = attr(4), iShape = attr(4), iExtra = attr(3)
  geo.setAttribute('iPos', iPos)
  geo.setAttribute('iQuat', iQuat)
  geo.setAttribute('iShape', iShape)
  geo.setAttribute('iExtra', iExtra)
  geo.instanceCount = 0
  const mesh = new THREE.Mesh(geo, material)
  mesh.frustumCulled = false

  const bits = []
  let ring = 0
  const _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _e = new THREE.Euler()
  const rnd = Math.random
  function take() {
    if (bits.length < max) {
      const b = { q: new THREE.Quaternion(), flat: new THREE.Quaternion(), axis: new THREE.Vector3() }
      bits.push(b)
      return b
    }
    return bits[ring++ % bits.length] // full: the oldest-ish make way
  }
  function common(b, p) {
    b.flutter = rnd() * 6.283
    b.stay = p.settle * (0.7 + 0.6 * rnd())
    b.age = 0
    b.landed = -1
    b.scale = 1
  }

  // Grass in the square cell of size `cell` at (cx, cz) was just cut. o = {
  //   tops, flecks: how many of each; dx, dz: the stroke's direction (0 for a click);
  //   H: full blade height; was, now: the blade's height before and after, as fractions of H;
  //   width, heightVar: blade params; camX, camZ: the camera, which standing tops face as blades do;
//   row: the cut species' ramp row; snow: on snow (the stubble is under it, so they come to rest on its
//   surface, or a mown path's floor; the Dunes' sand too); melt: snow or sand thrown up, which sinks into it as it lands;
//   drop: water thrown up (the Marsh), gone as it lands }
  function emit(cx, cz, cell, o, p) {
    const f = p.fling
    for (let k = 0; k < o.tops + o.flecks; k++) {
      const top = k < o.tops
      const b = take()
      b.row = o.row ?? 0 // the ramp row of what was cut: a piece keeps its colour wherever it lands
      b.x = cx + (rnd() - 0.5) * cell
      b.z = cz + (rnd() - 0.5) * cell
      const ground = terrainHeight(b.x, b.z)
      // this blade's full height, as bladeVert's (in snow or sand, tussocks, a little taller)
      const h = o.H * ((o.snow ? 1.1 : 1) + (rnd() - 0.5) * 1.2 * o.heightVar)
      const stub = h * o.now
      b.rest = o.snow ? ground + 0.005 + 0.01 * rnd() : ground + stub * (0.6 + 0.3 * rnd())
      common(b, p)
      if (o.melt) b.stay = 0.25 + 0.2 * rnd()
      if (o.drop) b.stay = 0.04 // a drop of water is gone into the water as it lands
      // tossed back along the stroke and out to a side
      const side = rnd() < 0.5 ? -1 : 1
      const sx = -o.dz * side, sz = o.dx * side
      if (top) {
        b.top = 1
        b.t0 = o.now / Math.max(o.was, 1e-3) // where along the blade the cut is
        b.len = h * Math.max(0.02, o.was - o.now)
        b.wid = o.width * (o.snow ? 0.6 : 0.8) * (0.7 + 0.6 * rnd()) * p.size // (a tussock's leaves are finer)
        b.tone = (rnd() - 0.5) * 0.06
        // standing as the blade stood, facing the camera, a little tilted
        const yaw = Math.atan2(o.camX - b.x, o.camZ - b.z)
        b.q.setFromEuler(_e.set((rnd() - 0.5) * 0.35, yaw, (rnd() - 0.5) * 0.35, 'YXZ'))
        _v.set(0, 1, 0).applyQuaternion(b.q)
        b.y = ground + stub + _v.y * b.len * 0.5
        b.x += _v.x * b.len * 0.5
        b.z += _v.z * b.len * 0.5
        b.hold = 0.02 + 0.08 * rnd() // hangs where it was cut for an instant
        const back = (0.25 + 0.8 * rnd()) * f, out = (0.1 + 0.5 * rnd()) * f
        b.vx = -o.dx * back + sx * out
        b.vz = -o.dz * back + sz * out
        b.vy = (0.5 + 1.1 * rnd()) * f
        // tips over in the direction it is thrown
        const hl = Math.hypot(b.vx, b.vz) || 1
        b.axis.set(b.vz / hl + (rnd() - 0.5) * 0.4, (rnd() - 0.5) * 0.3, -b.vx / hl + (rnd() - 0.5) * 0.4).normalize()
        b.spin = 3 + 6 * rnd()
      } else {
        b.top = 0
        b.t0 = 0.6
        b.wid = (o.melt ? 0.03 + 0.02 * rnd() : 0.018 + 0.018 * rnd()) * p.size
        b.len = o.melt ? b.wid * (1 + 0.3 * rnd()) : (0.06 + 0.07 * rnd()) * p.size // snow flies as lumps
        b.tone = 0.03 + (rnd() - 0.5) * 0.08
        b.y = ground + stub + h * (o.was - o.now) * rnd()
        b.q.setFromAxisAngle(_v.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize(), rnd() * 6.283)
        b.hold = 0.04 * rnd()
        const back = (0.3 + 1.0 * rnd()) * f, out = (0.2 + 0.8 * rnd()) * f
        b.vx = -o.dx * back + sx * out
        b.vz = -o.dz * back + sz * out
        b.vy = (1.2 + 1.6 * rnd()) * f
        b.axis.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize()
        b.spin = 8 + 14 * rnd()
      }
    }
  }

  // wx, wz: the wind's drift velocity (m/s). At 8× world speed a frame can be 0.4 s of world time, too
  // long a step for the air's drag, so it runs in steps of at most 1/30 s
  function update(dt, wx, wz) {
    if (!bits.length) return
    const n = Math.ceil(dt * 30)
    for (let i = 0; i < n; i++) step(dt / n, wx, wz)
    upload()
  }

  function step(dt, wx, wz) {
    let w = 0
    for (const b of bits) {
      b.age += dt
      if (b.landed < 0) {
        if (b.age > b.hold) {
          // light and flat: falls slowly, the air drags it toward the wind, and it flutters as it turns
          b.vy -= 6 * dt
          b.vy -= b.vy * (b.top ? 2 : 2.6) * dt
          const fl = Math.sin(b.age * 9 + b.flutter) * 0.6
          b.vx += (wx - b.vx) * 2 * dt + fl * dt * 1.5
          b.vz += (wz - b.vz) * 2 * dt - fl * dt * 1.5
          b.x += b.vx * dt
          b.y += b.vy * dt
          b.z += b.vz * dt
          b.q.premultiply(_q.setFromAxisAngle(b.axis, b.spin * dt))
          if (b.vy < 0 && b.y <= b.rest) {
            b.y = b.rest
            b.landed = b.age
            // lie flat along where it was pointing, a little tilted
            _v.set(0, 1, 0).applyQuaternion(b.q)
            b.flat.setFromEuler(_e.set(-Math.PI / 2 + (rnd() - 0.5) * 0.4, Math.atan2(_v.x, _v.z), (rnd() - 0.5) * 0.3, 'YXZ'))
          }
        }
        if (b.age > 8) b.scale = 0 // lost in the air
      } else {
        const since = b.age - b.landed
        if (since < 0.4) b.q.slerp(b.flat, 1 - Math.exp(-dt * 20))
        const s = Math.min(1, Math.max(0, (since / b.stay - 0.6) / 0.4))
        b.scale = 1 - s * s * (3 - 2 * s) // shrink into the stubble at the end
        b.y = b.rest - s * 0.02
      }
      if (b.scale <= 0) continue
      bits[w++] = b
    }
    bits.length = w
  }

  function upload() {
    const P3 = iPos.array, Q = iQuat.array, S = iShape.array, X = iExtra.array
    for (let i = 0; i < bits.length; i++) {
      const b = bits[i]
      P3[i * 3] = b.x; P3[i * 3 + 1] = b.y; P3[i * 3 + 2] = b.z
      Q[i * 4] = b.q.x; Q[i * 4 + 1] = b.q.y; Q[i * 4 + 2] = b.q.z; Q[i * 4 + 3] = b.q.w
      S[i * 4] = b.len; S[i * 4 + 1] = b.wid; S[i * 4 + 2] = b.scale; S[i * 4 + 3] = b.tone
      X[i * 3] = b.t0; X[i * 3 + 1] = b.top; X[i * 3 + 2] = b.row
    }
    for (const [a, n] of [[iPos, 3], [iQuat, 4], [iShape, 4], [iExtra, 3]]) {
      a.clearUpdateRanges()
      a.addUpdateRange(0, bits.length * n)
      a.needsUpdate = true
    }
    geo.instanceCount = bits.length
  }

  function clear() { bits.length = 0; geo.instanceCount = 0 }

  return { mesh, emit, update, clear, get count() { return bits.length } }
}
