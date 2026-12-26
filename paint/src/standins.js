// Whether the game runs inside the mechanics tool (?hosted, see hosted.js), and what the grasses look like there whose own
// form isn't built yet (species.js, BUILT). The mechanics tool sows all of its grasses, so each needs a look: until it has
// its form it stands as a tuft with its own height, colour and heads. Not hosted, none of this is used.
export const hosted = new URLSearchParams(globalThis.location?.search ?? '').has('hosted')

// (trick: its colour at full strength, so it is told from the green ones; the rest as in species.js)
export const STAND_INS = {
  sunwheat: { w: 1.1, posture: 0.5, hVar: 0.7, trick: true, stalk: { share: 0.9, head: 'foxtail', accent: 'straw', h: 1.2, nod: 0.15 } },
  barley: { w: 1, posture: 0.7, hVar: 0.8, trick: true, stalk: { share: 0.9, head: 'foxtail', accent: 'paleStraw', h: 1.15, nod: 0.55 } },
  stalwart: { h: 0.8, w: 1.4, posture: 0.4, hVar: 0.5, trick: true, stalk: { share: 1, head: 'foxtail', accent: 'petalGold', h: 1.3, nod: 0 } },
  rainreed: { w: 1.4, posture: 0.5, wind: 1.2, stalk: { share: 0.6, head: 'plume', accent: 'redHead', h: 1.15, nod: 0.25 } },
  bamboo: { w: 1.7, posture: 0.35, droop: 0.15, hVar: 0.6, taper: 0.8, wind: 0.6 },
  caesia: { w: 0.9, posture: 1.2, trick: true, stalk: { share: 0.5, head: 'panicle', accent: 'petalBlue', h: 1.2, nod: 0.2 } },
  halflight: { w: 1.1, posture: 0.8, sheen: 1.8, stalk: { share: 0.5, head: 'plume', accent: 'opal', h: 1.15, nod: 0.2 } },
  dawnbrome: { w: 0.9, posture: 1.2, droop: 0.3, stalk: { share: 0.6, head: 'panicle', accent: 'petalOrange', h: 1.2, nod: 0.8 } },
  duskbloom: { w: 0.7, posture: 1.3, hVar: 0.8, stalk: { share: 0.5, head: 'spike', accent: 'petalPink', h: 1.2, nod: 0.05 } },
  sandthorn: { w: 0.6, posture: 1.5, hVar: 0.7, taper: 0.5, wind: 0.5, trick: true },
  // (the mechanics tool's own, not one of the game's twenty)
  solar: { name: 'Solargrass', real: 'from no meadow here', growT: 40, h: 1.2, w: 1.5, posture: 0.3, hVar: 0.5, sheen: 1.9, wind: 0.6,
    sweep: { from: 62, to: 92, chroma: 0.16, light: 0.98 }, stalk: { share: 0.7, head: 'panicle', accent: 'petalGold', h: 1.2, nod: 0 } },
}
