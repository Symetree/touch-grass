/**
 * Cylindrical θ-UV brush strokes. U is rest θ / 2π on Tiangong — a linear
 * lerp across the 0/1 seam takes the long way and cuts the entire ring.
 */

/** Shortest signed Δu on the unit circle (∈ (-0.5, 0.5]). */
export function shortestDu(u0, u1) {
  let du = u1 - u0
  if (du > 0.5) du -= 1
  if (du < -0.5) du += 1
  return du
}

/**
 * Stroke segments that never take the long way around U.
 * When wrapU is false (flat plots), returns the single linear segment.
 * Jumps larger than ~72° of the tube in one frame are treated as a
 * discontinuity (point stamp) — avoids half-ring scars from hit loss/spikes.
 * @returns {{ u0: number, v0: number, u1: number, v1: number }[]}
 */
export function brushStrokeSegments(u0, v0, u1, v1, { wrapU = false } = {}) {
  if (!wrapU) return [{ u0, v0, u1, v1 }]

  const du = shortestDu(u0, u1)
  // Discontinuity / spike — don't paint a long arc to reconnect.
  if (Math.abs(du) > 0.2) {
    return [{ u0: u1, v0: v1, u1, v1 }]
  }
  const dv = v1 - v0
  const endU = u0 + du

  if (endU > 1) {
    // Cross 1 → 0: split at the seam.
    const t = (1 - u0) / du
    const vMid = v0 + dv * t
    return [
      { u0, v0, u1: 1, v1: vMid },
      { u0: 0, v0: vMid, u1: endU - 1, v1 },
    ]
  }
  if (endU < 0) {
    const t = (0 - u0) / du
    const vMid = v0 + dv * t
    return [
      { u0, v0, u1: 0, v1: vMid },
      { u0: 1, v0: vMid, u1: endU + 1, v1 },
    ]
  }
  return [{ u0, v0, u1: endU, v1 }]
}
