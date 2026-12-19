import * as THREE from 'three'
import { fireflyConfig } from './fireflies.js'

export const SUNNY_DAY = {
  // Fescue baseline palette — LOCKED. Do not retune to restyle grass.
  // Per-species colour (Wild olive) is a fragment tint on top of this.
  sky:        new THREE.Color(0x0d1a09),
  groundNear: new THREE.Color().setRGB(0.039, 0.078, 0.024),
  groundFar:  new THREE.Color().setRGB(0.082, 0.149, 0.055),
  hazeColor:  new THREE.Vector3(0.13, 0.22, 0.09),
  baseColor:  new THREE.Color().setRGB(58/255, 100/255, 40/255),
  midColor:   new THREE.Color().setRGB(78/255, 130/255, 48/255),
  tipPale:    new THREE.Color().setRGB(168/255, 216/255, 96/255),
  tipBright:  new THREE.Color().setRGB(194/255, 232/255, 112/255),
  specColor:  new THREE.Vector3(0.9, 1.0, 0.7),
  // Lower floor → day shadows closer to dawn contrast (was 0.62, too flat).
  lightMin:   0.42,
  aoMin:      0.26,
  // XZ sun heading (grass + ground). Dawn→dusk swings east→west so dune
  // stoss/slip faces flip which side is lit. Y elev is separate (uSunElev).
  sunDir:     new THREE.Vector2(0.35, 0.75),
  sunElev:    0.68,
}

// Everglades dry ground — warm peat/soil, not fescue green and not charcoal.
// Must sit close to the shallow bed (bankSoil / uBedColor ~0.30) so the
// island lip does not hard-step from black dirt into lit marl.
const EVERGLADES_SOIL_DAY = {
  near: new THREE.Color().setRGB(0.22, 0.17, 0.11),
  far:  new THREE.Color().setRGB(0.28, 0.22, 0.14),
}
const EVERGLADES_SOIL_NIGHT = {
  near: new THREE.Color().setRGB(0.09, 0.10, 0.14),
  far:  new THREE.Color().setRGB(0.13, 0.15, 0.22),
}
const EVERGLADES_SOIL_RAIN_DAY = {
  near: new THREE.Color().setRGB(0.17, 0.13, 0.09),
  far:  new THREE.Color().setRGB(0.22, 0.17, 0.12),
}
const EVERGLADES_SOIL_RAIN_NIGHT = {
  near: new THREE.Color().setRGB(0.075, 0.055, 0.040),
  far:  new THREE.Color().setRGB(0.11, 0.085, 0.060),
}

// Everglades standing water — tracks TOD like Nullarbor/Sinai soil bridges.
// Day = authored marsh palette (brief-water-swap). Dawn peach / dusk mauve
// sky-in-water; night dim periwinkle. Bed stays warm marl → cooler at night.
const EVERGLADES_WATER_DAY = {
  // Refs: aerial marsh channels — sapphire body + clear cerulean sky mirror.
  deep: new THREE.Color().setRGB(0.015, 0.045, 0.145),
  sky:  new THREE.Color().setRGB(0.42, 0.64, 0.90),
  bed:  new THREE.Color().setRGB(0.28, 0.26, 0.20),
  spec: 0.24,
}
const EVERGLADES_WATER_DAWN = {
  deep: new THREE.Color().setRGB(0.04, 0.045, 0.08),
  sky:  new THREE.Color().setRGB(0.52, 0.40, 0.44),
  bed:  new THREE.Color().setRGB(0.34, 0.26, 0.18),
  spec: 0.16,
}
const EVERGLADES_WATER_DUSK = {
  deep: new THREE.Color().setRGB(0.03, 0.035, 0.09),
  sky:  new THREE.Color().setRGB(0.44, 0.32, 0.40),
  bed:  new THREE.Color().setRGB(0.28, 0.22, 0.16),
  spec: 0.14,
}
const EVERGLADES_WATER_NIGHT = {
  deep: new THREE.Color().setRGB(0.008, 0.015, 0.05),
  sky:  new THREE.Color().setRGB(0.10, 0.16, 0.30),
  bed:  new THREE.Color().setRGB(0.10, 0.12, 0.18),
  spec: 0.08,
}
const EVERGLADES_WATER_RAIN_DAY = {
  deep: new THREE.Color().setRGB(0.012, 0.038, 0.105),
  sky:  new THREE.Color().setRGB(0.30, 0.45, 0.62),
  bed:  new THREE.Color().setRGB(0.24, 0.22, 0.16),
  spec: 0.12,
}
const EVERGLADES_WATER_RAIN_NIGHT = {
  deep: new THREE.Color().setRGB(0.006, 0.01, 0.035),
  sky:  new THREE.Color().setRGB(0.06, 0.10, 0.18),
  bed:  new THREE.Color().setRGB(0.07, 0.08, 0.12),
  spec: 0.05,
}

// Nullarbor — iron-red limestone plain (refs: dusty burnt sienna, cream chips,
// sparse bluebush). Day soil is rust-brown, not neon orange.
const NULLARBOR_SOIL_DAY = {
  near: new THREE.Color().setRGB(0.48, 0.30, 0.18),
  far:  new THREE.Color().setRGB(0.60, 0.40, 0.24),
}
// Sinai-style TOD bridges — peach dawn / amber dusk / moonlit navy night,
// kept in terracotta hue so the plain still reads as Nullarbor.
const NULLARBOR_SOIL_DAWN = {
  near: new THREE.Color().setRGB(0.30, 0.28, 0.42),
  far:  new THREE.Color().setRGB(0.88, 0.48, 0.28),
}
const NULLARBOR_DAWN_SKY = new THREE.Color().setRGB(0.08, 0.07, 0.12)
const NULLARBOR_DAWN_HAZE = new THREE.Vector3(0.52, 0.34, 0.26)
const NULLARBOR_SOIL_DUSK = {
  near: new THREE.Color().setRGB(0.32, 0.28, 0.40),
  far:  new THREE.Color().setRGB(0.78, 0.36, 0.18),
}
const NULLARBOR_DUSK_SKY = new THREE.Color().setRGB(0.10, 0.08, 0.12)
const NULLARBOR_DUSK_HAZE = new THREE.Vector3(0.40, 0.28, 0.32)
const NULLARBOR_SOIL_NIGHT = {
  // Moonlit plain — lifted navy bowls / pale lavender open ground.
  near: new THREE.Color().setRGB(0.08, 0.10, 0.18),
  far:  new THREE.Color().setRGB(0.38, 0.46, 0.64),
}
const NULLARBOR_NIGHT_SKY = new THREE.Color().setRGB(0.03, 0.05, 0.12)
const NULLARBOR_NIGHT_HAZE = new THREE.Vector3(0.16, 0.24, 0.40)
const NULLARBOR_SOIL_RAIN_DAY = {
  near: new THREE.Color().setRGB(0.36, 0.24, 0.15),
  far:  new THREE.Color().setRGB(0.46, 0.32, 0.20),
}
const NULLARBOR_SOIL_RAIN_NIGHT = {
  near: new THREE.Color().setRGB(0.05, 0.06, 0.12),
  far:  new THREE.Color().setRGB(0.24, 0.30, 0.48),
}

// Nullarbor scrub + sky — dusty sage chenopods, silvery tips (refs).
// Day body is grey-olive (R≈G) so terracotta soil doesn't complementary-clash.
const NULLARBOR_SCRUB_DAY = {
  sky:        new THREE.Color().setRGB(0.30, 0.55, 0.82),
  hazeColor:  new THREE.Vector3(0.38, 0.40, 0.32),
  baseColor:  new THREE.Color().setRGB(78/255, 80/255, 64/255),
  midColor:   new THREE.Color().setRGB(102/255, 104/255, 86/255),
  tipPale:    new THREE.Color().setRGB(118/255, 120/255, 100/255),
  tipBright:  new THREE.Color().setRGB(132/255, 132/255, 112/255),
  specColor:  new THREE.Vector3(0.38, 0.40, 0.36),
  lightMin:   0.28,
  aoMin:      0.16,
  bentBase:   new THREE.Color(66/255, 68/255, 54/255),
  bentMid:    new THREE.Color(88/255, 90/255, 74/255),
  bentTipLo:  new THREE.Color(108/255, 110/255, 92/255),
  bentTipHi:  new THREE.Color(122/255, 122/255, 104/255),
}
const NULLARBOR_SCRUB_NIGHT = {
  sky:        new THREE.Color().setRGB(0.03, 0.05, 0.12),
  hazeColor:  new THREE.Vector3(0.16, 0.24, 0.40),
  // Soft moonlit scrub — bright enough to read after wild tint + AO.
  baseColor:  new THREE.Color().setRGB(78/255, 96/255, 118/255),
  midColor:   new THREE.Color().setRGB(104/255, 126/255, 152/255),
  tipPale:    new THREE.Color().setRGB(148/255, 170/255, 198/255),
  tipBright:  new THREE.Color().setRGB(172/255, 194/255, 220/255),
  specColor:  new THREE.Vector3(0.48, 0.58, 0.76),
  lightMin:   0.78,
  aoMin:      0.28,
  bentBase:   new THREE.Color(66/255, 82/255, 104/255),
  bentMid:    new THREE.Color(92/255, 112/255, 138/255),
  bentTipLo:  new THREE.Color(132/255, 152/255, 180/255),
  bentTipHi:  new THREE.Color(156/255, 178/255, 204/255),
}
// Dawn — keep dusty sage body; tips slightly warm (tint no longer crushes R).
const NULLARBOR_SCRUB_DAWN = {
  baseColor:  new THREE.Color().setRGB(70/255, 76/255, 62/255),
  midColor:   new THREE.Color().setRGB(94/255, 98/255, 80/255),
  tipPale:    new THREE.Color().setRGB(176/255, 160/255, 148/255),
  tipBright:  new THREE.Color().setRGB(192/255, 176/255, 160/255),
  specColor:  new THREE.Vector3(0.56, 0.52, 0.48),
  bentBase:   new THREE.Color(58/255, 64/255, 52/255),
  bentMid:    new THREE.Color(80/255, 84/255, 68/255),
  bentTipLo:  new THREE.Color(160/255, 146/255, 134/255),
  bentTipHi:  new THREE.Color(176/255, 162/255, 148/255),
}
// Dusk — dusty sage body + warm silver tips (tint no longer crushes R).
const NULLARBOR_SCRUB_DUSK = {
  baseColor:  new THREE.Color().setRGB(80/255, 84/255, 66/255),
  midColor:   new THREE.Color().setRGB(108/255, 108/255, 86/255),
  tipPale:    new THREE.Color().setRGB(188/255, 168/255, 148/255),
  tipBright:  new THREE.Color().setRGB(204/255, 184/255, 160/255),
  specColor:  new THREE.Vector3(0.64, 0.54, 0.48),
  bentBase:   new THREE.Color(68/255, 72/255, 56/255),
  bentMid:    new THREE.Color(92/255, 94/255, 74/255),
  bentTipLo:  new THREE.Color(172/255, 154/255, 134/255),
  bentTipHi:  new THREE.Color(188/255, 170/255, 148/255),
}
const NULLARBOR_SCRUB_RAIN_DAY = {
  baseColor:  new THREE.Color().setRGB(68/255, 70/255, 56/255),
  midColor:   new THREE.Color().setRGB(90/255, 92/255, 76/255),
  tipPale:    new THREE.Color().setRGB(108/255, 110/255, 94/255),
  tipBright:  new THREE.Color().setRGB(122/255, 122/255, 106/255),
  specColor:  new THREE.Vector3(0.34, 0.36, 0.32),
  lightMin:   0.24,
  aoMin:      0.12,
  bentBase:   new THREE.Color(56/255, 58/255, 46/255),
  bentMid:    new THREE.Color(76/255, 78/255, 64/255),
  bentTipLo:  new THREE.Color(98/255, 100/255, 86/255),
  bentTipHi:  new THREE.Color(112/255, 112/255, 98/255),
}
const NULLARBOR_SCRUB_RAIN_NIGHT = {
  baseColor:  new THREE.Color().setRGB(48/255, 60/255, 82/255),
  midColor:   new THREE.Color().setRGB(64/255, 80/255, 108/255),
  tipPale:    new THREE.Color().setRGB(92/255, 112/255, 146/255),
  tipBright:  new THREE.Color().setRGB(110/255, 132/255, 168/255),
  specColor:  new THREE.Vector3(0.30, 0.40, 0.58),
  lightMin:   0.48,
  aoMin:      0.16,
  bentBase:   new THREE.Color(38/255, 48/255, 68/255),
  bentMid:    new THREE.Color(54/255, 68/255, 92/255),
  bentTipLo:  new THREE.Color(80/255, 98/255, 130/255),
  bentTipHi:  new THREE.Color(98/255, 118/255, 152/255),
}
// Soft moonlit scrub — light periwinkle wash over sage night.
const NULLARBOR_GRASS_NIGHT = {
  baseColor:  new THREE.Color().setRGB(86/255, 104/255, 128/255),
  midColor:   new THREE.Color().setRGB(114/255, 136/255, 164/255),
  tipPale:    new THREE.Color().setRGB(158/255, 180/255, 208/255),
  tipBright:  new THREE.Color().setRGB(182/255, 204/255, 228/255),
  specColor:  new THREE.Vector3(0.50, 0.60, 0.78),
}

// Sinai — golden honey sand (day) bridging peach dawn / mauve dusk.
// Night stays readable — full crush to charcoal made dusk/night look “off”.
const SINAI_SOIL_DAY = {
  near: new THREE.Color().setRGB(0.52, 0.36, 0.24),
  far:  new THREE.Color().setRGB(0.86, 0.62, 0.38),
}
const SINAI_SOIL_DAWN = {
  // Peach-gold crests / cool blue bowls (sunrise).
  near: new THREE.Color().setRGB(0.32, 0.36, 0.50),
  far:  new THREE.Color().setRGB(0.86, 0.58, 0.42),
}
const SINAI_DAWN_SKY = new THREE.Color().setRGB(0.08, 0.07, 0.12)
const SINAI_DAWN_HAZE = new THREE.Vector3(0.48, 0.34, 0.30)
const SINAI_SOIL_DUSK = {
  // Warm gold crests / soft steel-blue bowls (sunset ref).
  near: new THREE.Color().setRGB(0.34, 0.36, 0.48),
  far:  new THREE.Color().setRGB(0.82, 0.52, 0.30),
}
const SINAI_DUSK_SKY = new THREE.Color().setRGB(0.10, 0.10, 0.14)
const SINAI_DUSK_HAZE = new THREE.Vector3(0.36, 0.32, 0.40)
const SINAI_SOIL_NIGHT = {
  // Moonlit desert ref — near-black navy bowls / pale lavender-blue crests.
  near: new THREE.Color().setRGB(0.018, 0.028, 0.085),
  far:  new THREE.Color().setRGB(0.22, 0.32, 0.52),
}
const SINAI_NIGHT_SKY = new THREE.Color().setRGB(0.01, 0.02, 0.06)
const SINAI_NIGHT_HAZE = new THREE.Vector3(0.02, 0.04, 0.12)
const SINAI_SOIL_RAIN_DAY = {
  near: new THREE.Color().setRGB(0.42, 0.34, 0.28),
  far:  new THREE.Color().setRGB(0.50, 0.40, 0.32),
}
const SINAI_SOIL_RAIN_NIGHT = {
  near: new THREE.Color().setRGB(0.015, 0.022, 0.07),
  far:  new THREE.Color().setRGB(0.14, 0.22, 0.40),
}
// Sparse scrub at night — dark navy so it doesn't glow against dunes.
const SINAI_GRASS_NIGHT = {
  baseColor:  new THREE.Color().setRGB(12/255, 18/255, 36/255),
  midColor:   new THREE.Color().setRGB(18/255, 28/255, 52/255),
  tipPale:    new THREE.Color().setRGB(32/255, 48/255, 82/255),
  tipBright:  new THREE.Color().setRGB(42/255, 62/255, 102/255),
  specColor:  new THREE.Vector3(0.14, 0.22, 0.42),
}

// Svalbard — straw-brown tussock soil; patchy snow is mixed in the ground shader.
const SVALBARD_SOIL_DAY = {
  near: new THREE.Color().setRGB(0.62, 0.52, 0.38),
  far:  new THREE.Color().setRGB(0.72, 0.60, 0.42),
}
const SVALBARD_SOIL_NIGHT = {
  // Sinai-style moonlit blue — snow grain overrides, but far haze still picks this up.
  near: new THREE.Color().setRGB(0.12, 0.18, 0.34),
  far:  new THREE.Color().setRGB(0.22, 0.32, 0.52),
}
const SVALBARD_SOIL_RAIN_DAY = {
  near: new THREE.Color().setRGB(0.52, 0.46, 0.36),
  far:  new THREE.Color().setRGB(0.62, 0.54, 0.42),
}
const SVALBARD_SOIL_RAIN_NIGHT = {
  near: new THREE.Color().setRGB(0.08, 0.14, 0.28),
  far:  new THREE.Color().setRGB(0.16, 0.24, 0.42),
}

// Svalbard twilight — peach/salmon haze + mauve sky (snow dawn/dusk refs).
const SVALBARD_DAWN_SKY = new THREE.Color().setRGB(0.42, 0.30, 0.36)
const SVALBARD_DAWN_HAZE = new THREE.Vector3(0.90, 0.58, 0.48)
const SVALBARD_DUSK_SKY = new THREE.Color().setRGB(0.38, 0.24, 0.34)
const SVALBARD_DUSK_HAZE = new THREE.Vector3(0.86, 0.48, 0.42)

// Svalbard — dark olive tundra sward; Wild gets an extra plot tint on view 4.
const SVALBARD_GRASS_DAY = {
  sky:        new THREE.Color().setRGB(0.72, 0.78, 0.86),
  hazeColor:  new THREE.Vector3(0.78, 0.82, 0.88),
  baseColor:  new THREE.Color().setRGB(56/255, 48/255, 34/255),
  midColor:   new THREE.Color().setRGB(78/255, 66/255, 42/255),
  tipPale:    new THREE.Color().setRGB(112/255, 96/255, 58/255),
  tipBright:  new THREE.Color().setRGB(132/255, 108/255, 68/255),
  specColor:  new THREE.Vector3(0.74, 0.70, 0.58),
  lightMin:   0.58,
  aoMin:      0.28,
  bentBase:   new THREE.Color(46/255, 40/255, 28/255),
  bentMid:    new THREE.Color(68/255, 58/255, 38/255),
  bentTipLo:  new THREE.Color(96/255, 80/255, 48/255),
  bentTipHi:  new THREE.Color(112/255, 92/255, 58/255),
}
const SVALBARD_GRASS_NIGHT = {
  // Sinai-like navy night — blue sky/haze, readable dormant scrub.
  sky:        new THREE.Color().setRGB(0.02, 0.04, 0.10),
  hazeColor:  new THREE.Vector3(0.06, 0.12, 0.28),
  baseColor:  new THREE.Color().setRGB(16/255, 22/255, 40/255),
  midColor:   new THREE.Color().setRGB(24/255, 34/255, 56/255),
  tipPale:    new THREE.Color().setRGB(38/255, 52/255, 82/255),
  tipBright:  new THREE.Color().setRGB(48/255, 66/255, 102/255),
  specColor:  new THREE.Vector3(0.16, 0.24, 0.44),
  lightMin:   0.34,
  aoMin:      0.10,
  bentBase:   new THREE.Color(12/255, 18/255, 34/255),
  bentMid:    new THREE.Color(20/255, 28/255, 48/255),
  bentTipLo:  new THREE.Color(34/255, 46/255, 74/255),
  bentTipHi:  new THREE.Color(44/255, 60/255, 94/255),
}
const SVALBARD_GRASS_RAIN_DAY = {
  baseColor:  new THREE.Color().setRGB(48/255, 50/255, 38/255),
  midColor:   new THREE.Color().setRGB(58/255, 58/255, 48/255),
  tipPale:    new THREE.Color().setRGB(88/255, 82/255, 54/255),
  tipBright:  new THREE.Color().setRGB(102/255, 92/255, 62/255),
  specColor:  new THREE.Vector3(0.55, 0.60, 0.58),
  lightMin:   0.46,
  aoMin:      0.22,
  bentBase:   new THREE.Color(36/255, 42/255, 32/255),
  bentMid:    new THREE.Color(54/255, 58/255, 40/255),
  bentTipLo:  new THREE.Color(78/255, 72/255, 48/255),
  bentTipHi:  new THREE.Color(92/255, 84/255, 56/255),
}
const SVALBARD_GRASS_RAIN_NIGHT = {
  baseColor:  new THREE.Color().setRGB(14/255, 18/255, 24/255),
  midColor:   new THREE.Color().setRGB(20/255, 24/255, 30/255),
  tipPale:    new THREE.Color().setRGB(30/255, 34/255, 42/255),
  tipBright:  new THREE.Color().setRGB(36/255, 40/255, 48/255),
  specColor:  new THREE.Vector3(0.12, 0.16, 0.22),
  lightMin:   0.12,
  aoMin:      0.05,
  bentBase:   new THREE.Color(10/255, 14/255, 20/255),
  bentMid:    new THREE.Color(18/255, 22/255, 28/255),
  bentTipLo:  new THREE.Color(26/255, 30/255, 38/255),
  bentTipHi:  new THREE.Color(32/255, 36/255, 44/255),
}

// Tiangong — uniform lab crop; natural green, slightly cooler than fescue (not teal).
const TIANGONG_GRASS_DAY = {
  baseColor:  new THREE.Color().setRGB(48/255, 98/255, 52/255),
  midColor:   new THREE.Color().setRGB(62/255, 128/255, 58/255),
  tipPale:    new THREE.Color().setRGB(128/255, 188/255, 108/255),
  tipBright:  new THREE.Color().setRGB(148/255, 204/255, 118/255),
  specColor:  new THREE.Vector3(0.82, 0.96, 0.78),
  lightMin:   0.58,
  aoMin:      0.36,
  bentBase:   new THREE.Color(40/255, 82/255, 42/255),
  bentMid:    new THREE.Color(52/255, 108/255, 50/255),
  bentTipLo:  new THREE.Color(108/255, 168/255, 92/255),
  bentTipHi:  new THREE.Color(128/255, 186/255, 104/255),
}
const TIANGONG_GRASS_NIGHT = {
  // Dark lab Earthshine — still darker than terrestrial SUNNY_NIGHT, but
  // readable under strip lights (slightly lifted from charcoal).
  baseColor:  new THREE.Color().setRGB(28/255, 58/255, 62/255),
  midColor:   new THREE.Color().setRGB(36/255, 72/255, 76/255),
  tipPale:    new THREE.Color().setRGB(58/255, 108/255, 112/255),
  tipBright:  new THREE.Color().setRGB(70/255, 124/255, 128/255),
  specColor:  new THREE.Vector3(0.48, 0.74, 0.88),
  lightMin:   0.46,
  aoMin:      0.24,
  bentBase:   new THREE.Color(22/255, 48/255, 52/255),
  bentMid:    new THREE.Color(30/255, 62/255, 66/255),
  bentTipLo:  new THREE.Color(52/255, 94/255, 100/255),
  bentTipHi:  new THREE.Color(62/255, 108/255, 114/255),
}

// Chernobyl — rust-red overgrown sward (reference: waist-high dead grass).
const CHERNOBYL_GRASS_DAY = {
  sky:        new THREE.Color().setRGB(0.62, 0.58, 0.56),
  hazeColor:  new THREE.Vector3(0.58, 0.52, 0.50),
  baseColor:  new THREE.Color().setRGB(58/255, 22/255, 15/255),
  midColor:   new THREE.Color().setRGB(88/255, 32/255, 20/255),
  tipPale:    new THREE.Color().setRGB(118/255, 44/255, 24/255),
  tipBright:  new THREE.Color().setRGB(136/255, 50/255, 26/255),
  specColor:  new THREE.Vector3(0.68, 0.52, 0.38),
  lightMin:   0.54,
  aoMin:      0.28,
  bentBase:   new THREE.Color(46/255, 18/255, 13/255),
  bentMid:    new THREE.Color(72/255, 28/255, 17/255),
  bentTipLo:  new THREE.Color(98/255, 38/255, 22/255),
  bentTipHi:  new THREE.Color(112/255, 44/255, 24/255),
}
const CHERNOBYL_GRASS_NIGHT = {
  sky:        new THREE.Color().setRGB(0.22, 0.20, 0.24),
  hazeColor:  new THREE.Vector3(0.28, 0.24, 0.26),
  baseColor:  new THREE.Color().setRGB(32/255, 18/255, 16/255),
  midColor:   new THREE.Color().setRGB(42/255, 24/255, 20/255),
  tipPale:    new THREE.Color().setRGB(58/255, 32/255, 26/255),
  tipBright:  new THREE.Color().setRGB(68/255, 38/255, 30/255),
  specColor:  new THREE.Vector3(0.32, 0.22, 0.20),
  lightMin:   0.30,
  aoMin:      0.10,
  bentBase:   new THREE.Color(24/255, 14/255, 12/255),
  bentMid:    new THREE.Color(36/255, 20/255, 16/255),
  bentTipLo:  new THREE.Color(48/255, 28/255, 22/255),
  bentTipHi:  new THREE.Color(58/255, 32/255, 26/255),
}
const CHERNOBYL_GRASS_RAIN_DAY = {
  baseColor:  new THREE.Color().setRGB(50/255, 24/255, 18/255),
  midColor:   new THREE.Color().setRGB(76/255, 30/255, 22/255),
  tipPale:    new THREE.Color().setRGB(102/255, 40/255, 28/255),
  tipBright:  new THREE.Color().setRGB(118/255, 46/255, 30/255),
  specColor:  new THREE.Vector3(0.62, 0.48, 0.38),
  lightMin:   0.44,
  aoMin:      0.20,
  bentBase:   new THREE.Color(44/255, 18/255, 14/255),
  bentMid:    new THREE.Color(68/255, 28/255, 18/255),
  bentTipLo:  new THREE.Color(96/255, 38/255, 24/255),
  bentTipHi:  new THREE.Color(112/255, 44/255, 28/255),
}
const CHERNOBYL_GRASS_RAIN_NIGHT = {
  baseColor:  new THREE.Color().setRGB(26/255, 16/255, 14/255),
  midColor:   new THREE.Color().setRGB(36/255, 22/255, 18/255),
  tipPale:    new THREE.Color().setRGB(48/255, 28/255, 22/255),
  tipBright:  new THREE.Color().setRGB(58/255, 32/255, 26/255),
  specColor:  new THREE.Vector3(0.22, 0.18, 0.16),
  lightMin:   0.22,
  aoMin:      0.08,
  bentBase:   new THREE.Color(20/255, 12/255, 10/255),
  bentMid:    new THREE.Color(30/255, 18/255, 14/255),
  bentTipLo:  new THREE.Color(42/255, 24/255, 18/255),
  bentTipHi:  new THREE.Color(50/255, 28/255, 22/255),
}

export const SUNNY_NIGHT = {
  // Brighter blue night for terrestrial plots (Tiangong keeps its own dark lab).
  sky:        new THREE.Color().setRGB(0.035, 0.055, 0.14),
  groundNear: new THREE.Color().setRGB(0.05, 0.075, 0.145),
  groundFar:  new THREE.Color().setRGB(0.12, 0.18, 0.32),
  hazeColor:  new THREE.Vector3(0.16, 0.22, 0.38),
  baseColor:  new THREE.Color().setRGB(28/255, 48/255, 78/255),
  midColor:   new THREE.Color().setRGB(42/255, 72/255, 112/255),
  tipPale:    new THREE.Color().setRGB(78/255, 122/255, 178/255),
  tipBright:  new THREE.Color().setRGB(98/255, 148/255, 205/255),
  specColor:  new THREE.Vector3(0.28, 0.38, 0.62),
  lightMin:   0.55,
  aoMin:      0.16,
  sunDir:     new THREE.Vector2(-0.45, 0.55),
  sunElev:    0.26,
  bentBase:   new THREE.Color(16/255,  32/255,  58/255),
  bentMid:    new THREE.Color(28/255,  52/255,  88/255),
  bentTipLo:  new THREE.Color(48/255,  82/255, 132/255),
  bentTipHi:  new THREE.Color(62/255, 102/255, 158/255),
}

// Dawn — sunrise: cool residual sky + peach-gold haze / tips (lower light).
export const SUNNY_DAWN = {
  sky:        new THREE.Color().setRGB(0.07, 0.06, 0.11),
  groundNear: new THREE.Color().setRGB(0.032, 0.030, 0.040),
  groundFar:  new THREE.Color().setRGB(0.22, 0.14, 0.16),
  hazeColor:  new THREE.Vector3(0.46, 0.32, 0.28),
  baseColor:  new THREE.Color().setRGB(46/255, 62/255, 40/255),
  midColor:   new THREE.Color().setRGB(80/255, 94/255, 58/255),
  tipPale:    new THREE.Color().setRGB(148/255, 124/255, 96/255),
  tipBright:  new THREE.Color().setRGB(168/255, 138/255, 108/255),
  specColor:  new THREE.Vector3(0.68, 0.52, 0.42),
  lightMin:   0.38,
  aoMin:      0.12,
  // Low sun from the east (+X) — lights Sinai windward / long shadows.
  sunDir:     new THREE.Vector2(0.95, 0.22),
  sunElev:    0.30,
  bentBase:   new THREE.Color(30/255, 34/255, 26/255),
  bentMid:    new THREE.Color(62/255, 70/255, 44/255),
  bentTipLo:  new THREE.Color(118/255, 100/255, 78/255),
  bentTipHi:  new THREE.Color(138/255, 114/255, 90/255),
}

// Dusk — warm sunset gold + cool violet sky cast (softer, lower light).
export const SUNNY_DUSK = {
  sky:        new THREE.Color().setRGB(0.10, 0.08, 0.12),
  groundNear: new THREE.Color().setRGB(0.045, 0.035, 0.05),
  groundFar:  new THREE.Color().setRGB(0.22, 0.14, 0.20),
  hazeColor:  new THREE.Vector3(0.36, 0.26, 0.32),
  baseColor:  new THREE.Color().setRGB(68/255, 58/255, 38/255),
  midColor:   new THREE.Color().setRGB(112/255, 78/255, 52/255),
  tipPale:    new THREE.Color().setRGB(158/255, 105/255, 78/255),
  tipBright:  new THREE.Color().setRGB(178/255, 118/255, 90/255),
  specColor:  new THREE.Vector3(0.72, 0.50, 0.42),
  lightMin:   0.40,
  aoMin:      0.14,
  // Low sun from the west (−X) — lights the opposite dune face from dawn.
  sunDir:     new THREE.Vector2(-0.95, -0.28),
  sunElev:    0.28,
  bentBase:   new THREE.Color(40/255, 28/255, 24/255),
  bentMid:    new THREE.Color(86/255, 58/255, 42/255),
  bentTipLo:  new THREE.Color(138/255, 92/255, 70/255),
  bentTipHi:  new THREE.Color(155/255, 105/255, 80/255),
}

export const RAIN_DAY = {
  sky:        new THREE.Color(0x111a0f),
  groundNear: new THREE.Color(0x0a1209),
  groundFar:  new THREE.Color(0x1a2416),
  hazeColor:  new THREE.Vector3(0.12, 0.15, 0.10),
  baseColor:  new THREE.Color().setRGB(42/255,  72/255,  28/255),
  midColor:   new THREE.Color().setRGB(56/255,  88/255,  38/255),
  tipPale:    new THREE.Color().setRGB(110/255, 148/255, 72/255),
  tipBright:  new THREE.Color().setRGB(128/255, 165/255, 84/255),
  specColor:  new THREE.Vector3(0.55, 0.62, 0.45),
  lightMin:   0.44,
  aoMin:      0.22,
  sunDir:     new THREE.Vector2(0.30, 0.70),
  sunElev:    0.55,
  streakColor: new THREE.Vector3(0.55, 0.62, 0.52),
}

export const RAIN_NIGHT = {
  sky:        new THREE.Color().setRGB(0.02, 0.04, 0.09),
  groundNear: new THREE.Color().setRGB(0.03, 0.05, 0.09),
  groundFar:  new THREE.Color().setRGB(0.08, 0.12, 0.20),
  hazeColor:  new THREE.Vector3(0.10, 0.14, 0.22),
  baseColor:  new THREE.Color().setRGB(18/255,  32/255,  48/255),
  midColor:   new THREE.Color().setRGB(28/255,  48/255,  68/255),
  tipPale:    new THREE.Color().setRGB(42/255,  72/255, 102/255),
  tipBright:  new THREE.Color().setRGB(52/255,  88/255, 122/255),
  specColor:  new THREE.Vector3(0.14, 0.20, 0.34),
  lightMin:   0.34,
  aoMin:      0.08,
  sunDir:     new THREE.Vector2(-0.40, 0.50),
  sunElev:    0.14,
  streakColor: new THREE.Vector3(0.22, 0.30, 0.42),
}

export const RAIN_DAWN = {
  sky:        new THREE.Color().setRGB(0.06, 0.05, 0.07),
  groundNear: new THREE.Color().setRGB(0.04, 0.032, 0.032),
  groundFar:  new THREE.Color().setRGB(0.12, 0.085, 0.08),
  hazeColor:  new THREE.Vector3(0.22, 0.16, 0.14),
  baseColor:  new THREE.Color().setRGB(38/255, 46/255, 34/255),
  midColor:   new THREE.Color().setRGB(60/255, 66/255, 46/255),
  tipPale:    new THREE.Color().setRGB(98/255, 90/255, 68/255),
  tipBright:  new THREE.Color().setRGB(112/255, 100/255, 76/255),
  specColor:  new THREE.Vector3(0.38, 0.32, 0.28),
  lightMin:   0.28,
  aoMin:      0.10,
  sunDir:     new THREE.Vector2(0.92, 0.25),
  sunElev:    0.28,
  bentBase:   new THREE.Color(24/255, 28/255, 22/255),
  bentMid:    new THREE.Color(46/255, 48/255, 36/255),
  bentTipLo:  new THREE.Color(76/255, 70/255, 54/255),
  bentTipHi:  new THREE.Color(88/255, 80/255, 62/255),
  streakColor: new THREE.Vector3(0.30, 0.24, 0.22),
}

export const RAIN_DUSK = {
  sky:        new THREE.Color().setRGB(0.08, 0.04, 0.06),
  groundNear: new THREE.Color().setRGB(0.045, 0.03, 0.032),
  groundFar:  new THREE.Color().setRGB(0.14, 0.08, 0.10),
  hazeColor:  new THREE.Vector3(0.22, 0.12, 0.14),
  baseColor:  new THREE.Color().setRGB(46/255, 42/255, 32/255),
  midColor:   new THREE.Color().setRGB(76/255, 56/255, 42/255),
  tipPale:    new THREE.Color().setRGB(115/255, 85/255, 68/255),
  tipBright:  new THREE.Color().setRGB(128/255, 95/255, 78/255),
  specColor:  new THREE.Vector3(0.48, 0.36, 0.32),
  lightMin:   0.30,
  aoMin:      0.10,
  sunDir:     new THREE.Vector2(-0.90, -0.30),
  sunElev:    0.28,
  bentBase:   new THREE.Color(30/255, 24/255, 20/255),
  bentMid:    new THREE.Color(60/255, 42/255, 34/255),
  bentTipLo:  new THREE.Color(98/255, 70/255, 58/255),
  bentTipHi:  new THREE.Color(112/255, 82/255, 68/255),
  streakColor: new THREE.Vector3(0.34, 0.22, 0.24),
}

SUNNY_DAY.sunDir.normalize()
SUNNY_NIGHT.sunDir.normalize()
SUNNY_DAWN.sunDir.normalize()
SUNNY_DUSK.sunDir.normalize()
RAIN_DAY.sunDir.normalize()
RAIN_NIGHT.sunDir.normalize()
RAIN_DAWN.sunDir.normalize()
RAIN_DUSK.sunDir.normalize()

/**
 * TOD + weather state machine — palettes, applyWeather (day↔night bilinear,
 * then dawn/dusk pull toward their own twilight hues), applyTOD/toggleTOD,
 * toggleWeather. Day and night hues stay locked; cooler dawn and warmer dusk
 * fill the gaps. Audio and DOM side effects are injected as callbacks so this
 * module never imports audio.js or ui.js directly.
 */
export function createWeatherSystem({
  grassMaterial, groundMaterial, rainMat, clipMat, snowMat,
  renderer, fireflyMaterial, fireflyGlowMat,
  setRainInScene, setSnowInScene, setBlizzard,
  onAmbienceForTOD, onTODChanged, onWeatherChanged,
  getPlotView,
}) {
  const DAY_SNAPSHOT = {
    base:      grassMaterial.uniforms.uBaseColor.value.clone(),
    mid:       grassMaterial.uniforms.uMidColor.value.clone(),
    tipPale:   grassMaterial.uniforms.uTipPale.value.clone(),
    tipBright: grassMaterial.uniforms.uTipBright.value.clone(),
    spec:      grassMaterial.uniforms.uSpecColor.value.clone(),
    sunDir:    grassMaterial.uniforms.uSunDir.value.clone(),
    lightMin:  grassMaterial.uniforms.uLightMin.value,
    aoMin:     grassMaterial.uniforms.uAOMin.value,
    sky:       renderer.getClearColor(new THREE.Color()),
    groundNear: groundMaterial.uniforms.uGroundNear.value.clone(),
    groundFar:  groundMaterial.uniforms.uGroundFar.value.clone(),
    bentBase:  grassMaterial.uniforms.uBentBase.value.clone(),
    bentMid:   grassMaterial.uniforms.uBentMid.value.clone(),
    bentTipLo: grassMaterial.uniforms.uBentTipLo.value.clone(),
    bentTipHi: grassMaterial.uniforms.uBentTipHi.value.clone(),
    hazeColor: grassMaterial.uniforms.uHazeColor.value.clone(),
  }

  let isNight = false
  let todT = 0.0
  let dawnT = 0.0
  let duskT = 0.0
  let dawnTarget = 0.0
  let duskTarget = 0.0
  // Plot-specific ground (Everglades / Nullarbor / Sinai) lives in
  // applyWeather — re-run when the view changes or the last plot's soil sticks.
  let lastSoilView = -2
  const TWILIGHT_EASE = 1.2

  let isRain            = false
  let isSnow            = false // cold rain
  let isBlizzard        = false // cold storm
  let isStorm           = false // warm storm (denser rain streaks)
  let rainT             = 0.0
  let rainTransitioning = false
  let rainTransStart    = 0
  const RAIN_TRANS_DUR  = 2000

  let todTransitioning  = false
  let todTransitionT    = 1.0
  const TOD_TRANS_DUR   = 2.0

  let fireflyDelay      = 0.0
  // Exposed as a stable ref object (not a getter) because fireflies.js's
  // updateFireflies() mutates this directly on the rain-fade branch, mirroring
  // index.html's shared top-level `fireflyFadeT` variable.
  const fireflyFadeTRef = { value: 0.0 }

  let transitionFrom = null
  let transitionTo   = null

  function snapshotTOD() {
    const u = grassMaterial.uniforms
    return {
      base:      u.uBaseColor.value.clone(),
      mid:       u.uMidColor.value.clone(),
      tipPale:   u.uTipPale.value.clone(),
      tipBright: u.uTipBright.value.clone(),
      bentBase:  u.uBentBase.value.clone(),
      bentMid:   u.uBentMid.value.clone(),
      bentTipLo: u.uBentTipLo.value.clone(),
      bentTipHi: u.uBentTipHi.value.clone(),
      spec:      u.uSpecColor.value.clone(),
      sunDir:    u.uSunDir.value.clone(),
      lightMin:  u.uLightMin.value,
      aoMin:     u.uAOMin.value,
      sky:       renderer.getClearColor(new THREE.Color()),
      groundNear: groundMaterial.uniforms.uGroundNear.value.clone(),
      groundFar:  groundMaterial.uniforms.uGroundFar.value.clone(),
      hazeColor:  u.uHazeColor.value.clone(),
    }
  }

  const _wSunny = new THREE.Color()
  const _wRain  = new THREE.Color()
  const _wFinal = new THREE.Color()
  const _wTw    = new THREE.Color()
  const _wVecSunny = new THREE.Vector3()
  const _wVecRain  = new THREE.Vector3()
  const _wVecTw    = new THREE.Vector3()
  const _wSunSunny = new THREE.Vector2()
  const _wSunRain  = new THREE.Vector2()
  const _wSunTw    = new THREE.Vector2()
  const _rainFogDay   = new THREE.Vector3(0.38, 0.42, 0.34)
  const _rainFogNight = new THREE.Vector3(0.28, 0.32, 0.42)
  const _rainFogDawn  = new THREE.Vector3(0.34, 0.28, 0.38)
  const _rainFogDusk  = new THREE.Vector3(0.42, 0.30, 0.26)
  const _blizzardWhite = new THREE.Vector3(0.97, 0.98, 1.0)

  // Pull toward cooler dawn and/or warmer dusk (rain-aware).
  function mixBridgeColor(c, sunnyDawn, rainDawn, sunnyDusk, rainDusk) {
    if (dawnT > 0) {
      _wTw.lerpColors(sunnyDawn, rainDawn, rainT)
      c.lerp(_wTw, dawnT)
    }
    if (duskT > 0) {
      _wTw.lerpColors(sunnyDusk, rainDusk, rainT)
      c.lerp(_wTw, duskT)
    }
  }

  function mixBridgeVec(v, sunnyDawn, rainDawn, sunnyDusk, rainDusk) {
    if (dawnT > 0) {
      _wVecTw.lerpVectors(sunnyDawn, rainDawn, rainT)
      v.lerp(_wVecTw, dawnT)
    }
    if (duskT > 0) {
      _wVecTw.lerpVectors(sunnyDusk, rainDusk, rainT)
      v.lerp(_wVecTw, duskT)
    }
  }

  function mixBridgeScalar(v, sunnyDawn, rainDawn, sunnyDusk, rainDusk) {
    if (dawnT > 0) {
      const d = sunnyDawn + (rainDawn - sunnyDawn) * rainT
      v = v + (d - v) * dawnT
    }
    if (duskT > 0) {
      const d = sunnyDusk + (rainDusk - sunnyDusk) * rainT
      v = v + (d - v) * duskT
    }
    return v
  }

  function applyWeather() {
    const t = todT
    const r = rainT
    const u = grassMaterial.uniforms

    _wSunny.lerpColors(SUNNY_DAY.sky, SUNNY_NIGHT.sky, t)
    _wRain.lerpColors(RAIN_DAY.sky, RAIN_NIGHT.sky, t)
    _wFinal.lerpColors(_wSunny, _wRain, r)
    mixBridgeColor(_wFinal, SUNNY_DAWN.sky, RAIN_DAWN.sky, SUNNY_DUSK.sky, RAIN_DUSK.sky)
    if (getPlotView?.() === 4) {
      _wSunny.lerpColors(SVALBARD_GRASS_DAY.sky, SVALBARD_GRASS_NIGHT.sky, t)
      _wRain.lerpColors(SVALBARD_GRASS_DAY.sky, SVALBARD_GRASS_NIGHT.sky, t)
      _wFinal.lerpColors(_wSunny, _wRain, r)
      // Restore twilight after day↔night override (refs: warm horizon sky).
      if (dawnT > 0) _wFinal.lerp(SVALBARD_DAWN_SKY, dawnT * 0.88)
      if (duskT > 0) _wFinal.lerp(SVALBARD_DUSK_SKY, duskT * 0.88)
    }
    // Nullarbor — clear cerulean day + Sinai-style twilight / night sky bridges.
    if (getPlotView?.() === 3) {
      _wSunny.lerpColors(NULLARBOR_SCRUB_DAY.sky, NULLARBOR_SCRUB_NIGHT.sky, t)
      _wRain.lerpColors(NULLARBOR_SCRUB_DAY.sky, NULLARBOR_SCRUB_NIGHT.sky, t)
      _wFinal.lerpColors(_wSunny, _wRain, r)
      if (dawnT > 0) _wFinal.lerp(NULLARBOR_DAWN_SKY, dawnT * 0.85)
      if (duskT > 0) _wFinal.lerp(NULLARBOR_DUSK_SKY, duskT * 0.85)
      const nightAmt = t * (1.0 - Math.max(dawnT, duskT))
      if (nightAmt > 0) _wFinal.lerp(NULLARBOR_NIGHT_SKY, nightAmt * 0.96)
    }
    // Sinai dawn/dusk — plot-only sky bridges (other plots keep global twilight).
    if (getPlotView?.() === 5 && dawnT > 0) {
      _wFinal.lerp(SINAI_DAWN_SKY, dawnT * 0.85)
    }
    if (getPlotView?.() === 5 && duskT > 0) {
      _wFinal.lerp(SINAI_DUSK_SKY, duskT * 0.85)
    }
    if (getPlotView?.() === 5) {
      const nightAmt = t * (1.0 - Math.max(dawnT, duskT))
      if (nightAmt > 0) _wFinal.lerp(SINAI_NIGHT_SKY, nightAmt * 0.96)
    }
    // Tiangong — void beyond the grow bed must read black, not dark-green sky.
    if (getPlotView?.() === 7) {
      _wFinal.setRGB(0, 0, 0)
    }
    renderer.setClearColor(_wFinal)
    // Everglades water sky is authored below (TOD bridge); other plots leave
    // uWaterSkyColor at its day default (water off).

    _wSunny.lerpColors(SUNNY_DAY.groundNear, SUNNY_NIGHT.groundNear, t)
    _wRain.lerpColors(RAIN_DAY.groundNear, RAIN_NIGHT.groundNear, t)
    groundMaterial.uniforms.uGroundNear.value.lerpColors(_wSunny, _wRain, r)
    mixBridgeColor(groundMaterial.uniforms.uGroundNear.value,
      SUNNY_DAWN.groundNear, RAIN_DAWN.groundNear, SUNNY_DUSK.groundNear, RAIN_DUSK.groundNear)

    _wSunny.lerpColors(SUNNY_DAY.groundFar, SUNNY_NIGHT.groundFar, t)
    _wRain.lerpColors(RAIN_DAY.groundFar, RAIN_NIGHT.groundFar, t)
    groundMaterial.uniforms.uGroundFar.value.lerpColors(_wSunny, _wRain, r)
    mixBridgeColor(groundMaterial.uniforms.uGroundFar.value,
      SUNNY_DAWN.groundFar, RAIN_DAWN.groundFar, SUNNY_DUSK.groundFar, RAIN_DUSK.groundFar)

    // Everglades: replace the green fescue floor with rich peat/soil so dry
    // islands and pool edges sit with the water instead of a dark lawn.
    if (getPlotView?.() === 2) {
      _wSunny.lerpColors(EVERGLADES_SOIL_DAY.near, EVERGLADES_SOIL_NIGHT.near, t)
      _wRain.lerpColors(EVERGLADES_SOIL_RAIN_DAY.near, EVERGLADES_SOIL_RAIN_NIGHT.near, t)
      groundMaterial.uniforms.uGroundNear.value.lerpColors(_wSunny, _wRain, r)
      _wSunny.lerpColors(EVERGLADES_SOIL_DAY.far, EVERGLADES_SOIL_NIGHT.far, t)
      _wRain.lerpColors(EVERGLADES_SOIL_RAIN_DAY.far, EVERGLADES_SOIL_RAIN_NIGHT.far, t)
      groundMaterial.uniforms.uGroundFar.value.lerpColors(_wSunny, _wRain, r)

      // Standing water body / sky-in-water / bed — same dawn·dusk·night pattern
      // as Nullarbor soil (hold day through twilight night-edge, then bridge).
      const waterT = t * (1.0 - Math.max(dawnT, duskT) * 0.92)
      _wSunny.lerpColors(EVERGLADES_WATER_DAY.deep, EVERGLADES_WATER_NIGHT.deep, waterT)
      _wRain.lerpColors(EVERGLADES_WATER_RAIN_DAY.deep, EVERGLADES_WATER_RAIN_NIGHT.deep, waterT)
      groundMaterial.uniforms.uDeepWaterColor.value.lerpColors(_wSunny, _wRain, r)
      _wSunny.lerpColors(EVERGLADES_WATER_DAY.sky, EVERGLADES_WATER_NIGHT.sky, waterT)
      _wRain.lerpColors(EVERGLADES_WATER_RAIN_DAY.sky, EVERGLADES_WATER_RAIN_NIGHT.sky, waterT)
      groundMaterial.uniforms.uWaterSkyColor.value.lerpColors(_wSunny, _wRain, r)
      _wSunny.lerpColors(EVERGLADES_WATER_DAY.bed, EVERGLADES_WATER_NIGHT.bed, waterT)
      _wRain.lerpColors(EVERGLADES_WATER_RAIN_DAY.bed, EVERGLADES_WATER_RAIN_NIGHT.bed, waterT)
      groundMaterial.uniforms.uBedColor.value.lerpColors(_wSunny, _wRain, r)
      const specDay = EVERGLADES_WATER_DAY.spec + (EVERGLADES_WATER_RAIN_DAY.spec - EVERGLADES_WATER_DAY.spec) * r
      const specNight = EVERGLADES_WATER_NIGHT.spec + (EVERGLADES_WATER_RAIN_NIGHT.spec - EVERGLADES_WATER_NIGHT.spec) * r
      let spec = specDay + (specNight - specDay) * waterT
      if (dawnT > 0) {
        groundMaterial.uniforms.uDeepWaterColor.value.lerp(EVERGLADES_WATER_DAWN.deep, dawnT * 0.85)
        groundMaterial.uniforms.uWaterSkyColor.value.lerp(EVERGLADES_WATER_DAWN.sky, dawnT * 0.85)
        groundMaterial.uniforms.uBedColor.value.lerp(EVERGLADES_WATER_DAWN.bed, dawnT * 0.82)
        spec = spec + (EVERGLADES_WATER_DAWN.spec - spec) * dawnT * 0.85
      }
      if (duskT > 0) {
        groundMaterial.uniforms.uDeepWaterColor.value.lerp(EVERGLADES_WATER_DUSK.deep, duskT * 0.85)
        groundMaterial.uniforms.uWaterSkyColor.value.lerp(EVERGLADES_WATER_DUSK.sky, duskT * 0.85)
        groundMaterial.uniforms.uBedColor.value.lerp(EVERGLADES_WATER_DUSK.bed, duskT * 0.82)
        spec = spec + (EVERGLADES_WATER_DUSK.spec - spec) * duskT * 0.85
      }
      groundMaterial.uniforms.uWaterSpecStrength.value = spec
      // Star glints on water — follow night amount; rain mostly kills them.
      groundMaterial.uniforms.uStarReflect.value = waterT * waterT * (1.0 - r * 0.9)
    } else if (groundMaterial.uniforms.uStarReflect) {
      groundMaterial.uniforms.uStarReflect.value = 0
    }

    // Nullarbor: terracotta plain with Sinai-style dawn / dusk / night bridges.
    if (getPlotView?.() === 3) {
      const soilT = t * (1.0 - Math.max(dawnT, duskT) * 0.92)
      _wSunny.lerpColors(NULLARBOR_SOIL_DAY.near, NULLARBOR_SOIL_NIGHT.near, soilT)
      _wRain.lerpColors(NULLARBOR_SOIL_RAIN_DAY.near, NULLARBOR_SOIL_RAIN_NIGHT.near, soilT)
      groundMaterial.uniforms.uGroundNear.value.lerpColors(_wSunny, _wRain, r)
      _wSunny.lerpColors(NULLARBOR_SOIL_DAY.far, NULLARBOR_SOIL_NIGHT.far, soilT)
      _wRain.lerpColors(NULLARBOR_SOIL_RAIN_DAY.far, NULLARBOR_SOIL_RAIN_NIGHT.far, soilT)
      groundMaterial.uniforms.uGroundFar.value.lerpColors(_wSunny, _wRain, r)
      if (dawnT > 0) {
        groundMaterial.uniforms.uGroundNear.value.lerp(NULLARBOR_SOIL_DAWN.near, dawnT * 0.82)
        groundMaterial.uniforms.uGroundFar.value.lerp(NULLARBOR_SOIL_DAWN.far, dawnT * 0.82)
      }
      if (duskT > 0) {
        groundMaterial.uniforms.uGroundNear.value.lerp(NULLARBOR_SOIL_DUSK.near, duskT * 0.82)
        groundMaterial.uniforms.uGroundFar.value.lerp(NULLARBOR_SOIL_DUSK.far, duskT * 0.82)
      }
    }

    // Sinai: peach-ochre sand bridging sunrise / sunset twilight hues.
    // Hold day soil through dawn/dusk night-edge, then tint so twilight
    // actually reads on sand (generic ground bridge is overwritten).
    if (getPlotView?.() === 5) {
      const soilT = t * (1.0 - Math.max(dawnT, duskT) * 0.92)
      _wSunny.lerpColors(SINAI_SOIL_DAY.near, SINAI_SOIL_NIGHT.near, soilT)
      _wRain.lerpColors(SINAI_SOIL_RAIN_DAY.near, SINAI_SOIL_RAIN_NIGHT.near, soilT)
      groundMaterial.uniforms.uGroundNear.value.lerpColors(_wSunny, _wRain, r)
      _wSunny.lerpColors(SINAI_SOIL_DAY.far, SINAI_SOIL_NIGHT.far, soilT)
      _wRain.lerpColors(SINAI_SOIL_RAIN_DAY.far, SINAI_SOIL_RAIN_NIGHT.far, soilT)
      groundMaterial.uniforms.uGroundFar.value.lerpColors(_wSunny, _wRain, r)
      if (dawnT > 0) {
        groundMaterial.uniforms.uGroundNear.value.lerp(SINAI_SOIL_DAWN.near, dawnT * 0.82)
        groundMaterial.uniforms.uGroundFar.value.lerp(SINAI_SOIL_DAWN.far, dawnT * 0.82)
      }
      if (duskT > 0) {
        groundMaterial.uniforms.uGroundNear.value.lerp(SINAI_SOIL_DUSK.near, duskT * 0.82)
        groundMaterial.uniforms.uGroundFar.value.lerp(SINAI_SOIL_DUSK.far, duskT * 0.82)
      }
    }

    // Svalbard: straw-brown tussock floor; patchy snow mixed in ground shader.
    if (getPlotView?.() === 4) {
      _wSunny.lerpColors(SVALBARD_SOIL_DAY.near, SVALBARD_SOIL_NIGHT.near, t)
      _wRain.lerpColors(SVALBARD_SOIL_RAIN_DAY.near, SVALBARD_SOIL_RAIN_NIGHT.near, t)
      groundMaterial.uniforms.uGroundNear.value.lerpColors(_wSunny, _wRain, r)
      _wSunny.lerpColors(SVALBARD_SOIL_DAY.far, SVALBARD_SOIL_NIGHT.far, t)
      _wRain.lerpColors(SVALBARD_SOIL_RAIN_DAY.far, SVALBARD_SOIL_RAIN_NIGHT.far, t)
      groundMaterial.uniforms.uGroundFar.value.lerpColors(_wSunny, _wRain, r)
    }

    _wVecSunny.lerpVectors(SUNNY_DAY.hazeColor, SUNNY_NIGHT.hazeColor, t)
    _wVecRain.lerpVectors(RAIN_DAY.hazeColor, RAIN_NIGHT.hazeColor, t)
    u.uHazeColor.value.lerpVectors(_wVecSunny, _wVecRain, r)
    mixBridgeVec(u.uHazeColor.value,
      SUNNY_DAWN.hazeColor, RAIN_DAWN.hazeColor, SUNNY_DUSK.hazeColor, RAIN_DUSK.hazeColor)
    if (getPlotView?.() === 5 && dawnT > 0) {
      u.uHazeColor.value.lerp(SINAI_DAWN_HAZE, dawnT * 0.85)
    }
    if (getPlotView?.() === 5 && duskT > 0) {
      u.uHazeColor.value.lerp(SINAI_DUSK_HAZE, duskT * 0.85)
    }
    if (getPlotView?.() === 5) {
      const nightAmt = t * (1.0 - Math.max(dawnT, duskT))
      if (nightAmt > 0) u.uHazeColor.value.lerp(SINAI_NIGHT_HAZE, nightAmt * 0.92)
    }

    _wSunny.lerpColors(SUNNY_DAY.baseColor, SUNNY_NIGHT.baseColor, t)
    _wRain.lerpColors(RAIN_DAY.baseColor, RAIN_NIGHT.baseColor, t)
    _wFinal.lerpColors(_wSunny, _wRain, r)
    mixBridgeColor(_wFinal, SUNNY_DAWN.baseColor, RAIN_DAWN.baseColor, SUNNY_DUSK.baseColor, RAIN_DUSK.baseColor)
    u.uBaseColor.value.set(_wFinal.r, _wFinal.g, _wFinal.b)

    _wSunny.lerpColors(SUNNY_DAY.midColor, SUNNY_NIGHT.midColor, t)
    _wRain.lerpColors(RAIN_DAY.midColor, RAIN_NIGHT.midColor, t)
    _wFinal.lerpColors(_wSunny, _wRain, r)
    mixBridgeColor(_wFinal, SUNNY_DAWN.midColor, RAIN_DAWN.midColor, SUNNY_DUSK.midColor, RAIN_DUSK.midColor)
    u.uMidColor.value.set(_wFinal.r, _wFinal.g, _wFinal.b)

    _wSunny.lerpColors(SUNNY_DAY.tipPale, SUNNY_NIGHT.tipPale, t)
    _wRain.lerpColors(RAIN_DAY.tipPale, RAIN_NIGHT.tipPale, t)
    _wFinal.lerpColors(_wSunny, _wRain, r)
    mixBridgeColor(_wFinal, SUNNY_DAWN.tipPale, RAIN_DAWN.tipPale, SUNNY_DUSK.tipPale, RAIN_DUSK.tipPale)
    u.uTipPale.value.set(_wFinal.r, _wFinal.g, _wFinal.b)

    _wSunny.lerpColors(SUNNY_DAY.tipBright, SUNNY_NIGHT.tipBright, t)
    _wRain.lerpColors(RAIN_DAY.tipBright, RAIN_NIGHT.tipBright, t)
    _wFinal.lerpColors(_wSunny, _wRain, r)
    mixBridgeColor(_wFinal, SUNNY_DAWN.tipBright, RAIN_DAWN.tipBright, SUNNY_DUSK.tipBright, RAIN_DUSK.tipBright)
    u.uTipBright.value.set(_wFinal.r, _wFinal.g, _wFinal.b)

    _wVecSunny.lerpVectors(SUNNY_DAY.specColor, SUNNY_NIGHT.specColor, t)
    _wVecRain.lerpVectors(RAIN_DAY.specColor, RAIN_NIGHT.specColor, t)
    u.uSpecColor.value.lerpVectors(_wVecSunny, _wVecRain, r)
    mixBridgeVec(u.uSpecColor.value,
      SUNNY_DAWN.specColor, RAIN_DAWN.specColor, SUNNY_DUSK.specColor, RAIN_DUSK.specColor)
    // Sinai night — dark navy scrub so blades don't glow against moonlit dunes.
    // uBaseColor is a Vector3 — must not Vector3.lerp(Color) (writes NaN → black).
    if (getPlotView?.() === 5) {
      const nightAmt = t * (1.0 - Math.max(dawnT, duskT))
      if (nightAmt > 0) {
        const w = nightAmt * 0.9
        _wFinal.setRGB(u.uBaseColor.value.x, u.uBaseColor.value.y, u.uBaseColor.value.z)
        _wFinal.lerp(SINAI_GRASS_NIGHT.baseColor, w)
        u.uBaseColor.value.set(_wFinal.r, _wFinal.g, _wFinal.b)
        _wFinal.setRGB(u.uMidColor.value.x, u.uMidColor.value.y, u.uMidColor.value.z)
        _wFinal.lerp(SINAI_GRASS_NIGHT.midColor, w)
        u.uMidColor.value.set(_wFinal.r, _wFinal.g, _wFinal.b)
        _wFinal.setRGB(u.uTipPale.value.x, u.uTipPale.value.y, u.uTipPale.value.z)
        _wFinal.lerp(SINAI_GRASS_NIGHT.tipPale, w)
        u.uTipPale.value.set(_wFinal.r, _wFinal.g, _wFinal.b)
        _wFinal.setRGB(u.uTipBright.value.x, u.uTipBright.value.y, u.uTipBright.value.z)
        _wFinal.lerp(SINAI_GRASS_NIGHT.tipBright, w)
        u.uTipBright.value.set(_wFinal.r, _wFinal.g, _wFinal.b)
        u.uSpecColor.value.lerp(SINAI_GRASS_NIGHT.specColor, w)
      }
    }
    // Stream surface (brief-stream-surface.md) — reuses grass's own
    // already-TOD/weather-tuned specular colour for the water's sun glint,
    // so it tracks day/dusk/night/rain without a second palette to tune.
    groundMaterial.uniforms.uWaterSpecColor.value.copy(u.uSpecColor.value)

    // Bent follows the same day↔night→bridge path (clips share these).
    u.uBentBase.value.lerpColors(DAY_SNAPSHOT.bentBase, SUNNY_NIGHT.bentBase, t)
    mixBridgeColor(u.uBentBase.value,
      SUNNY_DAWN.bentBase, RAIN_DAWN.bentBase, SUNNY_DUSK.bentBase, RAIN_DUSK.bentBase)
    u.uBentMid.value.lerpColors(DAY_SNAPSHOT.bentMid, SUNNY_NIGHT.bentMid, t)
    mixBridgeColor(u.uBentMid.value,
      SUNNY_DAWN.bentMid, RAIN_DAWN.bentMid, SUNNY_DUSK.bentMid, RAIN_DUSK.bentMid)
    u.uBentTipLo.value.lerpColors(DAY_SNAPSHOT.bentTipLo, SUNNY_NIGHT.bentTipLo, t)
    mixBridgeColor(u.uBentTipLo.value,
      SUNNY_DAWN.bentTipLo, RAIN_DAWN.bentTipLo, SUNNY_DUSK.bentTipLo, RAIN_DUSK.bentTipLo)
    u.uBentTipHi.value.lerpColors(DAY_SNAPSHOT.bentTipHi, SUNNY_NIGHT.bentTipHi, t)
    mixBridgeColor(u.uBentTipHi.value,
      SUNNY_DAWN.bentTipHi, RAIN_DAWN.bentTipHi, SUNNY_DUSK.bentTipHi, RAIN_DUSK.bentTipHi)

    const sunnyLight = SUNNY_DAY.lightMin + (SUNNY_NIGHT.lightMin - SUNNY_DAY.lightMin) * t
    const rainLight  = RAIN_DAY.lightMin  + (RAIN_NIGHT.lightMin  - RAIN_DAY.lightMin)  * t
    u.uLightMin.value = mixBridgeScalar(
      sunnyLight + (rainLight - sunnyLight) * r,
      SUNNY_DAWN.lightMin, RAIN_DAWN.lightMin, SUNNY_DUSK.lightMin, RAIN_DUSK.lightMin,
    )
    // Sinai day: heavier lee contrast. Sinai night: deep navy ambient
    // (ref moonlit dunes — much darker than bright terrestrial night).
    if (getPlotView?.() === 5) {
      const dayShadow = (1 - Math.max(dawnT, duskT)) * (1 - t)
      const nightDark = t * (1 - Math.max(dawnT, duskT))
      u.uLightMin.value *= 1 - 0.10 * dayShadow
      u.uLightMin.value *= 1 - 0.58 * nightDark
    }

    const sunnyAO = SUNNY_DAY.aoMin + (SUNNY_NIGHT.aoMin - SUNNY_DAY.aoMin) * t
    const rainAO  = RAIN_DAY.aoMin  + (RAIN_NIGHT.aoMin  - RAIN_DAY.aoMin)  * t
    u.uAOMin.value = mixBridgeScalar(
      sunnyAO + (rainAO - sunnyAO) * r,
      SUNNY_DAWN.aoMin, RAIN_DAWN.aoMin, SUNNY_DUSK.aoMin, RAIN_DUSK.aoMin,
    )

    // Svalbard: dormant straw sward replaces fescue green on view 4 only.
    if (getPlotView?.() === 4) {
      _wSunny.lerpColors(SVALBARD_GRASS_DAY.baseColor, SVALBARD_GRASS_NIGHT.baseColor, t)
      _wRain.lerpColors(SVALBARD_GRASS_RAIN_DAY.baseColor, SVALBARD_GRASS_RAIN_NIGHT.baseColor, t)
      _wFinal.lerpColors(_wSunny, _wRain, r)
      u.uBaseColor.value.set(_wFinal.r, _wFinal.g, _wFinal.b)

      _wSunny.lerpColors(SVALBARD_GRASS_DAY.midColor, SVALBARD_GRASS_NIGHT.midColor, t)
      _wRain.lerpColors(SVALBARD_GRASS_RAIN_DAY.midColor, SVALBARD_GRASS_RAIN_NIGHT.midColor, t)
      _wFinal.lerpColors(_wSunny, _wRain, r)
      u.uMidColor.value.set(_wFinal.r, _wFinal.g, _wFinal.b)

      _wSunny.lerpColors(SVALBARD_GRASS_DAY.tipPale, SVALBARD_GRASS_NIGHT.tipPale, t)
      _wRain.lerpColors(SVALBARD_GRASS_RAIN_DAY.tipPale, SVALBARD_GRASS_RAIN_NIGHT.tipPale, t)
      _wFinal.lerpColors(_wSunny, _wRain, r)
      u.uTipPale.value.set(_wFinal.r, _wFinal.g, _wFinal.b)

      _wSunny.lerpColors(SVALBARD_GRASS_DAY.tipBright, SVALBARD_GRASS_NIGHT.tipBright, t)
      _wRain.lerpColors(SVALBARD_GRASS_RAIN_DAY.tipBright, SVALBARD_GRASS_RAIN_NIGHT.tipBright, t)
      _wFinal.lerpColors(_wSunny, _wRain, r)
      u.uTipBright.value.set(_wFinal.r, _wFinal.g, _wFinal.b)

      _wVecSunny.lerpVectors(SVALBARD_GRASS_DAY.specColor, SVALBARD_GRASS_NIGHT.specColor, t)
      _wVecRain.lerpVectors(SVALBARD_GRASS_RAIN_DAY.specColor, SVALBARD_GRASS_RAIN_NIGHT.specColor, t)
      u.uSpecColor.value.lerpVectors(_wVecSunny, _wVecRain, r)

      u.uBentBase.value.lerpColors(SVALBARD_GRASS_DAY.bentBase, SVALBARD_GRASS_NIGHT.bentBase, t)
      u.uBentMid.value.lerpColors(SVALBARD_GRASS_DAY.bentMid, SVALBARD_GRASS_NIGHT.bentMid, t)
      u.uBentTipLo.value.lerpColors(SVALBARD_GRASS_DAY.bentTipLo, SVALBARD_GRASS_NIGHT.bentTipLo, t)
      u.uBentTipHi.value.lerpColors(SVALBARD_GRASS_DAY.bentTipHi, SVALBARD_GRASS_NIGHT.bentTipHi, t)

      const svLight = SVALBARD_GRASS_DAY.lightMin
        + (SVALBARD_GRASS_NIGHT.lightMin - SVALBARD_GRASS_DAY.lightMin) * t
      const svRainLight = SVALBARD_GRASS_RAIN_DAY.lightMin
        + (SVALBARD_GRASS_RAIN_NIGHT.lightMin - SVALBARD_GRASS_RAIN_DAY.lightMin) * t
      u.uLightMin.value = svLight + (svRainLight - svLight) * r

      const svAO = SVALBARD_GRASS_DAY.aoMin
        + (SVALBARD_GRASS_NIGHT.aoMin - SVALBARD_GRASS_DAY.aoMin) * t
      const svRainAO = SVALBARD_GRASS_RAIN_DAY.aoMin
        + (SVALBARD_GRASS_RAIN_NIGHT.aoMin - SVALBARD_GRASS_RAIN_DAY.aoMin) * t
      u.uAOMin.value = svAO + (svRainAO - svAO) * r

      _wVecSunny.lerpVectors(SVALBARD_GRASS_DAY.hazeColor, SVALBARD_GRASS_NIGHT.hazeColor, t)
      _wVecRain.lerpVectors(SVALBARD_GRASS_DAY.hazeColor, SVALBARD_GRASS_NIGHT.hazeColor, t)
      u.uHazeColor.value.lerpVectors(_wVecSunny, _wVecRain, r)
      if (dawnT > 0) u.uHazeColor.value.lerp(SVALBARD_DAWN_HAZE, dawnT * 0.90)
      if (duskT > 0) u.uHazeColor.value.lerp(SVALBARD_DUSK_HAZE, duskT * 0.90)

      groundMaterial.uniforms.uWaterSpecColor.value.copy(u.uSpecColor.value)
    }

    // Chernobyl: rust-red overgrown sward on view 6 only.
    if (getPlotView?.() === 6) {
      _wSunny.lerpColors(CHERNOBYL_GRASS_DAY.baseColor, CHERNOBYL_GRASS_NIGHT.baseColor, t)
      _wRain.lerpColors(CHERNOBYL_GRASS_RAIN_DAY.baseColor, CHERNOBYL_GRASS_RAIN_NIGHT.baseColor, t)
      _wFinal.lerpColors(_wSunny, _wRain, r)
      u.uBaseColor.value.set(_wFinal.r, _wFinal.g, _wFinal.b)

      _wSunny.lerpColors(CHERNOBYL_GRASS_DAY.midColor, CHERNOBYL_GRASS_NIGHT.midColor, t)
      _wRain.lerpColors(CHERNOBYL_GRASS_RAIN_DAY.midColor, CHERNOBYL_GRASS_RAIN_NIGHT.midColor, t)
      _wFinal.lerpColors(_wSunny, _wRain, r)
      u.uMidColor.value.set(_wFinal.r, _wFinal.g, _wFinal.b)

      _wSunny.lerpColors(CHERNOBYL_GRASS_DAY.tipPale, CHERNOBYL_GRASS_NIGHT.tipPale, t)
      _wRain.lerpColors(CHERNOBYL_GRASS_RAIN_DAY.tipPale, CHERNOBYL_GRASS_RAIN_NIGHT.tipPale, t)
      _wFinal.lerpColors(_wSunny, _wRain, r)
      u.uTipPale.value.set(_wFinal.r, _wFinal.g, _wFinal.b)

      _wSunny.lerpColors(CHERNOBYL_GRASS_DAY.tipBright, CHERNOBYL_GRASS_NIGHT.tipBright, t)
      _wRain.lerpColors(CHERNOBYL_GRASS_RAIN_DAY.tipBright, CHERNOBYL_GRASS_RAIN_NIGHT.tipBright, t)
      _wFinal.lerpColors(_wSunny, _wRain, r)
      u.uTipBright.value.set(_wFinal.r, _wFinal.g, _wFinal.b)

      _wVecSunny.lerpVectors(CHERNOBYL_GRASS_DAY.specColor, CHERNOBYL_GRASS_NIGHT.specColor, t)
      _wVecRain.lerpVectors(CHERNOBYL_GRASS_RAIN_DAY.specColor, CHERNOBYL_GRASS_RAIN_NIGHT.specColor, t)
      u.uSpecColor.value.lerpVectors(_wVecSunny, _wVecRain, r)

      u.uBentBase.value.lerpColors(CHERNOBYL_GRASS_DAY.bentBase, CHERNOBYL_GRASS_NIGHT.bentBase, t)
      u.uBentMid.value.lerpColors(CHERNOBYL_GRASS_DAY.bentMid, CHERNOBYL_GRASS_NIGHT.bentMid, t)
      u.uBentTipLo.value.lerpColors(CHERNOBYL_GRASS_DAY.bentTipLo, CHERNOBYL_GRASS_NIGHT.bentTipLo, t)
      u.uBentTipHi.value.lerpColors(CHERNOBYL_GRASS_DAY.bentTipHi, CHERNOBYL_GRASS_NIGHT.bentTipHi, t)

      const cbLight = CHERNOBYL_GRASS_DAY.lightMin
        + (CHERNOBYL_GRASS_NIGHT.lightMin - CHERNOBYL_GRASS_DAY.lightMin) * t
      const cbRainLight = CHERNOBYL_GRASS_RAIN_DAY.lightMin
        + (CHERNOBYL_GRASS_RAIN_NIGHT.lightMin - CHERNOBYL_GRASS_RAIN_DAY.lightMin) * t
      u.uLightMin.value = cbLight + (cbRainLight - cbLight) * r

      const cbAO = CHERNOBYL_GRASS_DAY.aoMin
        + (CHERNOBYL_GRASS_NIGHT.aoMin - CHERNOBYL_GRASS_DAY.aoMin) * t
      const cbRainAO = CHERNOBYL_GRASS_RAIN_DAY.aoMin
        + (CHERNOBYL_GRASS_RAIN_NIGHT.aoMin - CHERNOBYL_GRASS_RAIN_DAY.aoMin) * t
      u.uAOMin.value = cbAO + (cbRainAO - cbAO) * r

      _wSunny.lerpColors(CHERNOBYL_GRASS_DAY.sky, CHERNOBYL_GRASS_NIGHT.sky, t)
      _wRain.lerpColors(CHERNOBYL_GRASS_DAY.sky, CHERNOBYL_GRASS_NIGHT.sky, t)
      _wFinal.lerpColors(_wSunny, _wRain, r)
      renderer.setClearColor(_wFinal)

      _wVecSunny.lerpVectors(CHERNOBYL_GRASS_DAY.hazeColor, CHERNOBYL_GRASS_NIGHT.hazeColor, t)
      _wVecRain.lerpVectors(CHERNOBYL_GRASS_DAY.hazeColor, CHERNOBYL_GRASS_NIGHT.hazeColor, t)
      u.uHazeColor.value.lerpVectors(_wVecSunny, _wVecRain, r)

      groundMaterial.uniforms.uWaterSpecColor.value.copy(u.uSpecColor.value)
    }

    // Nullarbor: dusty sage scrub + pale horizon haze (refs).
    // Hold day scrub through twilight (like soil), then soft dawn/dusk tip cast.
    if (getPlotView?.() === 3) {
      const scrubT = t * (1.0 - Math.max(dawnT, duskT) * 0.92)
      _wSunny.lerpColors(NULLARBOR_SCRUB_DAY.baseColor, NULLARBOR_SCRUB_NIGHT.baseColor, scrubT)
      _wRain.lerpColors(NULLARBOR_SCRUB_RAIN_DAY.baseColor, NULLARBOR_SCRUB_RAIN_NIGHT.baseColor, scrubT)
      _wFinal.lerpColors(_wSunny, _wRain, r)
      if (dawnT > 0) _wFinal.lerp(NULLARBOR_SCRUB_DAWN.baseColor, dawnT * 0.48)
      if (duskT > 0) _wFinal.lerp(NULLARBOR_SCRUB_DUSK.baseColor, duskT * 0.48)
      u.uBaseColor.value.set(_wFinal.r, _wFinal.g, _wFinal.b)

      _wSunny.lerpColors(NULLARBOR_SCRUB_DAY.midColor, NULLARBOR_SCRUB_NIGHT.midColor, scrubT)
      _wRain.lerpColors(NULLARBOR_SCRUB_RAIN_DAY.midColor, NULLARBOR_SCRUB_RAIN_NIGHT.midColor, scrubT)
      _wFinal.lerpColors(_wSunny, _wRain, r)
      if (dawnT > 0) _wFinal.lerp(NULLARBOR_SCRUB_DAWN.midColor, dawnT * 0.52)
      if (duskT > 0) _wFinal.lerp(NULLARBOR_SCRUB_DUSK.midColor, duskT * 0.52)
      u.uMidColor.value.set(_wFinal.r, _wFinal.g, _wFinal.b)

      _wSunny.lerpColors(NULLARBOR_SCRUB_DAY.tipPale, NULLARBOR_SCRUB_NIGHT.tipPale, scrubT)
      _wRain.lerpColors(NULLARBOR_SCRUB_RAIN_DAY.tipPale, NULLARBOR_SCRUB_RAIN_NIGHT.tipPale, scrubT)
      _wFinal.lerpColors(_wSunny, _wRain, r)
      if (dawnT > 0) _wFinal.lerp(NULLARBOR_SCRUB_DAWN.tipPale, dawnT * 0.62)
      if (duskT > 0) _wFinal.lerp(NULLARBOR_SCRUB_DUSK.tipPale, duskT * 0.62)
      u.uTipPale.value.set(_wFinal.r, _wFinal.g, _wFinal.b)

      _wSunny.lerpColors(NULLARBOR_SCRUB_DAY.tipBright, NULLARBOR_SCRUB_NIGHT.tipBright, scrubT)
      _wRain.lerpColors(NULLARBOR_SCRUB_RAIN_DAY.tipBright, NULLARBOR_SCRUB_RAIN_NIGHT.tipBright, scrubT)
      _wFinal.lerpColors(_wSunny, _wRain, r)
      if (dawnT > 0) _wFinal.lerp(NULLARBOR_SCRUB_DAWN.tipBright, dawnT * 0.62)
      if (duskT > 0) _wFinal.lerp(NULLARBOR_SCRUB_DUSK.tipBright, duskT * 0.62)
      u.uTipBright.value.set(_wFinal.r, _wFinal.g, _wFinal.b)

      _wVecSunny.lerpVectors(NULLARBOR_SCRUB_DAY.specColor, NULLARBOR_SCRUB_NIGHT.specColor, scrubT)
      _wVecRain.lerpVectors(NULLARBOR_SCRUB_RAIN_DAY.specColor, NULLARBOR_SCRUB_RAIN_NIGHT.specColor, scrubT)
      u.uSpecColor.value.lerpVectors(_wVecSunny, _wVecRain, r)
      if (dawnT > 0) u.uSpecColor.value.lerp(NULLARBOR_SCRUB_DAWN.specColor, dawnT * 0.55)
      if (duskT > 0) u.uSpecColor.value.lerp(NULLARBOR_SCRUB_DUSK.specColor, duskT * 0.55)

      u.uBentBase.value.lerpColors(NULLARBOR_SCRUB_DAY.bentBase, NULLARBOR_SCRUB_NIGHT.bentBase, scrubT)
      u.uBentMid.value.lerpColors(NULLARBOR_SCRUB_DAY.bentMid, NULLARBOR_SCRUB_NIGHT.bentMid, scrubT)
      u.uBentTipLo.value.lerpColors(NULLARBOR_SCRUB_DAY.bentTipLo, NULLARBOR_SCRUB_NIGHT.bentTipLo, scrubT)
      u.uBentTipHi.value.lerpColors(NULLARBOR_SCRUB_DAY.bentTipHi, NULLARBOR_SCRUB_NIGHT.bentTipHi, scrubT)
      if (dawnT > 0) {
        u.uBentBase.value.lerp(NULLARBOR_SCRUB_DAWN.bentBase, dawnT * 0.48)
        u.uBentMid.value.lerp(NULLARBOR_SCRUB_DAWN.bentMid, dawnT * 0.52)
        u.uBentTipLo.value.lerp(NULLARBOR_SCRUB_DAWN.bentTipLo, dawnT * 0.62)
        u.uBentTipHi.value.lerp(NULLARBOR_SCRUB_DAWN.bentTipHi, dawnT * 0.62)
      }
      if (duskT > 0) {
        u.uBentBase.value.lerp(NULLARBOR_SCRUB_DUSK.bentBase, duskT * 0.48)
        u.uBentMid.value.lerp(NULLARBOR_SCRUB_DUSK.bentMid, duskT * 0.52)
        u.uBentTipLo.value.lerp(NULLARBOR_SCRUB_DUSK.bentTipLo, duskT * 0.62)
        u.uBentTipHi.value.lerp(NULLARBOR_SCRUB_DUSK.bentTipHi, duskT * 0.62)
      }

      const nbLight = NULLARBOR_SCRUB_DAY.lightMin
        + (NULLARBOR_SCRUB_NIGHT.lightMin - NULLARBOR_SCRUB_DAY.lightMin) * scrubT
      const nbRainLight = NULLARBOR_SCRUB_RAIN_DAY.lightMin
        + (NULLARBOR_SCRUB_RAIN_NIGHT.lightMin - NULLARBOR_SCRUB_RAIN_DAY.lightMin) * scrubT
      u.uLightMin.value = nbLight + (nbRainLight - nbLight) * r
      // Twilight: raise ambient so low sun doesn't crush sage hummocks.
      {
        const tw = Math.max(dawnT, duskT)
        if (tw > 0) u.uLightMin.value = u.uLightMin.value * (1 - 0.55 * tw) + 0.50 * tw
      }

      const nbAO = NULLARBOR_SCRUB_DAY.aoMin
        + (NULLARBOR_SCRUB_NIGHT.aoMin - NULLARBOR_SCRUB_DAY.aoMin) * scrubT
      const nbRainAO = NULLARBOR_SCRUB_RAIN_DAY.aoMin
        + (NULLARBOR_SCRUB_RAIN_NIGHT.aoMin - NULLARBOR_SCRUB_RAIN_DAY.aoMin) * scrubT
      u.uAOMin.value = nbAO + (nbRainAO - nbAO) * r

      _wVecSunny.lerpVectors(NULLARBOR_SCRUB_DAY.hazeColor, NULLARBOR_SCRUB_NIGHT.hazeColor, scrubT)
      _wVecRain.lerpVectors(NULLARBOR_SCRUB_DAY.hazeColor, NULLARBOR_SCRUB_NIGHT.hazeColor, scrubT)
      u.uHazeColor.value.lerpVectors(_wVecSunny, _wVecRain, r)
      if (dawnT > 0) u.uHazeColor.value.lerp(NULLARBOR_DAWN_HAZE, dawnT * 0.85)
      if (duskT > 0) u.uHazeColor.value.lerp(NULLARBOR_DUSK_HAZE, duskT * 0.85)
      {
        const nightAmt = t * (1.0 - Math.max(dawnT, duskT))
        if (nightAmt > 0) u.uHazeColor.value.lerp(NULLARBOR_NIGHT_HAZE, nightAmt * 0.88)
      }

      // Night scrub — periwinkle wash. uBaseColor is Vector3; lerp via Color
      // (Vector3.lerp(Color) writes NaN and turns blades pitch black).
      {
        const nightAmt = t * (1.0 - Math.max(dawnT, duskT))
        if (nightAmt > 0) {
          const w = nightAmt * 0.40
          _wFinal.setRGB(u.uBaseColor.value.x, u.uBaseColor.value.y, u.uBaseColor.value.z)
          _wFinal.lerp(NULLARBOR_GRASS_NIGHT.baseColor, w)
          u.uBaseColor.value.set(_wFinal.r, _wFinal.g, _wFinal.b)
          _wFinal.setRGB(u.uMidColor.value.x, u.uMidColor.value.y, u.uMidColor.value.z)
          _wFinal.lerp(NULLARBOR_GRASS_NIGHT.midColor, w)
          u.uMidColor.value.set(_wFinal.r, _wFinal.g, _wFinal.b)
          _wFinal.setRGB(u.uTipPale.value.x, u.uTipPale.value.y, u.uTipPale.value.z)
          _wFinal.lerp(NULLARBOR_GRASS_NIGHT.tipPale, w)
          u.uTipPale.value.set(_wFinal.r, _wFinal.g, _wFinal.b)
          _wFinal.setRGB(u.uTipBright.value.x, u.uTipBright.value.y, u.uTipBright.value.z)
          _wFinal.lerp(NULLARBOR_GRASS_NIGHT.tipBright, w)
          u.uTipBright.value.set(_wFinal.r, _wFinal.g, _wFinal.b)
          u.uSpecColor.value.lerp(NULLARBOR_GRASS_NIGHT.specColor, w)
          u.uLightMin.value += (0.82 - u.uLightMin.value) * nightAmt
        }
      }

      groundMaterial.uniforms.uWaterSpecColor.value.copy(u.uSpecColor.value)
    }

    // Tiangong: cool blue-green lab crop (uniform trays, not warm fescue).
    if (getPlotView?.() === 7) {
      _wFinal.lerpColors(TIANGONG_GRASS_DAY.baseColor, TIANGONG_GRASS_NIGHT.baseColor, t)
      u.uBaseColor.value.set(_wFinal.r, _wFinal.g, _wFinal.b)
      _wFinal.lerpColors(TIANGONG_GRASS_DAY.midColor, TIANGONG_GRASS_NIGHT.midColor, t)
      u.uMidColor.value.set(_wFinal.r, _wFinal.g, _wFinal.b)
      _wFinal.lerpColors(TIANGONG_GRASS_DAY.tipPale, TIANGONG_GRASS_NIGHT.tipPale, t)
      u.uTipPale.value.set(_wFinal.r, _wFinal.g, _wFinal.b)
      _wFinal.lerpColors(TIANGONG_GRASS_DAY.tipBright, TIANGONG_GRASS_NIGHT.tipBright, t)
      u.uTipBright.value.set(_wFinal.r, _wFinal.g, _wFinal.b)
      u.uSpecColor.value.lerpVectors(TIANGONG_GRASS_DAY.specColor, TIANGONG_GRASS_NIGHT.specColor, t)
      u.uBentBase.value.lerpColors(TIANGONG_GRASS_DAY.bentBase, TIANGONG_GRASS_NIGHT.bentBase, t)
      u.uBentMid.value.lerpColors(TIANGONG_GRASS_DAY.bentMid, TIANGONG_GRASS_NIGHT.bentMid, t)
      u.uBentTipLo.value.lerpColors(TIANGONG_GRASS_DAY.bentTipLo, TIANGONG_GRASS_NIGHT.bentTipLo, t)
      u.uBentTipHi.value.lerpColors(TIANGONG_GRASS_DAY.bentTipHi, TIANGONG_GRASS_NIGHT.bentTipHi, t)
      u.uLightMin.value = TIANGONG_GRASS_DAY.lightMin
        + (TIANGONG_GRASS_NIGHT.lightMin - TIANGONG_GRASS_DAY.lightMin) * t
      u.uAOMin.value = TIANGONG_GRASS_DAY.aoMin
        + (TIANGONG_GRASS_NIGHT.aoMin - TIANGONG_GRASS_DAY.aoMin) * t
      groundMaterial.uniforms.uWaterSpecColor.value.copy(u.uSpecColor.value)
    }

    _wSunSunny.lerpVectors(SUNNY_DAY.sunDir, SUNNY_NIGHT.sunDir, t)
    _wSunRain.lerpVectors(RAIN_DAY.sunDir, RAIN_NIGHT.sunDir, t)
    u.uSunDir.value.lerpVectors(_wSunSunny, _wSunRain, r)
    if (dawnT > 0) {
      _wSunTw.lerpVectors(SUNNY_DAWN.sunDir, RAIN_DAWN.sunDir, r)
      u.uSunDir.value.lerp(_wSunTw, dawnT)
    }
    if (duskT > 0) {
      _wSunTw.lerpVectors(SUNNY_DUSK.sunDir, RAIN_DUSK.sunDir, r)
      u.uSunDir.value.lerp(_wSunTw, duskT)
    }
    u.uSunDir.value.normalize()
    // Sinai day: more lateral sun so dune faces split warm/cool like refs
    // (generic day sun is mostly +Z and flattens transverse dunes).
    // Sinai night: low lateral moonlight for pale crest / deep navy lee.
    if (getPlotView?.() === 5) {
      const daySide = (1 - Math.max(dawnT, duskT)) * (1 - t)
      const nightSide = t * (1 - Math.max(dawnT, duskT))
      if (daySide > 0.001) {
        _wSunTw.set(0.88, 0.42).normalize()
        u.uSunDir.value.lerp(_wSunTw, daySide * 0.85)
        u.uSunDir.value.normalize()
      }
      if (nightSide > 0.001) {
        _wSunTw.set(-0.82, 0.48).normalize()
        u.uSunDir.value.lerp(_wSunTw, nightSide * 0.9)
        u.uSunDir.value.normalize()
      }
    }
    // Nullarbor: overhead day sun; dawn/dusk lean E/W like Sinai for warm/cool earth.
    if (getPlotView?.() === 3) {
      const daySide = (1 - Math.max(dawnT, duskT)) * (1 - t)
      if (daySide > 0.001) {
        _wSunTw.set(0.18, 0.92).normalize()
        u.uSunDir.value.lerp(_wSunTw, daySide * 0.55)
        u.uSunDir.value.normalize()
      }
      if (dawnT > 0.001) {
        _wSunTw.set(0.88, 0.42).normalize()
        u.uSunDir.value.lerp(_wSunTw, dawnT * 0.75)
        u.uSunDir.value.normalize()
      }
      if (duskT > 0.001) {
        _wSunTw.set(-0.82, 0.48).normalize()
        u.uSunDir.value.lerp(_wSunTw, duskT * 0.75)
        u.uSunDir.value.normalize()
      }
      const nightSide = t * (1 - Math.max(dawnT, duskT))
      if (nightSide > 0.001) {
        _wSunTw.set(-0.70, 0.55).normalize()
        u.uSunDir.value.lerp(_wSunTw, nightSide * 0.75)
        u.uSunDir.value.normalize()
      }
    }
    // Terrain lighting: ground picks up the same TOD sun heading + light floor
    // grass already computed above — gated by uTerrainAmp (Normandy + Everglades).
    groundMaterial.uniforms.uSunDir.value.copy(u.uSunDir.value)
    groundMaterial.uniforms.uLightMin.value = u.uLightMin.value

    // Sun elevation (Y) — low at dawn/dusk for long dune shadows, high at noon.
    let sunElev = SUNNY_DAY.sunElev + (SUNNY_NIGHT.sunElev - SUNNY_DAY.sunElev) * t
    const rainElev = RAIN_DAY.sunElev + (RAIN_NIGHT.sunElev - RAIN_DAY.sunElev) * t
    sunElev = sunElev + (rainElev - sunElev) * r
    sunElev = mixBridgeScalar(
      sunElev,
      SUNNY_DAWN.sunElev, RAIN_DAWN.sunElev, SUNNY_DUSK.sunElev, RAIN_DUSK.sunElev,
    )
    // Sinai day: lower sun for longer, reference-like dune shadows.
    // Sinai night: low moonlight for soft crest / deep navy lee.
    if (getPlotView?.() === 5) {
      const daySide = (1 - Math.max(dawnT, duskT)) * (1 - t)
      const nightSide = t * (1 - Math.max(dawnT, duskT))
      sunElev = sunElev * (1 - 0.28 * daySide)
      sunElev = sunElev * (1 - 0.22 * nightSide) + 0.18 * nightSide
    }
    // Svalbard dawn/dusk — lower sun for long peach/blue form shadows (refs).
    if (getPlotView?.() === 4) {
      const tw = Math.max(dawnT, duskT)
      if (tw > 0.001) sunElev = sunElev * (1 - 0.48 * tw) + 0.12 * tw
    }
    // Nullarbor day: higher sun for short hard shadows under scrub (refs).
    // Dawn/dusk: lower sun like Sinai so warm/cool earth cast reads.
    if (getPlotView?.() === 3) {
      const daySide = (1 - Math.max(dawnT, duskT)) * (1 - t)
      const nightSide = t * (1 - Math.max(dawnT, duskT))
      const tw = Math.max(dawnT, duskT)
      if (daySide > 0.001) sunElev = sunElev * (1 - 0.22 * daySide) + 0.86 * daySide
      if (tw > 0.001) sunElev = sunElev * (1 - 0.32 * tw) + 0.24 * tw
      if (nightSide > 0.001) sunElev = sunElev * (1 - 0.16 * nightSide) + 0.26 * nightSide
    }
    groundMaterial.uniforms.uSunElev.value = sunElev
    // Water specular uses the same 3D sun so highlights track TOD.
    if (groundMaterial.uniforms.uWaterSunDir) {
      groundMaterial.uniforms.uWaterSunDir.value
        .set(u.uSunDir.value.x, sunElev, u.uSunDir.value.y)
        .normalize()
    }

    u.uHazeDensity.value = r
    if (groundMaterial.uniforms.uHazeColor) {
      groundMaterial.uniforms.uHazeColor.value.copy(u.uHazeColor.value)
      groundMaterial.uniforms.uHazeDensity.value = r
    }

    // Rain fog — bleaches far field; sunny strength = 0, rain strength lerps day↔night
    _wVecSunny.lerpVectors(SUNNY_DAY.hazeColor, SUNNY_NIGHT.hazeColor, t)
    _wVecRain.lerpVectors(_rainFogDay, _rainFogNight, t)
    u.uRainFogColor.value.lerpVectors(_wVecSunny, _wVecRain, r)
    if (dawnT > 0) u.uRainFogColor.value.lerp(_rainFogDawn, dawnT)
    if (duskT > 0) u.uRainFogColor.value.lerp(_rainFogDusk, duskT)
    groundMaterial.uniforms.uRainFogColor.value.copy(u.uRainFogColor.value)
    const rainFogStr = (0.35 + (0.65 - 0.72) * t) * r
    u.uRainFogStrength.value = rainFogStr
    groundMaterial.uniforms.uRainFogStrength.value = rainFogStr

    _wSunny.lerpColors(SUNNY_DAY.sky, SUNNY_NIGHT.sky, t)
    // Warm-plot rain streaks — original path, never touched by snow
    _wVecRain.lerpVectors(RAIN_DAY.streakColor, RAIN_NIGHT.streakColor, t)
    _wVecSunny.set(_wSunny.r, _wSunny.g, _wSunny.b)
    rainMat.uniforms.uRainColor.value.lerpVectors(_wVecSunny, _wVecRain, r)
    mixBridgeVec(rainMat.uniforms.uRainColor.value,
      SUNNY_DAWN.hazeColor, RAIN_DAWN.streakColor, SUNNY_DUSK.hazeColor, RAIN_DUSK.streakColor)
    rainMat.uniforms.uRainT.value = isSnow ? 0 : r
    if (groundMaterial.uniforms.uRainT) {
      groundMaterial.uniforms.uRainT.value = isSnow ? 0 : r
    }

    if (snowMat) {
      _wVecSunny.set(0.92, 0.95, 0.99)
      _wVecRain.set(0.62, 0.70, 0.88)
      snowMat.uniforms.uSnowColor.value.lerpVectors(_wVecSunny, _wVecRain, t)
      if (isBlizzard) snowMat.uniforms.uSnowColor.value.lerp(_blizzardWhite, 0.35)
      snowMat.uniforms.uSnowT.value = isSnow ? r : 0
    }
    if (typeof setBlizzard === 'function') setBlizzard(isBlizzard && isSnow && r > 0)

    // Mutually exclusive: rain OR snow in the scene
    if (r > 0 && isSnow) {
      setRainInScene(false)
      if (typeof setSnowInScene === 'function') setSnowInScene(true)
    } else if (r > 0) {
      if (typeof setSnowInScene === 'function') setSnowInScene(false)
      setRainInScene(true)
    } else {
      setRainInScene(false)
      if (typeof setSnowInScene === 'function') setSnowInScene(false)
    }

    // Raindrop rebound color: day-rain = light grey-white, night-rain = dim blue-silver
    _wVecSunny.set(0.82, 0.88, 0.82) // day rain
    _wVecRain.set(0.55, 0.62, 0.78)  // night rain — brighter blue-silver
    clipMat.uniforms.uRainDropColor.value.lerpVectors(_wVecSunny, _wVecRain, t)
    if (dawnT > 0) {
      _wVecTw.set(0.82, 0.72, 0.88)
      clipMat.uniforms.uRainDropColor.value.lerp(_wVecTw, dawnT)
    }
    if (duskT > 0) {
      _wVecTw.set(0.90, 0.70, 0.58)
      clipMat.uniforms.uRainDropColor.value.lerp(_wVecTw, duskT)
    }
  }

  function toggleWeather() {
    isRain = !isRain
    rainTransitioning = true
    rainTransStart = performance.now()
    onWeatherChanged(isRain)
  }

  function applyTOD() {
    transitionFrom = snapshotTOD()
    todTransitionT = 0.0
    todTransitioning = true

    if (isNight) {
      transitionTo = {
        base:      new THREE.Vector3(SUNNY_NIGHT.baseColor.r, SUNNY_NIGHT.baseColor.g, SUNNY_NIGHT.baseColor.b),
        mid:       new THREE.Vector3(SUNNY_NIGHT.midColor.r, SUNNY_NIGHT.midColor.g, SUNNY_NIGHT.midColor.b),
        tipPale:   new THREE.Vector3(SUNNY_NIGHT.tipPale.r, SUNNY_NIGHT.tipPale.g, SUNNY_NIGHT.tipPale.b),
        tipBright: new THREE.Vector3(SUNNY_NIGHT.tipBright.r, SUNNY_NIGHT.tipBright.g, SUNNY_NIGHT.tipBright.b),
        bentBase:  SUNNY_NIGHT.bentBase.clone(),
        bentMid:   SUNNY_NIGHT.bentMid.clone(),
        bentTipLo: SUNNY_NIGHT.bentTipLo.clone(),
        bentTipHi: SUNNY_NIGHT.bentTipHi.clone(),
        spec:      SUNNY_NIGHT.specColor.clone(),
        sunDir:    SUNNY_NIGHT.sunDir.clone(),
        lightMin:  SUNNY_NIGHT.lightMin,
        aoMin:     SUNNY_NIGHT.aoMin,
        sky:       SUNNY_NIGHT.sky.clone(),
        groundNear: SUNNY_NIGHT.groundNear.clone(),
        groundFar:  SUNNY_NIGHT.groundFar.clone(),
        hazeColor:  SUNNY_NIGHT.hazeColor.clone(),
      }
      fireflyFadeTRef.value = 0.0
      fireflyMaterial.uniforms.uVisible.value = 0.0
      fireflyDelay = fireflyConfig.FF_NIGHT_DELAY
      onAmbienceForTOD(true)
    } else {
      transitionTo = {
        base:      DAY_SNAPSHOT.base.clone(),
        mid:       DAY_SNAPSHOT.mid.clone(),
        tipPale:   DAY_SNAPSHOT.tipPale.clone(),
        tipBright: DAY_SNAPSHOT.tipBright.clone(),
        bentBase:  DAY_SNAPSHOT.bentBase.clone(),
        bentMid:   DAY_SNAPSHOT.bentMid.clone(),
        bentTipLo: DAY_SNAPSHOT.bentTipLo.clone(),
        bentTipHi: DAY_SNAPSHOT.bentTipHi.clone(),
        spec:      new THREE.Vector3(...DAY_SNAPSHOT.spec.toArray()),
        sunDir:    new THREE.Vector2(...DAY_SNAPSHOT.sunDir.toArray()),
        lightMin:  DAY_SNAPSHOT.lightMin,
        aoMin:     DAY_SNAPSHOT.aoMin,
        sky:       DAY_SNAPSHOT.sky.clone(),
        groundNear: DAY_SNAPSHOT.groundNear.clone(),
        groundFar:  DAY_SNAPSHOT.groundFar.clone(),
        hazeColor:  DAY_SNAPSHOT.hazeColor.clone(),
      }
      fireflyFadeTRef.value = fireflyMaterial.uniforms.uVisible.value
      fireflyDelay = 0.0
      onAmbienceForTOD(false)
    }
    onTODChanged()
    applyWeather()
  }

  function toggleTOD() {
    isNight = !isNight
    applyTOD()
  }

  // Per-frame TOD colour lerp — mirrors animate()'s todActive block.
  // Bent / grass paint are owned by applyWeather (incl. twilight mix).
  function updateTOD(safeDelta) {
    if (!(todTransitioning && transitionFrom && transitionTo)) return
    todTransitionT = Math.min(1.0, todTransitionT + safeDelta / TOD_TRANS_DUR)
    const ease = todTransitionT < 0.5
      ? 2 * todTransitionT * todTransitionT
      : 1 - Math.pow(-2 * todTransitionT + 2, 2) / 2

    todT = isNight ? ease : 1 - ease

    if (todTransitionT >= 1.0) {
      todTransitioning = false
      todT = isNight ? 1 : 0
    }
  }

  // Ease cooler dawn / warmer dusk in/out with the plot's twilight windows.
  function easeToward(cur, target, step) {
    if (Math.abs(cur - target) < 0.001) return target
    const dir = target > cur ? 1 : -1
    const next = cur + dir * step
    if (dir > 0 && next > target) return target
    if (dir < 0 && next < target) return target
    return Math.min(1, Math.max(0, next))
  }

  function updateTwilight(safeDelta) {
    const step = safeDelta / TWILIGHT_EASE
    const nextDawn = easeToward(dawnT, dawnTarget, step)
    const nextDusk = easeToward(duskT, duskTarget, step)
    if (nextDawn === dawnT && nextDusk === duskT) return
    dawnT = nextDawn
    duskT = nextDusk
    applyWeather()
  }

  // Per-frame rain colour lerp — mirrors animate()'s rainTransitioning block.
  // onRainTransitionEnd() is called once when a fade-out finishes (audio stop).
  function updateRainTransition(onRainTransitionEnd) {
    if (rainTransitioning) {
      const nowMs = performance.now()
      const p = Math.min((nowMs - rainTransStart) / RAIN_TRANS_DUR, 1.0)
      const ease = p < 0.5 ? 2 * p * p : -1 + (4 - 2 * p) * p
      rainT = isRain ? ease : 1.0 - ease
      if (p >= 1.0) {
        rainTransitioning = false
        rainT = isRain ? 1 : 0
        if (!isRain) onRainTransitionEnd()
      }
      applyWeather()
    } else if (todTransitioning) {
      applyWeather()
    }
  }

  // Per-frame firefly fade — deep night only. Dawn/dusk clear the field
  // even when the clock still counts that window as night. Tiangong (view 7)
  // never gets fireflies (vacuum lab).
  function updateFireflyFade(safeDelta) {
    const onTiangong = getPlotView?.() === 7
    const wantFireflies = !onTiangong && isNight && dawnTarget === 0 && duskTarget === 0
    if (wantFireflies) {
      if (fireflyDelay > 0) {
        fireflyDelay -= safeDelta
      } else {
        fireflyFadeTRef.value = Math.min(1.0, fireflyFadeTRef.value + safeDelta / 2.0)
      }
    } else {
      fireflyDelay = 0
      fireflyFadeTRef.value = Math.max(0.0, fireflyFadeTRef.value - safeDelta / 3.0)
      if (onTiangong) fireflyFadeTRef.value = 0
    }
    fireflyMaterial.uniforms.uVisible.value = fireflyFadeTRef.value
    fireflyGlowMat.uniforms.uGlowIntensity.value = fireflyFadeTRef.value
    fireflyGlowMat.uniforms.uVisible.value = fireflyFadeTRef.value
  }

  // Inverse of the rain ease curve so mid-fade retargets keep rainT continuous.
  function easeToP(e) {
    const x = Math.min(1, Math.max(0, e))
    if (x <= 0.5) return Math.sqrt(x / 2)
    return 1 - Math.sqrt((1 - x) / 2)
  }

  // Instant land — no rain/TOD/twilight ease when entering a plot.
  function snapToPlot(cond) {
    const wantNight = !cond.isDay
    const wantRain = cond.weather === 'rain' || cond.weather === 'storm'
    const wantSnow = wantRain && !!cond.coldness
    const wantBlizzard = wantSnow && cond.weather === 'storm'
    const wantStorm = wantRain && cond.weather === 'storm' && !wantSnow
    const onTiangong = getPlotView?.() === 7

    const rainChanged = wantRain !== isRain
    const nightChanged = !onTiangong && wantNight !== isNight
    const wasRainFading = rainTransitioning

    isRain = wantRain
    rainT = wantRain ? 1 : 0
    rainTransitioning = false

    isSnow = wantSnow
    isBlizzard = wantBlizzard
    isStorm = wantStorm

    if (!onTiangong) {
      isNight = wantNight
      todT = wantNight ? 1 : 0
    }
    todTransitioning = false
    transitionFrom = null
    transitionTo = null

    dawnTarget = cond.isDawn ? 1 : 0
    duskTarget = cond.isDusk ? 1 : 0
    dawnT = dawnTarget
    duskT = duskTarget

    const wantFireflies = !onTiangong && isNight && dawnTarget === 0 && duskTarget === 0
    fireflyFadeTRef.value = wantFireflies ? 1 : 0
    fireflyMaterial.uniforms.uVisible.value = fireflyFadeTRef.value
    fireflyGlowMat.uniforms.uGlowIntensity.value = fireflyFadeTRef.value
    fireflyGlowMat.uniforms.uVisible.value = fireflyFadeTRef.value
    fireflyDelay = 0

    if (rainChanged || wasRainFading) onWeatherChanged(isRain)
    if (nightChanged) {
      onAmbienceForTOD(isNight)
      onTODChanged()
    }
    applyWeather()
  }

  // Drive rain/TOD toward the active plot. Plot swaps snap instantly so the
  // new field's sky/weather is preloaded; same-plot clock changes still ease.
  // Snow = wet + cold; blizzard = storm + cold (§51).
  function syncFromPlot(cond) {
    if (!cond) return

    const view = getPlotView?.() ?? -1
    if (view !== lastSoilView) {
      lastSoilView = view
      snapToPlot(cond)
      return
    }

    const wantNight = !cond.isDay
    const wantRain = cond.weather === 'rain' || cond.weather === 'storm'
    const wantSnow = wantRain && !!cond.coldness
    const wantBlizzard = wantSnow && cond.weather === 'storm'
    const wantStorm = wantRain && cond.weather === 'storm' && !wantSnow

    if (wantRain !== isRain) {
      // Continue from the current rainT toward the new target (no hard cut).
      const easeAt = wantRain ? rainT : (1 - rainT)
      isRain = wantRain
      rainTransitioning = true
      rainTransStart = performance.now() - easeToP(easeAt) * RAIN_TRANS_DUR
      onWeatherChanged(isRain)
    } else if (!rainTransitioning) {
      const target = wantRain ? 1 : 0
      if (Math.abs(rainT - target) > 0.02) {
        rainT = target
        applyWeather()
      }
    }

    if (wantSnow !== isSnow || wantBlizzard !== isBlizzard || wantStorm !== isStorm) {
      isSnow = wantSnow
      isBlizzard = wantBlizzard
      isStorm = wantStorm
      applyWeather()
    }

    if (getPlotView?.() !== 7 && wantNight !== isNight) {
      isNight = wantNight
      applyTOD()
    }

    dawnTarget = cond.isDawn ? 1 : 0
    duskTarget = cond.isDusk ? 1 : 0
  }

  /** Tiangong: drive grass TOD from Earth day-side facing the porthole (1=day). */
  function driveTodFromEarthshine(dayFacing) {
    if (getPlotView?.() !== 7) return
    // dayFacing is already majority-gated in earthWindow.
    const t = 1 - Math.max(0, Math.min(1, dayFacing))
    if (Math.abs(t - todT) < 0.004 && !todTransitioning) return
    todTransitioning = false
    todT = t
    isNight = t > 0.55
    applyWeather()
  }

  return {
    get isNight() { return isNight },
    get isRain() { return isRain },
    get isSnow() { return isSnow },
    get isBlizzard() { return isBlizzard },
    get isStorm() { return isStorm },
    get todT() { return todT },
    get dawnT() { return dawnT },
    get duskT() { return duskT },
    get twilightT() { return Math.max(dawnT, duskT) },
    get rainT() { return rainT },
    get rainTransitioning() { return rainTransitioning },
    get todTransitioning() { return todTransitioning },
    get fireflyFadeT() { return fireflyFadeTRef.value },
    fireflyFadeTRef,
    applyWeather,
    toggleWeather,
    toggleTOD,
    applyTOD,
    syncFromPlot,
    driveTodFromEarthshine,
    updateTOD,
    updateTwilight,
    updateRainTransition,
    updateFireflyFade,
  }
}
