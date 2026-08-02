// CPU gust state machine — ported verbatim from index.html, including the
// commented-out body. As shipped today this system is inert in effect:
// updateGust()'s body is entirely commented out (so spawnGust() is never
// called and gust.frontX/width/dirX/dirZ never leave their initial values),
// and animate() hardcodes uGustBlend/uGustStrength to 0 every frame instead
// of reading springPos — so even though currentWidth/currentDirX/currentDirZ
// still converge toward gust.width/dirX/dirZ every frame (that part of
// animate() is NOT commented out), the shader's gust-displacement branch is
// gated off by uGustBlend===0 and never runs. "Same wind" today means
// ambient sway only, no travelling gusts. Preserved as-is, flagged not fixed.

export const SPRING_STIFFNESS_BASE = 1.8
export const SPRING_STIFFNESS_RAIN = 2.4
export const SPRING_DAMPING_BASE   = 0.9
export const SPRING_DAMPING_RAIN   = 0.6
export const TRAIL_STIFFNESS = 3.0
export const TRAIL_DAMPING = 3.5

console.log('Springs:', SPRING_STIFFNESS_BASE, SPRING_DAMPING_BASE, TRAIL_STIFFNESS, TRAIL_DAMPING)

export function createGustState(fieldBounds) {
  const gust = {
    state: 'CALM',
    calmTimer: 0.5 + Math.random() * 1.0,
    strength: 0,
    targetStrength: 0,
    frontX: 0,
    speed: 0,
    dirX: 1,
    dirZ: 0,
    width: 50,
    buildDuration: 0,
    fadeDuration: 0,
    phaseTimer: 0,
  }

  // Uniform-facing smoothed state, threaded into grassMaterial's uniforms
  // every frame by index.js's tick() (mirrors index.html's top-level lets).
  const uniformState = {
    gustFadeStart: 0,
    springPos: 0,
    springVel: 0,
    currentDirX: 1,
    currentDirZ: 0,
    currentWidth: 200,
    gustBlend: 0.0,
    trailSpring: 0,
    trailSpringVel: 0,
  }

  function spawnGust() {
    const angle = (Math.random() - 0.5) * 0.6
    gust.dirX = Math.cos(angle) * (Math.random() < 0.8 ? 1 : -1)
    gust.dirZ = Math.sin(angle)
    gust.speed = 6 + Math.random() * 12
    gust.targetStrength = 0.3 + Math.random() * 0.7
    gust.width = 180 + Math.random() * 220
    gust.buildDuration = 1.5 + Math.random() * 2.5
    gust.fadeDuration = 2.0 + Math.random() * 3.0
    gust.frontX = gust.dirX > 0 ? fieldBounds.fieldMinX - 20 : fieldBounds.fieldMaxX + 20
    gust.strength = 0
    gust.phaseTimer = 0
    gust.state = 'BUILDING'
  }

  function updateGust(_delta) {
    // gust.phaseTimer += delta;
    //
    // if (gust.state === 'CALM') {
    //   gust.calmTimer -= delta;
    //   gust.strength = 0;
    //   const springSettled = Math.abs(springPos) < 0.03 && Math.abs(springVel) < 0.05;
    //   if (gust.calmTimer <= 0 && (springSettled || gust.phaseTimer > 8.0)) spawnGust();
    // } else if (gust.state === 'BUILDING') {
    //   const t = Math.min(1, gust.phaseTimer / gust.buildDuration);
    //   gust.strength = t * t * gust.targetStrength;
    //   gust.frontX += gust.dirX * gust.speed * delta;
    //   if (t >= 1) { gust.state = 'ACTIVE'; gust.phaseTimer = 0; }
    // } else if (gust.state === 'ACTIVE') {
    //   gust.frontX += gust.dirX * gust.speed * delta;
    //   gust.strength = gust.targetStrength;
    //   if (gust.dirX > 0 ? gust.frontX > fieldMaxX + 20 : gust.frontX < fieldMinX - 20) {
    //     gust.state = 'FADING';
    //     gustFadeStart = gust.strength;
    //     gust.phaseTimer = 0;
    //   }
    // } else if (gust.state === 'FADING') {
    //   // Step to 0 immediately — spring handles the visual recovery with overshoot
    //   gust.strength = 0;
    //   gust.frontX += gust.dirX * gust.speed * delta;
    //   if (gust.phaseTimer >= 0.05) {
    //     gust.state = 'CALM';
    //     gust.calmTimer = 0.5 + Math.random() * 2.5;
    //     gust.phaseTimer = 0;
    //   }
    // }
  }

  // Mirrors animate()'s non-commented gust-uniform block (currentWidth/
  // currentDirX/currentDirZ convergence) — this part runs every frame
  // regardless of updateGust() being inert.
  function updateGustUniformState(safeDelta) {
    uniformState.currentWidth += (gust.width - uniformState.currentWidth) * Math.min(1, safeDelta * 1.5)
    const dirLerp = Math.min(1, safeDelta / Math.max(0.1, gust.buildDuration) * 3)
    uniformState.currentDirX += (gust.dirX - uniformState.currentDirX) * dirLerp
    uniformState.currentDirZ += (gust.dirZ - uniformState.currentDirZ) * dirLerp
  }

  return { gust, uniformState, spawnGust, updateGust, updateGustUniformState }
}
