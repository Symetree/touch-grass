import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { DEFAULTS, SHELVED, clone, merged } from './params.js'
import { lavaEdgeNow, lavaReach, lavaC, lavaDC, lavaHW, createLut, createFields, createSpeciesTable, terrainHeight, tfbm, vegAt, landShares, land, STREAM_LAND, SALT_LAND, saltAt, streamC, streamDC, streamHW, LAVA_LAND } from './fields.js'
import { exotic, EXO_LAND } from './exotic.js'
import { buildBlades, buildMirrorBlades, buildCastBlades, clumpTops, buildStalks, buildTrefoils, buildFlowers, buildReeds, buildLilies } from './grass.js'
import { SPECIES, SP, ROW, LUT_ROWS, built, regrowS, quickS, turn } from './species.js'
import { createClippings, ON } from './clippings.js'
import { shedOf, petalOff, heartOff, reedOff, cattailOff } from './cut.js'
import { createCurrent, noiseD } from './flow.js'
import { createRocks, rockLook, rockRamps, STREWN } from './rocks.js'
import { createPalms } from './palms.js'
import { createPlumes, createSplash } from './splash.js'
import { createSandSplash } from './sandsplash.js'
import { createFireflies, FLY_R } from './fireflies.js'
import { createBed } from './bed.js'
import { createLava } from './lava.js'
import { createFormations } from './formations.js'
import { createStones } from './stones.js'
import { CRAG_LAND, CRAGS, crags, openCrag, cragLook, cragRamps, redSand } from './crags.js'
import { createValley } from './valley.js'
import { createCliff } from './cliff.js'
import { createFalls } from './falls.js'
import { createPools } from './pools.js'
import { createDrift } from './drift.js'
import { foamTile } from './whitewater.js'
import { createBushes } from './bushes.js'
import { createCanyon } from './canyon.js'
import { createMassif } from './massif.js'
import { rideOver } from './ride.js'
import { createEmbers, GLOWING, SMOKY } from './embers.js'
import { createFires, FIREU } from './fires.js'
import { createFish } from './fish.js'
import { createGrain, createRipple, createPits, createLace, createIce, PIT_TILE } from './grain.js'
import { tideAt, edgeAt, surf, setSurf, beachAt, seaward, surfPhase, surfSize, washAt, washTop, waterOver, runs } from './beach.js'
import { basalt, planAt, sea, setSea, swellAt, seaOver, meets as meetsShore } from './basalt.js'
import { skyAt, skyKeyAt, skyLight, keyAt, lush, overcast, dropLight, firefliesAt, snowSparkle, clock, WEATHER, WINTER, DESERT, DUST, VOLCANO, MAGMA, SMOKE, EXOTIC, SHIMMER, PINK, BRINE, COAST, SURF, FROST, ICE, frosted, BASALT, wornStone, MARSH, STREAM, RAIN, SHOWERS } from './daylight.js'
import * as S from './shaders.js'
import '@fontsource-variable/inter'
import { createPanel } from './panel.js'
import { icon, cursor, DAY_BAND } from './ui.js'
import './dropdown.js'
import { createMusic } from './music.js'
import { createBanner } from './banner.js'
import { SONGS } from './songs.js'
import { createSound } from './sound.js'
import { SOUNDS } from './sounds.js'
import { createAmbience } from './ambience.js'
import { createHandSounds } from './handsounds.js'
import { createUiSounds } from './uisounds.js'

THREE.ColorManagement.enabled = false

// sowing cuts the old plants to stubble, which holds 0.3 s and sinks away over 0.8 s before the new
// plants start from seed (shaders: plantAt)
const SOW_CUT = 1.1
const params = new URLSearchParams(location.search)
const P = params.get('preset') ? merged(JSON.parse(decodeURIComponent(params.get('preset')))) : clone(DEFAULTS)

// ---- renderer --------------------------------------------------------------------------------
const canvas = document.getElementById('view')
// no canvas MSAA: the scene renders into a multisampled target, then the depth-of-field passes
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
renderer.outputColorSpace = THREE.LinearSRGBColorSpace // colours are authored in display space
renderer.getContext().getExtension('EXT_float_blend') // the mow texture blends in 32-bit float
// WebGL reads a `flat` value from a triangle's last corner, Direct3D from its first, and Chrome on Windows makes up
// the difference with a geometry shader: every blade went through one. Every `flat` here is the same at all
// three corners, so the first will do
const firstCorner = renderer.getContext().getExtension('WEBGL_provoking_vertex')
if (firstCorner) firstCorner.provokingVertexWEBGL(firstCorner.FIRST_VERTEX_CONVENTION_WEBGL)
const hexVec = (hex, v = new THREE.Vector3()) => {
  const n = parseInt(hex.slice(1), 16)
  return v.set(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255)
}
const D2R = Math.PI / 180

// ---- fields ----------------------------------------------------------------------------------
const lut = createLut()
const spTable = createSpeciesTable()
// the rock field (stones.js): how far off the nearest rock is, its shadow and its white water
const ROCKU = { uRock: { value: null }, uRockRect: { value: new THREE.Vector4() } }
const fields = createFields(renderer, ROCKU)
// the Volcano's magma (lava.js): the tile of its surface, the chart of what lies where, how far it has run, its light on the land
const LAVAU = {
  uMagS: { value: null }, uSegs: { value: null }, uMagT: { value: new THREE.Vector3() }, uMagRow: { value: new THREE.Vector2(ROW.magma, ROW.water) },
  uChart: { value: null }, uChartR: { value: new THREE.Vector4(0, 0, 1, 1) },
  uMagL: fields.uMagL, uMag: { value: new THREE.Vector4(0, 0, 0, 1) }, uMagK: { value: new THREE.Vector4() },
  uSkin: { value: null }, uSkinK: { value: new THREE.Vector4() },
  ...FIREU(), // (and the tufts that burn beside it: fires.js)
}
const lava = createLava(renderer, LAVAU)
// the Marsh's water as the cursor stirs it (fields.stepWave): read by the water pass and the lily pads
const WAVEU = { uWave: { value: fields.waveTex() }, uWaveRect: { value: fields.W.wave.rect } }
const GROUND_R = 64 // ground disc when panning is on (the field is endless)

const U = {
  uTime: { value: 0 },
  uNow: { value: 0 },
  uPaint: { value: fields.paintTex },
  uDyn: { value: fields.dynTex },
  uTerrain: { value: fields.terrainTex },
  uMow: { value: fields.mowTex() },
  uPush: { value: fields.pushTex() },
  uPushRect: { value: fields.W.push.rect },
  uPushK: { value: new THREE.Vector4() },
  uLut: { value: lut.tex },
  // species: what grows where (fields), the table of their shapes (species.js), the field's species,
  // sprout jitter, cut-to-sprout time, and the ramp rows
  uSpField: { value: fields.spTex() },
  uSpTab: { value: spTable.tex },
  uSpK: { value: new THREE.Vector4(SP.fescue, 0.6, SOW_CUT, LUT_ROWS) },
  uWitherRow: { value: ROW.wither },
  uPaintRect: { value: fields.W.paint.rect },
  uDynRect: { value: fields.W.dyn.rect },
  uTerrRect: { value: fields.W.terrain.rect },
  uEditRect: { value: fields.W.edit.rect },
  uPaintMean: { value: new THREE.Vector4() },
  uSunDir: { value: new THREE.Vector3() }, // the way to what lights the land: the sun, or at night the moon
  // the sky's light on the land (skyLit; set by setSky): the sky's by the way a surface faces, midday's to
  // measure it by, and the sun's
  uSkyL: { value: Array.from({ length: 4 }, () => new THREE.Vector3()) },
  uSkyR: { value: [new THREE.Vector3(1, 1, 1), new THREE.Vector3()] },
  uSkyS: { value: new THREE.Vector4() },
  uKey: { value: new THREE.Vector4(1, 0.64, 0, 0) }, // how strong its light is, the sine of its height (skyAt), how much a surface's facing tells (setSky)
  uLight: { value: new THREE.Vector4() },
  uLight2: { value: new THREE.Vector4() },
  uMowP: { value: new THREE.Vector4() }, uStub: { value: new THREE.Vector4() }, uStub2: { value: new THREE.Vector4() }, uStub3: { value: new THREE.Vector4() },
  uCamPos: { value: new THREE.Vector3() },
  uAim: { value: new THREE.Vector3() }, // what the game's camera looks at (y: over the height the middle of the map is laid out at)
  uCamRight: { value: new THREE.Vector2(1, 0) },
  uCamFwd: { value: new THREE.Vector2(0, -1) },
  uNearC: { value: new THREE.Vector4(0, 0, 7, 7) },
  uNearFade: { value: 0.3 },
  uFarC: { value: new THREE.Vector4(0, 0, 16, 4) },
  uThin: { value: new THREE.Vector4(9, 0.25, 0, 0) },
  uBrush: { value: new THREE.Vector4() },
  uWindDir: { value: new THREE.Vector2(1, 0) },
  uWind: { value: new THREE.Vector4() },
  uBlade: { value: new THREE.Vector4() },
  uBlade2: { value: new THREE.Vector4() },
  uCombAmt: { value: 0 },
  uSheen: { value: new THREE.Vector4() },
  uShade: { value: new THREE.Vector4() },
  uBg: { value: new THREE.Vector3() },
  uGroundOrigin: { value: new THREE.Vector2() },
  uGroundR: { value: GROUND_R },
  uJoin: { value: null }, uBury: { value: null }, uJoinR: { value: new THREE.Vector4() }, // (lying.js)
  // godrays (see updateRays)
  uRayA: { value: Array.from({ length: 6 }, () => new THREE.Vector4()) },
  uRayS: { value: new Array(6).fill(0) },
  uRayP: { value: new THREE.Vector4() },
  uRayCol: { value: new THREE.Vector3() },
  uRayTime: { value: 0 },
  // the Snowfield's snow (see stepSnow)
  uSnow: { value: new THREE.Vector4() },
  uSnowK: { value: new THREE.Vector4() },
  uSnowC: { value: new THREE.Vector4(40, ROW.snow, 0, 0) },
  uSnowW: { value: new THREE.Vector4(1, 0.35, 0, 0) },
  // the Dunes' sand (see stepSand)
  uSand: { value: new THREE.Vector4() },
  uSandK: { value: new THREE.Vector4() },
  uSandW: { value: new THREE.Vector4() },
  uCover: { value: fields.coverTex },
  uCoverRect: { value: fields.W.cover.rect },
  uSandN: { value: null }, uRip: { value: null }, uPit: { value: null }, // (grain.js; drawn when the Dunes are first opened: sandTiles)
  // its glints: how much (the hour's), the share of facets that can; in the light's colour
  uSparkle: { value: new THREE.Vector2() },
  uSparkCol: { value: new THREE.Vector3(1, 1, 1) },
  // the Marsh's water (see stepMarsh): on, level, the pools' lowest level; the silt under it
  uAbyss: { value: new THREE.Vector4(-1e3, 1, 0, 0) }, uAbyss2: { value: new THREE.Vector4() }, uDeepA: { value: new THREE.Vector3() }, uDeepB: { value: new THREE.Vector3() }, uBrink: { value: -1e3 }, uUnder: { value: -1e3 }, uRim: { value: null }, uRimTop: { value: null }, uRimTopR: { value: new THREE.Vector4(-1, -1, 2, 2) }, // (what a headland looks down on: valley.js)
  uMarsh: { value: new THREE.Vector4() }, uRoots: { value: -100 }, uSod: { value: null }, uSodK: { value: 0 }, // (and the lowest land anything takes root on: roots)
  uOasisK: { value: new THREE.Vector4() },
  uDug: { value: new THREE.Vector4() }, // sand dug out by the Dunes' pools, as their water sees it (DUG in shaders.js)
  uDamp: { value: new THREE.Vector4() }, uDrop: { value: new THREE.Vector4(0, 0, 0, PIT_TILE) },
  // the water's edge: the glint along its waterline, how wet the ground at it is, 1 on the Dunes
  uEdgeK: { value: new THREE.Vector4(1, 1, 0, 0) },
  uTurf: { value: new THREE.Vector4() },
  // its rain: how wet everything is, -, rain, mist (applyDay)
  uRain: { value: new THREE.Vector4() },
  uBed: { value: new THREE.Vector3() },
  // the bed under the water: its tile of stones (bed.js), and what it is (1 the Stream's, 0 the Marsh's; algae)
  uBedN: { value: null }, uBedC: { value: null }, uBedK: { value: new THREE.Vector4() },
  uBedP: { value: null }, uLook: { value: 0 }, // (the painted look of the bed: P.marsh.look)
  // the shadows the grass throws (drawGrassShade)
  uGrassSh: { value: null }, uGrassShRect: { value: new THREE.Vector4(0, 0, 1, 1) }, uGrassK: { value: new THREE.Vector4(0, 0.14, 0, 0) },
  // and those each plant casts (drawCast)
  uCast: { value: null }, uCastRect: { value: new THREE.Vector4(0, 0, 1, 1) }, uCastK: { value: new THREE.Vector4() }, uCastL: { value: 1 },
  // and the light the fireflies shed on it (drawFlyLight)
  // (on the Volcano the magma's is in its place: lava.js)
  uFlyL: { value: null }, uFlyR: { value: new THREE.Vector4(0, 0, 1, 1) }, uFlyK: { value: new THREE.Vector4() },
  // the Exotic Dunes' rocks laid down along the light, and the light's way for each m up (formations.js); where their mineral
  // lies, its rows on the ramp, and how it looks now (MINERAL in shaders.js)
  uFormS: { value: null }, uFormSR: { value: new THREE.Vector4(0, 0, 1, 1) }, uFormL: { value: new THREE.Vector2() },
  uMin: { value: null }, uMinR: { value: new THREE.Vector4(0, 0, 1, 1) }, uMinRow: { value: new THREE.Vector3(ROW.magma, ROW.lush, ROW.water) },
  uMinK: { value: new THREE.Vector4(0, 0.5, 0.42, 0) }, uMinG: { value: new THREE.Vector3(1, 1, 1) }, uMinL: { value: new THREE.Vector3(0, 1, 0) }, uTouch: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, 0, -99)) }, uTouchN: { value: 0 }, uSpark: { value: new THREE.Vector3(1, 0.35, 22) },
  // the Beach's shore, and its waves (SURF in shaders.js; stepSea)
  uStoneRow: { value: ROW.magma }, // (the Beach's boulders')
  uStony: { value: new THREE.Vector4(0, 1, ROW.soil, 0) }, // (the rocky maps' sward and the bare ground in it: thrives in shaders.js)
  uShore: { value: fields.shoreTex }, uShoreRect: { value: fields.shoreRect }, uSeaWet: { value: null }, uSurf: { value: new THREE.Vector4(0, 5, 0, 0) }, uDusk: { value: 0 }, uOneShade: { value: 0 }, uSurf2: { value: new THREE.Vector4(0, 0, 0, 0) },
  // the Exotic Beach's columns, its swell and what that leaves (SWELLS and TOPPED in shaders.js; stepDeep); the light it gives off by night, and how
  // clear its deep water is (deepLight)
  ...fields.COLU, uGlow: { value: new THREE.Vector4() }, uDeep: { value: new THREE.Vector4(1, 1, 0, 0) }, uIce: { value: new THREE.Vector4() }, uSkyUp: { value: new THREE.Vector3() },
  ...ROCKU,
  ...LAVAU,
}
const mat = (vert, frag, extra = {}, own = {}) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...U, ...own }, vertexShader: vert, fragmentShader: frag, ...extra })

// ---- scene -------------------------------------------------------------------------------------
const scene = new THREE.Scene()

// the ground: a grid that follows the focus, fine in the middle and coarse at the rim. Each map draws it with
// a shader that holds only what its ground carries (COVER), so it compiles only that. While a path is open
// on the Snowfield or the Dunes it traces the path's trench and writes its depth (cutMats); otherwise it keeps
// the depth it's drawn at, which is cheaper and leaves the multisampled edges alone.
const groundClip = { value: new THREE.Vector2(0.1, 300) }
const groundWith = (defines) => mat(S.groundVert, S.groundFrag, { defines }, { uClip: groundClip })
const wetGround = groundWith({ COVER: 3 })
const groundMats = { meadow: groundWith({ COVER: 0 }), desert: groundWith({ COVER: 1 }), snow: groundWith({ COVER: 2 }), marsh: wetGround, stream: wetGround, volcano: groundWith({ COVER: 4 }), exotic: groundWith({ COVER: 5 }), pink: groundWith({ COVER: 6 }), beach: groundWith({ COVER: 7 }) }
Object.assign(groundMats, { crag: groundWith({ COVER: 0, STONY: 1, SOIL: 1 }), falls: groundWith({ COVER: 3, STONY: 1, SOIL: 1, ABYSS: 1, RIM: 1, FALLS: 1 }), mesa: groundWith({ COVER: 1, STONY: 1 }), frost: groundWith({ COVER: 2, STONY: 1, ABYSS: 1, RIM: 1 }) })
groundMats.scree = groundMats.crag
groundMats.ice = mat(S.iceVert, S.iceFrag, { side: THREE.DoubleSide, defines: { COVER: 8 } }, { uSeaRow: { value: ROW.water }, uIceN: { value: null } }) // (the Exotic Ice's: ice.js)
groundMats.basalt = mat(S.stoneVert, S.stoneFrag, { side: THREE.DoubleSide, defines: { COVER: 8 } }) // (the Exotic Beach's columns: a mesh of its own, basalt.js)
const cutMats = { desert: groundWith({ COVER: 1, SNOW_DIP: 1 }), snow: groundWith({ COVER: 2, SNOW_DIP: 1 }), volcano: groundWith({ COVER: 4, SNOW_DIP: 1 }), exotic: groundWith({ COVER: 5, SNOW_DIP: 1 }), pink: groundWith({ COVER: 6, SNOW_DIP: 1 }), beach: groundWith({ COVER: 7, SNOW_DIP: 1 }), mesa: groundWith({ COVER: 1, STONY: 1, SNOW_DIP: 1 }), frost: groundWith({ COVER: 2, STONY: 1, ABYSS: 1, RIM: 1, SNOW_DIP: 1 }) }
const cutReady = new Set() // the maps whose trench shader has compiled
// this map's ground; cut: a path is open on it
const groundMat = (cut) => (cut && cutReady.has(world.map) ? cutMats : groundMats)[world.map]
// Compile a map's trench shader in the background as the map opens, so the first path mown doesn't hold up the
// frame it is mown in (a path mown sooner lies flat till it is ready, a second or two)
function readyCut(map) {
  const m = cutMats[map]
  if (!m || cutReady.has(map)) return
  const was = ground.material, rt = renderer.getRenderTarget()
  ground.material = m
  renderer.setRenderTarget(sceneRT) // (what it is compiled for depends on where it is drawn)
  renderer.compileAsync(ground, camera(), scene).then(() => cutReady.add(map))
  renderer.setRenderTarget(rt)
  ground.material = was
}
// Start compiling everything map draws with, without waiting for any of it: the browser then compiles it all at
// once, on threads of its own, so the first frame waits about as long as the slowest shader takes, not as long
// as all of them one after another. And what the map only draws later (a sowing's clover, the Dunes' rain) is
// ready by then, instead of holding up the frame it first shows in
function compileAhead(map) {
  const wet = rainy(map), sandy = like(map) === 'desert', hot = map === 'volcano', exo = map === 'exotic', salt = map === 'pink', coast = map === 'beach', deep = deepSea(map), rt = renderer.getRenderTarget(), was = ground.material
  for (const m of fields.compileAhead(MAPS[map].kind ?? 0, map === 'ice')) asked.add(m)
  const ask = (o, target, cam = camera(), sc = scene) => { renderer.setRenderTarget(target); renderer.compile(o, cam, sc).forEach((m) => asked.add(m)) }
  const askPass = (m, target) => { postQuad.material = m; ask(postQuad, target, postCam, postScene) }
  if (wet || sandy || salt || coast || deep) askPass(waterOf(map), waterRT) // (the slowest first)
  if (coast) askPass(bankMat, waterRT)
  ground.material = groundMats[map]
  dressBlades(map)
  dressLoose(map)
  const drawn = [ground, near, far, stalks, trefoils, flowers]
  if (reedy(map)) drawn.push(reeds)
  if (like(map) === 'stream') ask(rocks.wake[0], stones.nearRT, rocks.wake[1], rocks.wake[2])
  if (like(map) === 'snow' || sandy || exo || salt || coast || deep) drawn.push(flakes)
  if (exo || salt) drawn.push(embers.smoke)
  if (hot) drawn.push(embers.glow, embers.smoke, ashes)
  if (coast) {
    palms.build()
    drawn.push(palms.list[0].mesh)
    ask(palms.list[0].cast, castRT, castCam, castScene)
    ask(palms.list[0].thin, thinRT, camera(), palms.thinScene)
    askPass(compThinMat, null)
    askPass(thinBlurMat, thinBlurRT)
  }
  if (coast || deep) askPass(behindMat, behindRT)
  if (deep) drawn.push(fish.mesh)
  if (like(map) === 'snow' || (dusty(map) && !deep)) drawn.push(sandSplash.mesh)
  if (map === 'ice') drawn.push(sandOver)
  if (exo || rocky(map) || STREWN[map]) for (const [o, target, cam, sc] of exo ? forms.ahead() : stones.ahead(rocky(map) ? cragLook(map, ROW) : STREWN[map].look)) ask(o, target ?? sceneRT, cam ?? camera(), sc ?? scene)
  if (rocky(map)) { askPass(compThinMat, null); askPass(thinBlurMat, thinBlurRT) }
  if (CRAGS[map]?.edge) for (const [o, target, cam, sc] of [...cliff.ahead(map), ...valley.ahead(map, CRAGS[map].edge.pool?.at)]) ask(o, target ?? sceneRT, cam ?? camera(), sc ?? scene)
  if (map === 'falls') { for (const o of [lowGround, pools.mesh, bushes.mesh, ...falls.firm]) ask(o, sceneRT); for (const o of [drift, falls.vapour]) ask(o.mesh, stones.layRT, o.cam, o.scene); ask(bushes.laid, stones.layRT); for (const [o, target, cam, sc] of massif.ahead()) ask(o, target ?? sceneRT, cam ?? camera(), sc ?? scene) }
  if (map === 'falls') for (const o of falls.ahead) ask(o, waterRT, camera(), falls.scene)
  if (map === 'mesa') for (const [o, target, cam, sc] of canyon.ahead()) ask(o, target ?? sceneRT, cam ?? camera(), sc ?? scene)
  if (hot) for (const [m, target] of lava.mats()) { lava.quad.material = m; ask(lava.scene, target, lava.cam, lava.scene) }
  if (like(map) === 'meadow') { drawn.push(fireflies.mesh); ask(fireflies.scene, flyRT, postCam, fireflies.scene); askPass(showerMat, waterRT); ask(rain, waterRT, camera(), rainScene) } // (its rain)
  for (const o of drawn) ask(o, sceneRT)
  if (shadesGrass(map)) { askPass(topMat, topRT); askPass(shadeMat, shadeRT) }
  for (const { of, m } of casters) if (of !== clippings.mesh && (of !== reeds || reedy(map))) ask(m, castRT, castCam, castScene)
  ground.material = was
  if (wet || sandy || salt || coast || deep) for (const o of salt ? [splash.mesh, sandOver] : coast ? [rain, splash.mesh, plumes.mesh, sandOver] : deep ? [rain, splash.mesh, plumes.mesh] : sandy ? [rain, splash.mesh, sandOver] : [rain, splash.mesh]) ask(o, waterRT, camera(), rainScene)
  if (dusty(map)) for (const [i, m] of [exo || salt ? airMistMat : hot ? airHotMat : airMat, exo ? airBlurMistMat : airBlurMat].entries()) askPass(m, airRT[i])
  for (const [m, target] of [[cocMat, halfRT], [exo ? gatherMistMat : gatherMat, blurRT], [exo ? brightMistMat : hot || salt ? brightHotMat : brightMat, bloomRT[0]], [blurMat, bloomRT[0]], [exo ? compMistMat : hot ? compHotMat : compMat, null]]) askPass(m, target)
  if (exo) for (const [m, target] of [[thinBlurMat, thinBlurRT], [thinAirMat, thinAirRT[0]], [thinAirBlurMat, thinAirRT[1]]]) askPass(m, target)
  // (what the first frame doesn't draw comes after what it waits for: there is nothing cut yet)
  ask(clippings.mesh, sceneRT)
  ask(casters.find((c) => c.of === clippings.mesh).m, castRT, castCam, castScene)
  renderer.setRenderTarget(rt)
  if (wet) bed.build(P.marsh.look === 'painted') // (last: it draws at once, so whatever is asked for after it would wait for its shader)
}
// A program's first draw still asks the driver a few things (its logs, where its uniforms are), and each answer
// waits for the frames in flight: on a slow GPU that holds the frame. So once a map is up they are asked
// between frames, a program at a time, as each finishes compiling
const asked = new Set()
let asking = false
async function readyAsked() {
  if (asking) return
  asking = true
  const pause = (ms) => new Promise((r) => setTimeout(r, ms))
  await pause(1500)
  for (const m of asked) {
    const p = renderer.properties.get(m).currentProgram
    for (let i = 0; p && !p.isReady() && i < 300; i++) await pause(100)
    p?.getUniforms()
    asked.delete(m)
    await pause(40)
  }
  asking = false
}
const groundGrid = (N) => {
  const g = new THREE.PlaneGeometry(2, 2, N, N).rotateX(-Math.PI / 2)
  const a = g.attributes.position
  const warp = (u) => Math.sign(u) * Math.pow(Math.abs(u), 1.6) // unit disc; the shader scales it to uGroundR
  for (let i = 0; i < a.count; i++) {
    const x = a.getX(i), z = a.getZ(i)
    const r = Math.max(Math.abs(x), Math.abs(z)), l = Math.hypot(x, z)
    const k = l > 1e-6 ? r / l : 1 // square grid pulled into a disc
    a.setXYZ(i, warp(x * k), 0, warp(z * k))
  }
  return g
}
const grids = { coarse: groundGrid(300), fine: null } // (fine: the Volcano's and the exotic maps', whose banks rise within a stride; made when it is first opened)
const ground = new THREE.Mesh(grids.coarse, groundMats.meadow)
ground.frustumCulled = false
scene.add(ground)
// (and the Rocky Falls' land under their rim: a sheet of its own, that goes on in under the cliff)
const lowGrid = (t) => { // (the turf on its ridges: cascade.js)
  const g = new THREE.BufferGeometry(), put = (k, a, n) => g.setAttribute(k, new THREE.BufferAttribute(a, n))
  put('position', t.vert, 3); put('normal', t.face, 3); put('aRim', t.rim, 4)
  return g.setIndex(new THREE.BufferAttribute(t.ind, 1))
}
const lowR = { value: 22 }, lowO = { value: new THREE.Vector2() }, lowGround = new THREE.Mesh(grids.coarse, mat(S.groundVert, S.groundFrag, { defines: { COVER: 3, STONY: 1, SOIL: 1, ABYSS: 1, RIM: 1, FALLS: 1, LOWER: 1 } }, { uClip: groundClip, uGroundR: lowR, uGroundOrigin: lowO }))
lowGround.frustumCulled = lowGround.visible = false
lowGround.renderOrder = 1 // (after the rock and the water, that hide most of it: it is the dearest of them to paint)
scene.add(lowGround)

const bladeMat = (mode) => mat(S.bladeVert, S.toneFrag, { side: THREE.DoubleSide }, {
  uTile: { value: new THREE.Vector4(0, 0, 1, mode) },
  uBladeK: { value: new THREE.Vector2(1, 1) },
})
const near = new THREE.Mesh(new THREE.BufferGeometry(), bladeMat(0))
const far = new THREE.Mesh(new THREE.BufferGeometry(), bladeMat(1))
for (const m of [near, far]) { m.frustumCulled = false; scene.add(m) }
// (on the Volcano the same, lit from the side by the magma, and what burns glows; on the Exotic Dunes with their feet in the mineral, on the Exotic Stream in the salt)
const bladeMats = []
const dressed = (m) => {
  const as = (defines) => mat(m.material.vertexShader, m.material.fragmentShader, { side: THREE.DoubleSide, defines }, m.material.uniforms)
  bladeMats.push({ m, plain: m.material, volcano: as({ EMBERLIT: 1 }), exotic: as({ VIOLET: 1 }), pink: as({ SALT: 1 }) })
}
dressed(near)
dressed(far)
const dressBlades = (map) => { for (const b of bladeMats) b.m.material = b[map] ?? b.plain }
// (and what flies loose: on the Exotic Dunes it is the mineral, on the Exotic Stream the salt, in its two pinks)
const looseMats = []
const loose = (m, as) => looseMats.push({ m, plain: m.material, exotic: as({ ...m.material.defines, VIOLET: 1 }) })
const dressLoose = (map) => { for (const b of looseMats) b.m.material = (map === 'pink' ? b.exotic : b[map]) ?? b.plain }
// seed stalks over the near blades' clumps (they wrap with the near tile)
const stalks = new THREE.Mesh(new THREE.BufferGeometry(), mat(S.stalkVert, S.toneFrag, { side: THREE.DoubleSide }, { uTile: near.material.uniforms.uTile }))
stalks.frustumCulled = false
dressed(stalks)
scene.add(stalks)
// clover's trefoil leaves, three per near clump (only drawn where clover grows)
// the Marsh's reed beds and lily pads (only there), each on a tile of its own around the focus
const reeds = new THREE.Mesh(buildReeds(64), mat(S.reedVert, S.toneFrag, { side: THREE.DoubleSide }, {
  uReedTile: { value: new THREE.Vector4(0, 0, 64, 0.88) }, uReed: { value: new THREE.Vector4() },
  uReedRows: { value: new THREE.Vector4(ROW.rainreed, ROW.petalOrange, ROW.wither, 0) },
}))
reeds.frustumCulled = false
reeds.visible = false
scene.add(reeds)
// how what casts a shadow is drawn (drawCast): of two, the higher stays
const CASTS = {
  glslVersion: THREE.GLSL3, fragmentShader: S.castFrag, defines: { CAST: 1 },
  side: THREE.DoubleSide, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
}
const PALMD = { value: null } // (the picture's depth: below)
// where the rocks along the Marsh's shores and the Stream's banks lie, by the Volcano's magma and in the Beach's surf (rocks.js)
const rocks = createRocks(U)
const bed = createBed(renderer, mat, U) // (and the stones of the bed under the water: bed.js)
// (and the Beach's palms: palms.js)
const PALMU = { uPalmK: { value: new THREE.Vector4(ROW.lush, ROW.wither, ROW.snow, 1) } }
const palms = createPalms(renderer, {
  shown: (u) => mat(S.palmVert, S.palmFrag(), { side: THREE.DoubleSide }, { ...PALMU, ...u }),
  thin: (u) => mat(S.palmVert, S.palmFrag(), { side: THREE.DoubleSide, defines: { THIN: 1 } }, { ...PALMU, ...u, uDepth: PALMD }),
  cast: (u) => new THREE.ShaderMaterial({ ...CASTS, vertexShader: S.palmVert, uniforms: { ...U, ...PALMU, ...u, uCast: { value: null } } }),
})
scene.add(palms.group)
const forms = createFormations(renderer, mat, U) // (and the Exotic Dunes': formations.js)
scene.add(forms.group)
const stones = createStones(renderer, mat, U) // (all the others, and those of the rocky maps, and the field the grass, the ground and the water read them from: stones.js)
scene.add(stones.group)
const cliff = createCliff(renderer, mat, U, stones) // (the Rocky Snow's headland's drop: cliff.js)
const massif = createMassif(renderer, mat, U, stones) // (the rock of the Rocky Falls' ridges: massif.js)
scene.add(massif.mesh)
const canyon = createCanyon(renderer, mat, U, stones) // (the Rocky Dunes' cliffs: canyon.js)
const valley = createValley(renderer, mat, U, stones); Object.assign(lowGround.material.uniforms, { uValeN: valley.own.uValeN, uValeD: valley.own.uValeD, uStoneR: stones.rows }) // (and what it looks down on: valley.js. The Rocky Falls have both too)
const lilies = new THREE.Mesh(buildLilies(60), mat(S.lilyVert, S.lilyFrag, { side: THREE.DoubleSide }, {
  uLilyTile: { value: new THREE.Vector4(0, 0, 60, 0.88) }, uLily: { value: new THREE.Vector4() },
  uLilyRows: { value: new THREE.Vector4(ROW.base, ROW.cloverWhite, ROW.petalPink, ROW.petalGold) },
  ...WAVEU,
}))
lilies.frustumCulled = false
lilies.visible = false
scene.add(lilies)
const lilyFlowers = new THREE.Mesh(buildLilies(36, 0.5, 37, true), lilies.material)
lilyFlowers.frustumCulled = false
lilies.add(lilyFlowers)
const trefoils = new THREE.Mesh(new THREE.BufferGeometry(), mat(S.trefoilVert, S.toneFrag, { side: THREE.DoubleSide }, { uTile: near.material.uniforms.uTile }))
trefoils.frustumCulled = false
scene.add(trefoils)
// wildflowers over the near clumps (they wrap with the near tile); petal edges by alpha to coverage
const flowers = new THREE.Mesh(new THREE.BufferGeometry(), mat(S.flowerVert, S.flowerFrag, { side: THREE.DoubleSide, alphaToCoverage: true }, {
  uTile: near.material.uniforms.uTile,
  uFlower: { value: new THREE.Vector4() },
  uPetalRows: { value: new THREE.Vector4(ROW.cloverWhite, ROW.petalBlue, ROW.petalOrange, ROW.petalPink) },
  uGoldRow: { value: ROW.petalGold },
}))
flowers.frustumCulled = false
scene.add(flowers)
// what comes off the grass as it is cut (clippings.js), and what it finds under it as it falls
const clippings = createClippings(mat(S.clipVert, S.toneFrag, { side: THREE.DoubleSide }, { uKinds: { value: null }, ...WAVEU }), {
  under: (x, z, o, slope) => underAt(x, z, o, slope),
  water: (x, z, o) => waterAt(x, z, o),
  keep: (p, i) => { if (running()) current.keep(p, i) },
  level: () => (!hasWater() ? -Infinity : world.map === 'beach' ? marsh.level + washTop() : deepSea() ? sea.level + sea.high : marsh.level),
  runs: () => (world.map === 'beach' || deepSea() ? levelAt : null),
  burn(x, y, z) { embers.burn(x, y, z, state.time); handSound.touch('sizzle', 1, panAt(x, z)) },
  // over the Volcano's magma the air rises, and draws more in along the ground from both banks: so what is cut beside it is
  // drawn over it, and hangs there a moment
  draught(x, z, o) {
    if (world.map !== 'volcano') return false
    const dc = lavaDC(x), q = 1 / Math.sqrt(1 + dc * dc), ac = (z - lavaC(x)) * q, e = Math.abs(ac) - lavaHW(x) - lavaReach(x, z)
    if (e > 2.2) return false
    const v = 1.3 * (e > 0 ? Math.exp(-e / 0.8) : Math.max(0, 1 + e / 0.9)) * -Math.sign(ac)
    o.x = -dc * q * v
    o.z = q * v
    o.lift = 0.5 * (1 - smooth(-0.2, 0.7, e))
    return true
  },
})
dressed(clippings.mesh)
scene.add(clippings.mesh)
// snowflakes and flying sand: a quad each, as many as P.snow.flakes or P.sand.grains can ask for; each
// is out or not by its own threshold against its part's share (uFlake2.w, uGrain.w). Rain takes the
// first RAIN_DROPS as its streaks and the rest, in order, as its splashes' droplets (six to a drop)
const FLAKES_MAX = 13200, RAIN_DROPS = 8000
// (how wide a box round the focus they fill, m; and of what the wind carries, so many more than P says, which is for one 26 m wide)
const RAIN_BOX = 27, BLOWN_BOX = 36, BLOWN_MORE = 1.5
const flakes = (() => {
  const g = new THREE.InstancedBufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3))
  g.setIndex([0, 1, 2, 2, 1, 3])
  const a = new Float32Array(FLAKES_MAX * 4)
  let seed = 7919 // seeded, so a still of the Snowfield comes out the same every time
  for (let i = 0; i < a.length; i++) a[i] = (seed = (seed * 16807) % 2147483647) / 2147483647
  g.setAttribute('aFlake', new THREE.InstancedBufferAttribute(a, 4))
  g.instanceCount = FLAKES_MAX
  const m = new THREE.Mesh(g, mat(S.flakeVert, S.flakeFrag, { alphaToCoverage: true }, {
    uFlakeT: { value: 0 },
    uTravel: { value: new THREE.Vector4() },
    uFlake: { value: new THREE.Vector4(26, 8, 0.9, 0.022) },
    uFlake2: { value: new THREE.Vector4() },
    uPale: { value: 0 }, uStreak: { value: 0 },
    uGrain: { value: new THREE.Vector4() },
    uSplash: { value: new THREE.Vector4(0, 0, 0, RAIN_DROPS) },
  }))
  m.frustumCulled = false
  m.visible = false
  scene.add(m)
  loose(m, (defines) => mat(S.flakeVert, S.flakeFrag, { alphaToCoverage: true, defines }, m.material.uniforms))
  return m
})()
// ash coming down over the Volcano: the same quads. (It leaves the scene's alpha as it is: there that says what glows)
const ashes = new THREE.Mesh(flakes.geometry, mat(S.ashVert, S.ashFrag, { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }, {
  uFall: { value: new THREE.Vector4(24, 6.5, 0.0135, 0) }, uFallAt: { value: new THREE.Vector4() }, uFallen: { value: new THREE.Vector2() },
}))
ashes.frustumCulled = ashes.visible = false
ashes.renderOrder = 5
scene.add(ashes)
// fireflies over the Meadow at night (fireflies.js), and the picture their light is gathered in
const FLYL = 2 * FLY_R + 3, flyRT = new THREE.WebGLRenderTarget(384, 384, { type: THREE.HalfFloatType, format: THREE.RGFormat, depthBuffer: false })
const FLY_LIT = [0.51, 0.71, 0.3] // the colour of the grass they light
const FLYU = { uFlySize: { value: 0.27 }, uFlyReach: { value: 1.7 } }
const fireflies = createFireflies(
  mat(S.fireflyVert, S.fireflyFrag, { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }, FLYU),
  mat(S.flyLightVert, S.flyLightFrag, { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }, { ...FLYU, uFlyL: { value: null } }), // (it can't read what it draws)
  { under: (x, z, o) => underAt(x, z, o), ground: terrainHeight })
scene.add(fireflies.mesh)
U.uFlyL.value = flyRT.texture
const night = { out: 0 } // how many of them the hour and the weather have out (0..1): applyDay
function stepFireflies() {
  if (world.map === 'volcano' || world.map === 'exotic' || world.map === 'pink') return // (there the magma's light is in its place, or the mineral's: lavaLight, mineralLight)
  U.uFlyK.value.x = 0
  if (like() !== 'meadow') return
  const W = U.uWind.value.x, blow = smooth(0.6, 1.5, W), d = U.uWindDir.value
  const h = (P.tod.hour + 12) % 24 // (12 at midnight)
  fireflies.update(state.time, {
    n: night.out * (1 - 0.6 * blow), cx: _f.x, cz: _f.z, x: pointer.x, z: pointer.z, k: state.cursorK * (pointer.over ? 1 : 0),
    wx: d.x * W * 0.22, wz: d.y * W * 0.22, lower: 1 - 0.55 * blow, slow: 1 + 0.25 * smooth(8.5, 16, h), // (the cooler the night, the slower)
  }, Math.min(1, 2 / state.speed)) // (a fast world would have them flicker)
  if (!fireflies.mesh.visible) return
  drawFlyLight(h)
}
function drawFlyLight(h) {
  if (P.fireflyLight <= 0) return
  U.uFlyR.value.set(_f.x - FLYL / 2, _f.z - FLYL / 2, FLYL, FLYL)
  // (in the half-light of dusk it tells less)
  const k = P.fireflyLight * (0.5 + 0.5 * smooth(7.2, 8.6, h) * (1 - smooth(16.8, 17.6, h)))
  // What turns the hour's grass, where this light would lift it to, into its own warm green, no lighter: so it is the same
  // light over a blue-green night and a mauve dusk
  const { data, width } = lut.tex.image, i = (ROW.base * width + Math.round(0.82 * (width - 1))) * 4
  const luma = (r, g, b) => 0.3 * r + 0.55 * g + 0.15 * b, l = luma(data[i], data[i + 1], data[i + 2]) / luma(...FLY_LIT), t = Math.min(1, 0.8 * k)
  U.uFlyK.value.set(0.28 * k, ...FLY_LIT.map((c, j) => 1 + (Math.min(2, (c * l) / Math.max(data[i + j], 1)) - 1) * t))
  renderer.getClearColor(_mClear)
  const alpha = renderer.getClearAlpha()
  renderer.setClearColor(0x000000, 0)
  renderer.setRenderTarget(flyRT)
  renderer.clear()
  renderer.render(fireflies.scene, postCam)
  renderer.setClearColor(_mClear, alpha)
}
// the field as the water mirrors it (renderReflection), made when there is first water to show it
const mirrored = new Map()
function mirrorOf(blades) {
  if (!mirrored.has(blades)) mirrored.set(blades, buildMirrorBlades(blades, blades === near.geometry ? 3 : 2))
  return mirrored.get(blades)
}
// ---- the shadows the grass throws (shaders: grassTopFrag, grassShadeFrag) -------------------------------
// how high its tufts stand over the near tile (clumpTops); what stands round the focus now; and how high the
// shadows reach there. The window holds the near tile and moves by 75 cm at a time, whole texels of both and of the softer copies the
// shadows are read from, so nothing in it crawls as the view turns
// (from close to, 24 m of it; zoomed out, the whole of the tile)
const TOPS = 1024, nearIs = () => Math.max(U.uNearC.value.z, U.uNearC.value.w) > 8.6
const tops = { value: new THREE.DataTexture(new Uint8Array(TOPS * TOPS), TOPS, TOPS, THREE.RedFormat, THREE.UnsignedByteType) }, topTile = { value: 28 }
Object.assign(tops.value, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true })
const shadeOpts = { type: THREE.HalfFloatType, format: THREE.RGFormat, depthBuffer: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true }
const topRT = new THREE.WebGLRenderTarget(1024, 1024, { ...shadeOpts, format: THREE.RedFormat })
const shadeRT = new THREE.WebGLRenderTarget(768, 768, shadeOpts)
const flat = { depthTest: false, depthWrite: false }, noShade = { uGrassSh: { value: null } } // (it can't read what it draws)
const topMat = mat(S.bakeVert, S.grassTopFrag, flat, { ...noShade, uTops: tops, uTopTile: topTile })
const shadeMat = mat(S.bakeVert, S.grassShadeFrag, flat, { ...noShade, uTop: { value: topRT.texture } })
U.uGrassSh.value = shadeRT.texture
// (the snow and the sand have shadows of their own: the straw and the tussocks stand apart there)
const shadesGrass = (map = world.map) => like(map) === 'meadow' || rainy(map)
function drawGrassShade() {
  if (U.uGrassK.value.x <= 0) return
  const c = U.uNearC.value, SHADE_WIN = nearIs() ? P.lod.nearTile + 3 : 24, s = SHADE_WIN / 32, d = U.uSunDir.value
  U.uGrassK.value.w = 1.18 - 0.075 * Math.min(1.5, d.y / Math.max(Math.hypot(d.x, d.z), 1e-3)) // (measured: the mean of shadeRT.r over its grass's height)
  U.uGrassShRect.value.set(Math.round(c.x / s) * s - SHADE_WIN / 2, Math.round(c.y / s) * s - SHADE_WIN / 2, SHADE_WIN, SHADE_WIN)
  pass(topMat, topRT)
  pass(shadeMat, shadeRT)
}
// ---- the shadows the plants cast (shaders: CAST) -------------------------------------------------------------
// The near plants drawn again, laid down along the light onto the ground round the focus (seen from straight above). The
// window moves by whole texels of its softer copies too, so nothing in it crawls
const CAST = 2048
const castRT = new THREE.WebGLRenderTarget(CAST, CAST, { type: THREE.UnsignedByteType, format: THREE.RGFormat, depthBuffer: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true })
const castScene = new THREE.Scene(), castCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
const casters = [near, stalks, trefoils, reeds, clippings.mesh].map((of) => {
  const vert = { [near.uuid]: S.bladeVert, [stalks.uuid]: S.stalkVert, [trefoils.uuid]: S.trefoilVert, [reeds.uuid]: S.reedVert, [clippings.mesh.uuid]: S.clipVert }[of.uuid]
  const m = new THREE.Mesh(of.geometry, new THREE.ShaderMaterial({ ...CASTS, vertexShader: vert, uniforms: { ...of.material.uniforms, uCast: { value: null } } })) // (it can't read what it draws)
  m.frustumCulled = false
  castScene.add(m)
  return { of, m }
})
const castPalms = new THREE.Group()
castScene.add(castPalms)
U.uCast.value = castRT.texture
let castOf = null
function drawCast() {
  const K = U.uCastK.value
  // (an untouched Meadow shows no open ground for them to fall on)
  if ((K.x <= 0 && K.y <= 0) || (world.map === 'meadow' && !sown.size && state.now > cutUntil)) { U.uCastRect.value.z = 0; return }
  const c = U.uNearC.value, CAST_WIN = nearIs() ? P.lod.nearTile + 1 : 22, s = (CAST_WIN / CAST) * 32
  K.w = CAST_WIN / CAST
  U.uCastRect.value.set(Math.round(c.x / s) * s - CAST_WIN / 2, Math.round(c.y / s) * s - CAST_WIN / 2, CAST_WIN, CAST_WIN)
  if (castOf !== near.geometry) {
    castOf = near.geometry
    casters[0].m.geometry = buildCastBlades(castOf, 3)
  }
  for (const { of, m } of casters) { if (of !== near) m.geometry = of.geometry; m.visible = of.visible }
  castPalms.visible = palms.group.visible
  if (palms.casts.length > castPalms.children.length) castPalms.add(...palms.casts)
  castCam.position.copy(U.uSunDir.value)
  castCam.lookAt(0, 0, 0)
  renderer.getClearColor(_mClear)
  const alpha = renderer.getClearAlpha()
  renderer.setClearColor(0x000000, 0)
  renderer.setRenderTarget(castRT)
  renderer.clear()
  renderer.render(castScene, castCam)
  renderer.setClearColor(_mClear, alpha)
}
// ---- the shadows on the Exotic Ice's sides -------------------------------------------------------------------------
// The ice as the sun sees it, looking at the middle from uBergM's side: how far off the nearest of it is (iceFrag's sunOn, which also takes from it how much ice the light has come
// through). Drawn again only when the sun has moved a sixth of a degree
const BERG = 2048, BERG_R = 33, BERG_Z = 90 // (its texels, how far from the middle it reaches to every side, how deep it is, m)
const bergRT = new THREE.WebGLRenderTarget(4, 4, { format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) })
const bergCam = new THREE.OrthographicCamera(-BERG_R, BERG_R, BERG_R, -BERG_R, 0, BERG_Z), bergScene = new THREE.Scene(), bergMesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), bergSun = new THREE.Vector3()
bergMesh.frustumCulled = false
bergScene.add(bergMesh)
Object.assign(groundMats.ice.uniforms, { uBergT: { value: bergRT.depthTexture }, uBergM: { value: new THREE.Matrix4() }, uBergZ: { value: BERG_Z } })
function drawBergs() {
  if (world.map !== 'ice') { if (bergRT.width > 4) { bergRT.setSize(4, 4); bergSun.set(0, 0, 0) } return }
  if (bergSun.distanceToSquared(U.uSunDir.value) < 9e-6) return
  bergSun.copy(U.uSunDir.value)
  if (bergRT.width < BERG) bergRT.setSize(BERG, BERG)
  bergMesh.geometry = ground.geometry
  bergCam.position.copy(bergSun).multiplyScalar(BERG_Z / 2)
  bergCam.lookAt(0, 0, 0)
  bergCam.updateMatrixWorld()
  renderer.setRenderTarget(bergRT)
  renderer.clear()
  renderer.render(bergScene, bergCam)
  groundMats.ice.uniforms.uBergM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(bergCam.projectionMatrix).multiply(bergCam.matrixWorldInverse)
}
function rebuildBlades() {
  const B = P.blades, L = P.lod
  for (const g of mirrored.values()) g.dispose()
  mirrored.clear()
  near.geometry.dispose()
  near.geometry = buildBlades({ tile: L.nearTile, density: B.density, perClump: B.perClump, clumpR: B.clumpR, rows: 5 })
  near.material.uniforms.uTile.value.z = L.nearTile
  topTile.value = L.nearTile
  tops.value.image.data = clumpTops(near.geometry.userData.clumps, L.nearTile, TOPS)
  tops.value.needsUpdate = true
  stalks.geometry.dispose()
  stalks.geometry = buildStalks(near.geometry.userData.clumps)
  trefoils.geometry.dispose()
  trefoils.geometry = buildTrefoils(near.geometry.userData.clumps)
  indexTrefoils()
  flowers.geometry.dispose()
  flowers.geometry = buildFlowers(near.geometry.userData.clumps)
  far.geometry.dispose()
  far.geometry = buildBlades({ tile: L.farTile, density: L.farDensity, perClump: Math.max(2, Math.round(B.perClump / 2)), clumpR: B.clumpR * 1.6, rows: 3, seed: 11 })
  far.material.uniforms.uTile.value.z = L.farTile
}

// ---- depth of field ----------------------------------------------------------------------------
// 8-bit colour, 4x MSAA, and a depth texture the blur passes read
const sceneRT = new THREE.WebGLRenderTarget(1, 1, { samples: 4, depthBuffer: true, depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType) })
const halfOpts = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }
const halfRT = new THREE.WebGLRenderTarget(1, 1, halfOpts)
const blurRT = new THREE.WebGLRenderTarget(1, 1, halfOpts)
const DOF = { uDof: { value: new THREE.Vector4() }, uSide: { value: new THREE.Vector4() }, uDepth: { value: sceneRT.depthTexture }, uClip: { value: new THREE.Vector2(0.1, 300) }, uSeaP: { value: new THREE.Vector4() } } // (uSeaP: the Exotic Beach's sea, which is as far off as it is, not as what lies under it: seenDepth in shaders.js)
// the godray haze is added in the post passes: it needs the beams, the cloud light and the camera ray
const RAYU = { uRayTime: U.uRayTime, uRayA: U.uRayA, uRayS: U.uRayS, uRayP: U.uRayP, uRayCol: U.uRayCol, uSunDir: U.uSunDir, uKey: U.uKey, uDyn: U.uDyn, uDynRect: U.uDynRect, uCamPos: U.uCamPos, uInvProj: { value: new THREE.Matrix4() }, uCamWorld: { value: new THREE.Matrix4() } }
const post = (frag, u) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: S.bakeVert, fragmentShader: frag, uniforms: { ...DOF, ...RAYU, ...u }, depthTest: false, depthWrite: false })
const cocMat = post(S.cocFrag, { uScene: { value: sceneRT.texture } })
const gatherMat = post(S.gatherFrag, { uHalf: { value: halfRT.texture }, uTexel: { value: new THREE.Vector2() } })
// the glow: bright parts of the half-res scene, blurred at a quarter and at an eighth of the resolution
const bloomRT = [0, 1, 2, 3].map(() => new THREE.WebGLRenderTarget(1, 1, halfOpts)) // quarter A, B; eighth A, B
const brightMat = post(S.brightFrag, { uSrc: { value: halfRT.texture }, uTexel: { value: new THREE.Vector2() }, uBloomK: { value: new THREE.Vector4() } })
const blurMat = post(S.blurFrag, { uSrc: { value: null }, uDir: { value: new THREE.Vector2() } })
// the light in the air on the Dunes, at a quarter of the resolution (shaders: airFrag): walked, then smoothed
const airRT = [0, 1].map(() => new THREE.WebGLRenderTarget(1, 1, halfOpts))
const AIRU = { uAir: { value: new THREE.Vector4() }, uAir2: { value: new THREE.Vector4() }, uAirF: { value: 9 }, uDust: { value: new THREE.Vector2() }, uMistA: { value: new THREE.Vector3() }, uMistB: { value: new THREE.Vector3() } }
const airMat = post(S.airFrag, { ...AIRU, uTerrain: U.uTerrain, uTerrRect: U.uTerrRect, uSandN: U.uSandN, uWindDir: U.uWindDir, uBg: U.uBg })
const airBlurMat = post(S.airBlurFrag, { uSrc: { value: airRT[0].texture }, uTexel: { value: new THREE.Vector2() } })
brightMat.uniforms.uAirTex = { value: airRT[1].texture }
// (and both as the Volcano has them: with the magma's fumes in the air, and the magma in the glow; as the Exotic Dunes' mineral is too)
const hotOf = (m, defines, u) => Object.assign(post(m.fragmentShader, { ...m.uniforms, ...u }), { defines })
const airHotMat = hotOf(airMat, { HOT: 1 }, { uFlyL: U.uFlyL, uFlyR: U.uFlyR, uMagK: U.uMagK })
const airMistMat = hotOf(airMat, { MIST: 1 }, { uFlyL: U.uFlyL, uFlyR: U.uFlyR }), airBlurMistMat = hotOf(airBlurMat, { MIST: 1 }, {}) // (and the Exotic Dunes', with the mineral's haze)
const brightHotMat = hotOf(brightMat, { GLOW: 1 }, { uGlowTex: { value: sceneRT.texture } })
const compNow = () => (world.map === 'volcano' ? compHotMat : world.map === 'exotic' ? compMistMat : (world.map === 'beach' || rocky()) && compMistMat.uniforms.uThinOn.value ? compThinMat : compMat)
const airNow = () => (world.map === 'volcano' ? airHotMat : world.map === 'exotic' || world.map === 'pink' ? airMistMat : airMat), brightNow = () => (world.map === 'exotic' ? brightMistMat : world.map === 'volcano' || world.map === 'pink' ? brightHotMat : brightMat)
const GRADEU = {
  // (the Dunes' film finish: shaders, film)
  uFilm: { value: new THREE.Vector4() }, uFilm2: { value: new THREE.Vector3() }, uLift: { value: new THREE.Vector3() }, uGain: { value: new THREE.Vector3() },
  uAirTex: { value: airRT[1].texture },
  uBloom1: { value: bloomRT[0].texture }, uBloom2: { value: bloomRT[2].texture },
  uGrade: { value: new THREE.Vector4() }, uBloomTint: { value: new THREE.Vector3() }, uVigTint: { value: new THREE.Vector3() }, uAspect: { value: 1 },
}
// The sky (daylight.js SKY, shaders: SKY): what the water mirrors, and a dome for a view that reaches over the
// horizon. The game camera's never does, so there the dome is not drawn
const SKYU = {
  uSkySun: { value: new THREE.Vector3(0, 1, 0) }, uSkyZen: { value: new THREE.Vector3() }, uSkyHor: { value: new THREE.Vector3() },
  uSkyGlow: { value: new THREE.Vector3() }, uSkyAnti: { value: new THREE.Vector3() }, uSkyK: { value: new THREE.Vector4() }, uSkyC: { value: new THREE.Vector4() },
}
const uNight = { value: 0 }
groundMats.ice.uniforms.uNight = uNight
const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), new THREE.ShaderMaterial({
  glslVersion: THREE.GLSL3, vertexShader: S.skyVert, fragmentShader: S.skyFrag, side: THREE.BackSide, depthWrite: false,
  uniforms: { ...SKYU, uNight, uSunDir: U.uSunDir, uKey: U.uKey, uBg: U.uBg, uWindDir: U.uWindDir, uTime: U.uTime },
}))
dome.frustumCulled = false
dome.renderOrder = 10 // after the land, which hides most of it
dome.visible = false
scene.add(dome)
// where the sun and the moon stand, and which of them lights the land (skyAt)
const sky = { sun: new THREE.Vector3(), moon: new THREE.Vector3(), light: new THREE.Vector3(), sunEl: 0, moonEl: 0, k: 1, lvl: 0, night: 0 }
// what the view's own direction changes each frame (viewLight), before it does
const lightBase = { bg: new THREE.Vector3(), tip: 0, root: 0, haze: 0, belt: 0, back: 0 }
// the Marsh's water, drawn over the scene before the blur (only there: elsewhere the passes read the scene)
const waterRT = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false })
// Its reflections: a planar reflection. The scene is drawn again from the camera's mirror image under the
// water's surface (at half resolution: the water softens it anyway), with that camera's near plane tilted
// onto the surface so nothing under the water gets in (an oblique near plane, after Lengyel). What it
// sees over the surface is what the surface mirrors, whole, from any angle (a trace through the screen's
// own image could only mirror what was on screen, and broke thin reeds into stepped scraps). Cleared to
// nothing, so the water's own sky shows where the reflection meets no land.
const reflRT = new THREE.WebGLRenderTarget(1, 1, { samples: 4, depthBuffer: true })
const mirror = new THREE.PerspectiveCamera()
const _mp = new THREE.Vector3(), _md = new THREE.Vector3(), _mu = new THREE.Vector3(), _mq = new THREE.Vector4(), _mc = new THREE.Vector4()
const _mPlane = new THREE.Plane(), _mN = new THREE.Vector3(0, 1, 0), _mO = new THREE.Vector3(), _mClear = new THREE.Color()
function renderReflection(cam, level) {
  mirror.copy(cam)
  cam.getWorldPosition(_mp)
  cam.getWorldDirection(_md)
  _mu.set(0, 1, 0).applyQuaternion(cam.quaternion)
  mirror.position.set(_mp.x, 2 * level - _mp.y, _mp.z)
  mirror.up.set(_mu.x, -_mu.y, _mu.z)
  mirror.lookAt(mirror.position.x + _md.x, mirror.position.y - _md.y, mirror.position.z + _md.z)
  mirror.updateMatrixWorld()
  // the near plane onto the water's surface (in the mirror camera's view space)
  _mPlane.setFromNormalAndCoplanarPoint(_mN, _mO.set(0, level, 0)).applyMatrix4(mirror.matrixWorldInverse)
  _mc.set(_mPlane.normal.x, _mPlane.normal.y, _mPlane.normal.z, _mPlane.constant)
  const e = mirror.projectionMatrix.elements
  _mq.set((Math.sign(_mc.x) + e[8]) / e[0], (Math.sign(_mc.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14])
  _mc.multiplyScalar(2 / _mc.dot(_mq))
  e[2] = _mc.x; e[6] = _mc.y; e[10] = _mc.z + 1; e[14] = _mc.w
  mirror.projectionMatrixInverse.copy(mirror.projectionMatrix).invert()
  // what floats on the water lies in the surface (the lily pads, the clippings): left out of it
  const hide = [lilies, clippings.mesh, flakes, dome, cliff.mesh, valley.mesh].filter(Boolean), was = hide.map((m) => m.visible)
  hide.forEach((m) => (m.visible = false))
  palms.mirrored(true)
  renderer.getClearColor(_mClear)
  const alpha = renderer.getClearAlpha()
  renderer.setClearColor(0x000000, 0)
  // drawing the field again costs by the vertex, so half its blades, broader and in fewer rows, stand in for it:
  // the water shows them small, bent and smeared
  const field = [near, far], full = field.map((m) => m.geometry), broad = 1.8
  field.forEach((m) => { m.geometry = mirrorOf(m.geometry); m.material.uniforms.uBladeK.value.x *= broad })
  renderer.setRenderTarget(reflRT)
  renderer.clear()
  if (world.map !== 'falls') renderer.render(scene, mirror) // (nearly all of the Rocky Falls lies under their river: that mirrors the sky alone)
  field.forEach((m, i) => { m.geometry = full[i]; m.material.uniforms.uBladeK.value.x /= broad })
  renderer.setClearColor(_mClear, alpha)
  hide.forEach((m, i) => (m.visible = was[i]))
  palms.mirrored(false)
  WATERU.uReflVP.value.multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse)
}
const WATERU = {
  ...SKYU, uLut: U.uLut, uMarsh: U.uMarsh, uMow: U.uMow, uEditRect: U.uEditRect, uDug: U.uDug, uBg: U.uBg, uWindDir: U.uWindDir, uTime: U.uTime, uLight2: U.uLight2, uGroundOrigin: U.uGroundOrigin, uGroundR: U.uGroundR,
  uWaterRow: { value: (ROW.water + 0.5) / LUT_ROWS }, uDyeRow: { value: (ROW.magma + 0.5) / LUT_ROWS }, uViewProj: { value: new THREE.Matrix4() }, uSky: { value: new THREE.Vector3() },
  uRefl: { value: reflRT.texture }, uReflVP: { value: new THREE.Matrix4() }, uClear: { value: new THREE.Vector4(1, 1, 1, 1) }, uFlow: { value: new THREE.Vector4() }, uFlowT: { value: 0 }, uTerrain: U.uTerrain, uTerrRect: U.uTerrRect, ...ROCKU, uReflK: { value: new THREE.Vector4(1, 0, 0, 0) },
  uWater: { value: new THREE.Vector4() }, uWater2: { value: new THREE.Vector4() }, uRain: U.uRain, uBed: U.uBed, uDrops: { value: new THREE.Vector4() }, uEdgeK: U.uEdgeK,
  // the water as the cursor stirs it (fields.stepWave)
  ...WAVEU, uWaveK2: { value: new THREE.Vector4(0, 0, fields.W.wave.texel, 0) },
  uShore: U.uShore, uShoreRect: U.uShoreRect, uSurf: U.uSurf, uSurf2: U.uSurf2, uSandN: U.uSandN, uLace: { value: null }, uFroth: { value: fields.frothTex }, // (the Beach's)
  ...fields.COLU, uGlow: U.uGlow, uDeep: U.uDeep, // (the Exotic Beach's)
}
// still water, the Stream's (FLOWING) and the Dunes' puddles (SANDY): each compiled when a map first needs it
const waterMat = post(S.waterFrag, { uScene: { value: sceneRT.texture }, ...WATERU })
const streamMat = post(S.waterFrag, waterMat.uniforms)
streamMat.defines = { FLOWING: 1 }
const fallsMat = post(S.waterFrag, waterMat.uniforms) // (and the Rocky Falls': the same water on another course, that ends at an edge)
fallsMat.defines = { FLOWING: 1, FALLS: 1 }
const showerMat = post(S.showerFrag, waterMat.uniforms) // (rain with no water under it: the Meadow's)
const puddleMat = post(S.waterFrag, waterMat.uniforms)
puddleMat.defines = { SANDY: 1 }
const brineMat = post(S.waterFrag, waterMat.uniforms) // (and the Exotic Stream's: it runs, on its own course, and into what is raked beside it)
brineMat.defines = { FLOWING: 1, SANDY: 1, SALT: 1 }
const seaMat = post(S.seaFrag, waterMat.uniforms) // (and the Beach's sea, with its waves)
seaMat.defines = { SANDY: 1, SEA: 1 }
const bankMat = post(S.bankFrag, waterMat.uniforms) // (the white water of its waves, laid over it)
Object.assign(bankMat, { defines: { SEA: 1 }, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor })
const deepMat = post(S.deepFrag, waterMat.uniforms) // (and the Exotic Beach's, which is deep)
const waterOf = (map) => (deepSea(map) ? deepMat : map === 'stream' ? streamMat : map === 'falls' ? fallsMat : like(map) === 'desert' ? puddleMat : map === 'pink' ? brineMat : map === 'beach' ? seaMat : waterMat)
// The Marsh's and the Dunes' are the same but for the grooves: coming from one to the other for the first time, the
// other's draws the water till its own has compiled, so the game doesn't wait for it
const compiled = (m) => !!renderer.properties.get(m).currentProgram?.isReady()
function waterNow(map) {
  const own = waterOf(map), other = own === waterMat ? puddleMat : own === puddleMat ? waterMat : own
  return own !== other && !compiled(own) && compiled(other) ? other : own
}
// its rain: the snowflakes' quads and settings, drawn over the water once its pass is done (see rainFrag)
const rainScene = new THREE.Scene()
const rain = new THREE.Mesh(flakes.geometry, mat(S.flakeVert, S.rainFrag, { transparent: true, depthTest: false, depthWrite: false },
  { ...flakes.material.uniforms, uDepth: { value: sceneRT.depthTexture }, uScene: { value: sceneRT.texture } }))
// (over the Beach's sea they are seen against the water, not the pale sand under it: a small copy of the picture with the sea in it)
const behindRT = new THREE.WebGLRenderTarget(1, 1), behindMat = post(S.copyFrag, { uSrc: { value: waterRT.texture } })
rain.frustumCulled = false
rain.visible = false
Object.assign(rain.material.uniforms, SKYU) // (its drops take the sky's light)
rainScene.add(rain)
// and what a stroke through the water throws up (splash.js)
const splash = createSplash(mat(S.splashVert, S.splashFrag, { transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide },
  { ...SKYU, uWater2: WATERU.uWater2, uSplashT: { value: 0 }, uDepth: { value: sceneRT.depthTexture }, uScene: { value: sceneRT.texture } }), (x, z) => terrainHeight(x, z))
rainScene.add(splash.mesh)
// (and the body of a wave's splash against a boulder, on the Beach)
const plumes = createPlumes(new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: S.plumeVert, fragmentShader: S.plumeFrag, uniforms: { ...DOF, ...RAYU, ...WATERU, uSplashT: splash.mesh.material.uniforms.uSplashT },
  transparent: true, depthTest: false, depthWrite: false, side: THREE.BackSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }))
rainScene.add(plumes.mesh)
// and the sand a stroke throws up on the Dunes (sandsplash.js): in the scene, or, while there is a water pass, over it
// with the rain (the pass would take it for something under the water behind it)
const sandMat = (byHand) => mat(S.sandVert, S.sandFrag, { transparent: true, depthTest: !byHand, depthWrite: false, side: THREE.DoubleSide },
  { uSplashT: splash.mesh.material.uniforms.uSplashT, uByHand: { value: byHand }, uDepth: { value: byHand ? sceneRT.depthTexture : null }, uSnowy })
const uSnowy = { value: 0 }
const sandSplash = createSandSplash(sandMat(0), (x, z) => terrainHeight(x, z))
const sandOver = new THREE.Mesh(sandSplash.mesh.geometry, sandMat(1))
sandOver.frustumCulled = sandOver.visible = false
sandOver.onAfterRender = sandSplash.mesh.onAfterRender
scene.add(sandSplash.mesh)
loose(sandSplash.mesh, (defines) => mat(S.sandVert, S.sandFrag, { transparent: true, depthWrite: false, side: THREE.DoubleSide, defines }, sandSplash.mesh.material.uniforms))
// (over the Exotic Stream's river it is salt that flies, so this too has the coloured kind: the plain one took how much salt lay
// there for how wet it was, and drew it as soaked brown sand)
loose(sandOver, (defines) => mat(S.sandVert, S.sandFrag, { transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, defines }, sandOver.material.uniforms))
rainScene.add(sandOver)
// and what flies off the Volcano's magma and its ash (embers.js), and the tufts that catch fire beside it (fires.js)
const emberU = { uSplashT: splash.mesh.material.uniforms.uSplashT }
const embers = createEmbers(mat(S.emberVert, S.emberFrag, GLOWING, emberU), mat(S.emberVert, S.emberFrag, SMOKY, emberU), {
  ground: terrainHeight, tear: (x, z, R, k) => lava.tear(x, z, x, z, R, k), popped: (x, z, k) => handSound.touch('pop', k, panAt(x, z)),
})
scene.add(embers.smoke, embers.glow)
// and the Exotic Beach's fish (fish.js)
const fish = createFish(mat(S.fishVert, S.fishFrag, { side: THREE.DoubleSide }, { uWaterRow: WATERU.uWaterRow }), (x, z) => inView(x, z))
scene.add(fish.mesh)
loose(embers.smoke, (defines) => mat(S.emberVert, S.emberFrag, { ...SMOKY, defines }, emberU))
const fires = createFires(U, embers, {
  tuft: (x, z) => tuftAt(x, z), grown: (x, z) => grownAt(cellOf(x, z), speciesAt(cellOf(x, z))), ground: terrainHeight, regrow: (x, z) => regrowS(P, speciesAt(cellOf(x, z))), seen: (x, z) => inView(x, z),
  tall: (x, z) => P.blades.height * SPECIES[speciesAt(cellOf(x, z))].h - U.uSandK.value.y,
  low: (x, z, r, gone) => burnDown(x, z, r, gone),
})
// what floats down the Stream, its foam and leaves (flow.js): carried round its rocks by its current,
// drawn over the water after its pass and before the rain, hidden by hand where the scene stands in front
const current = createCurrent(stones.rim)
const floatScene = new THREE.Scene()
const floats = new THREE.Mesh(current.geo, mat(S.floatVert, S.floatFrag, { transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide }, { ...DOF, ...RAYU, ...WATERU }))
floats.frustumCulled = false
floats.visible = false
floatScene.add(floats)
// and what falls over the Rocky Falls' edge, with its spray (falls.js): drawn after them
const drift = createDrift(renderer, foamTile)
const pools = createPools(mat, { ...WATERU, uValeN: valley.own.uValeN, uValeD: valley.own.uValeD }, drift)
const falls = createFalls(mat, { ...DOF, ...WATERU, uValeN: valley.own.uValeN, uValeD: valley.own.uValeD, uPlunge: valley.own.uPlunge }, pools.PU, renderer)
scene.add(pools.mesh, falls.solid)
const bushes = createBushes(mat, {})
scene.add(bushes.mesh)
// a dev tool: the current drawn over the view, or as a plan (P.stream.debug, flow.js drawDebug, drawMap)
const dbg = { canvas: document.createElement('canvas'), drawn: false }
dbg.canvas.style.cssText = 'position:fixed;pointer-events:none;z-index:5'
document.body.appendChild(dbg.canvas)
function drawCurrent() {
  const on = P.stream.debug && like() === 'stream'
  if (!on) {
    if (dbg.drawn) { dbg.canvas.getContext('2d').clearRect(0, 0, dbg.canvas.width, dbg.canvas.height); dbg.drawn = false }
    return
  }
  const r = canvas.getBoundingClientRect()
  Object.assign(dbg.canvas.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' })
  if (dbg.canvas.width !== Math.round(r.width) || dbg.canvas.height !== Math.round(r.height)) { dbg.canvas.width = Math.round(r.width); dbg.canvas.height = Math.round(r.height) }
  // ('map': a plan of it round the focus instead, 80 px a metre)
  if (P.stream.debug === 'map') current.drawMap(dbg.canvas.getContext('2d'), dbg.canvas.width, dbg.canvas.height, _f.x, _f.z, 80)
  else current.drawDebug(dbg.canvas.getContext('2d'), camera(), dbg.canvas.width, dbg.canvas.height)
  dbg.drawn = true
}
const compMat = post(S.compositeFrag, { uScene: { value: sceneRT.texture }, uBlur: { value: blurRT.texture }, uOn: { value: 1 }, uDebug: { value: 0 }, uShimmer: { value: new THREE.Vector4() }, uStars: { value: new THREE.Vector4() }, ...GRADEU })
const compHotMat = hotOf(compMat, { HOT: 1 }, { uFlyL: U.uFlyL, uFlyR: U.uFlyR }), gatherMistMat = hotOf(gatherMat, { MIST: 1 }, {})
// the Exotic Dunes' rocks that stand in the way of the view (formations.js: front), a layer of their own over the picture, and it blurred
const thinRT = new THREE.WebGLRenderTarget(1, 1, { count: 2, samples: 4, depthBuffer: true, depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType) }), thinBlurRT = new THREE.WebGLRenderTarget(1, 1, halfOpts)
const thinBlurMat = post(S.thinBlurFrag, { uThin: { value: thinRT.texture }, uDepth: { value: thinRT.depthTexture }, uTexel: gatherMat.uniforms.uTexel, uThinOn: { value: 0 } })
const compMistMat = hotOf(compMat, { MIST: 1 }, { uThin: { value: thinRT.texture }, uThinB: { value: thinBlurRT.texture }, uThinD: { value: thinRT.depthTexture }, uThinOn: thinBlurMat.uniforms.uThinOn, uThinAir: { value: null } })
// (and the light in the air before it)
const thinAirRT = [0, 1].map(() => new THREE.WebGLRenderTarget(1, 1, halfOpts))
const thinAirMat = hotOf(airMistMat, { MIST: 1 }, { uDepth: thinBlurMat.uniforms.uDepth }), thinAirBlurMat = hotOf(airBlurMat, { MIST: 1 }, { uDepth: thinBlurMat.uniforms.uDepth, uSrc: { value: thinAirRT[0].texture } })
compMistMat.uniforms.uThinAir.value = thinAirRT[1].texture
const brightMistMat = hotOf(brightHotMat, { GLOW: 1, MIST: 1 }, { uThin: { value: thinRT.texture }, uThinG: { value: thinRT.textures[1] }, uThinOn: compMistMat.uniforms.uThinOn })
forms.thinM.uniforms.uDepth = DOF.uDepth
stones.behind(DOF.uDepth)
PALMD.value = sceneRT.depthTexture
// (and the Beach's palms that do: without the Exotic Dunes' mist)
const compThinMat = hotOf(compMat, { THIN: 1 }, { uThin: compMistMat.uniforms.uThin, uThinB: compMistMat.uniforms.uThinB, uThinD: compMistMat.uniforms.uThinD, uThinOn: compMistMat.uniforms.uThinOn })
const postQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2))
postQuad.frustumCulled = false
const postScene = new THREE.Scene().add(postQuad)
const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
function pass(material, rt) {
  postQuad.material = material
  renderer.setRenderTarget(rt)
  renderer.render(postScene, postCam)
}

// ---- cameras -----------------------------------------------------------------------------------
// low: the orbit camera used for the reference-match views
const low = new THREE.PerspectiveCamera(38, 1, 0.05, 300)
low.position.set(0, 1.5, 9.5)
const controls = new OrbitControls(low, canvas)
controls.target.set(0, 0.15, 0)
controls.enableDamping = true
controls.enablePan = false
controls.minDistance = 1.5
controls.maxDistance = 30
controls.maxPolarAngle = 1.53
controls.update()

// game: perspective, close and low, orbiting a focus point on the ground. Moves, turns and zoom ease in.
const game = new THREE.PerspectiveCamera(P.cam.fov, 1, 0.1, 300)
const G = {
  goal: { x: 0, z: 0, yaw: 0, pitch: P.cam.pitch, dist: P.cam.dist },
  cur: { x: 0, z: 0, yaw: 0, pitch: P.cam.pitch, dist: P.cam.dist },
  y: 0,
  lift: 0,
}
// (the Rocky Falls are looked at from further back than the other maps, so that all of the falls are in the picture, and what grows over them)
const farther = (map = world.map) => (map === 'falls' ? 2.15 : map === 'ice' ? 1.5 : 1)
const farthest = () => P.cam.maxDist * farther() * (world.map === 'falls' ? 0.86 : 1)
function clampGoal() {
  const g = G.goal, C = P.cam
  g.dist = Math.min(farthest(), Math.max(C.minDist, g.dist))
  g.pitch = C.pitch // the tilt is fixed: only where it looks, zoom and turn are the player's
  keepIn(g)
}
// How far the focus may go from the middle of the map with the camera d m off: so far that what is in view stays inside what is
// seen from the middle at the farthest zoom. So the closer, the further; and zooming out brings it back. (By the same measure whichever
// way it looks, so that turning never moves it.)
function roam(d) {
  const C = P.cam, p = C.pitch * D2R, t = Math.tan((C.fov * D2R) / 2), dip = Math.sin(p) - t * Math.cos(p), far = Math.max(0, farthest() - d)
  if (dip < 0.03) return 0 // (tilted so low that the horizon is in the picture)
  // (how far from the focus the picture's top corners meet level ground, for each metre the camera is off: on a 16:9 screen)
  const k = Math.sin(p) / dip, R = far * Math.hypot(k * (Math.cos(p) + t * Math.sin(p)) - Math.cos(p), k * t * (16 / 9))
  return world.map === 'falls' ? Math.min(R, FALLS_R * Math.max(0, 1 - d / farthest())) : R // (these are seen from so far off that the picture takes in more than there is of them)
}
const FALLS_R = 18
const SHORE = 2 // (m: how far from a cliff's edge, or its foot, the focus stays)
function keepIn(g) {
  // (where the land ends in a cliff, or stands between them, it stays on it, and goes along its edge)
  const inland = crags.map === world.map && (crags.spec.canyon || (crags.spec.edge && !crags.low)) ? crags.inland : null
  for (let i = 0; i < 4; i++) {
    const r = Math.hypot(g.x, g.z), R = roam(g.dist)
    if (r > R) { g.x *= R / r; g.z *= R / r }
    const d = inland ? inland(g.x, g.z) : SHORE
    if (d >= SHORE) break
    const e = 0.3, nx = inland(g.x + e, g.z) - inland(g.x - e, g.z), nz = inland(g.x, g.z + e) - inland(g.x, g.z - e), l = Math.hypot(nx, nz) || 1
    g.x += (nx / l) * (SHORE - d)
    g.z += (nz / l) * (SHORE - d)
  }
}
// what the camera rides over: the land, or on the Marsh the water standing over it
// (over the Exotic Beach's columns by how the headland lies, not by each step of them)
const groundY = (x, z) => (hasWater() ? Math.max(deepSea() ? planAt(x, z, world.map === 'ice' ? 3 : 0) : terrainHeight(x, z), marsh.level) : terrainHeight(x, z))
// how high the camera looks: at the ground, or in the middle of the Rocky Falls halfway down their fall. Off the middle of a rocky map it
// rides over its ledges and great rocks (ride.js)
const ride = { of: null, at: null, firm: null } // (firm: the same, over the rocks alone that hold the land up. The others are seen through where they stand before the middle: stones.js)
function offMiddle(x, z, over = world.map === 'falls' ? 8.5 : 3.5) {
  const t = Math.min(1, Math.max(0, (Math.hypot(x, z) - 0.5) / over))
  return t * t * (3 - 2 * t)
}
function rides() {
  if (ride.of !== crags.rocks) {
    const { spec, inland, cascade, low, rocks } = crags
    const land = (x, z) => {
      if (low) { const h = terrainHeight(x, z), y = h < -1.2 ? Math.max(h, cascade.level(x, z)) : h; return y < -spec.edge.vale - 3 ? undefined : y }
      return (spec.edge || spec.canyon) && inland(x, z) < 1 ? undefined : terrainHeight(x, z)
    }
    ride.of = rocks
    // (the Falls' ridges are narrow and stand sheer: the camera starts to rise well before one)
    const over = low ? { soft: 2.2 } : {}
    ride.at = rideOver({ land, rocks, ...over })
    ride.firm = rideOver({ land, rocks: rocks.filter((o) => o.solid), ...over, grow: low ? 1 : 0 })
  }
  return ride
}
// how much higher the camera must be at (x, z), up m over the focus, for the land between them not to hide what it looks at (m)
function overLand(x, z, up) {
  const c = G.cur, k = offMiddle(c.x, c.z, 2)
  if (!k) return 0
  const { firm } = rides()
  let most = 0
  for (const t of [0.5, 0.75, 1]) {
    const h = firm(c.x + (x - c.x) * t, c.z + (z - c.z) * t)
    if (h === h) most = Math.max(most, (h + 1.2 * t - G.y) / t - up)
  }
  return k * Math.min(most, 0.8 * c.dist)
}
function focusY(x, z) {
  const mid = world.map === 'falls' ? crags.spec.focus : groundY(x, z)
  if (!rocky() || crags.map !== world.map) return mid
  const k = offMiddle(x, z), y = k > 0 ? rides().at(x, z) : NaN
  return Number.isNaN(y) ? mid : mid + (y - mid) * k
}
// what stands under (x, z), or the deep water over that
const topY = (x, z) => (deepSea() ? Math.max(terrainHeight(x, z), marsh.level) : terrainHeight(x, z))
function placeGame(dt) {
  const k = dt < 0 ? 1 : 1 - Math.exp(-dt * 9)
  for (const key of ['x', 'z', 'yaw', 'pitch', 'dist']) G.cur[key] += (G.goal[key] - G.cur[key]) * k
  const c = G.cur
  G.y += (focusY(c.x, c.z) - G.y) * (dt < 0 ? 1 : 1 - Math.exp(-dt * 4)) // ride the ground softly
  const yaw = c.yaw * D2R, pitch = c.pitch * D2R
  const fh = Math.cos(pitch) * c.dist
  game.position.set(c.x - Math.sin(yaw) * fh, G.y + Math.sin(pitch) * c.dist, c.z + Math.cos(yaw) * fh)
  // keep clear of the land under the camera (a dune's crest can stand higher than the focus): lifted,
  // softly, to 1.2 m over it
  const clear = Math.max(0, (world.map === 'falls' ? terrainHeight : groundY)(game.position.x, game.position.z) + 1.2 - game.position.y, rocky() && crags.map === world.map ? overLand(game.position.x, game.position.z, game.position.y - G.y) : 0)
  G.lift += (clear - G.lift) * (dt < 0 ? 1 : 1 - Math.exp(-dt * 6))
  game.position.y += G.lift
  game.lookAt(c.x, G.y, c.z)
  if (game.fov !== P.cam.fov) { game.fov = P.cam.fov; game.updateProjectionMatrix() }
  if (world.map === 'falls' && crags.map === 'falls') lookAhead(dt)
}
const camera = () => (P.view.camera === 'game' ? game : low)
// The tilt is fixed and the focus keeps in (roam), so the map only needs to reach as far as the camera can
// ever see: the top corners of the screen from the middle at the farthest zoom, on a wide screen.
// seenRadius(d): how far from the focus the screen's top corners reach on flat ground with the camera
// d m away (Infinity if the view reaches the horizon)
function seenRadius(d, aspect = Math.max(game.aspect, 16 / 9)) {
  const C = P.cam, p = C.pitch * D2R, half = (C.fov * D2R) / 2
  const dep = p - half
  if (dep < 0.03) return Infinity
  const h = Math.sin(p) * d, slant = h / Math.sin(dep)
  const ahead = h / Math.tan(dep) - Math.cos(p) * d
  const side = slant * Math.tan(half) * aspect
  return Math.hypot(ahead, side)
}
// where the game camera's pixels land on the ground (flat, at the focus) at zoom d, turned through every
// direction (a 16:9 screen, 48 x 27 pixels, 24 turns): a flat list x, z, ... Each pixel counts the same, so
// a share of these is a share of what the player sees
function seenPoints(d) {
  const C = P.cam, p = C.pitch * D2R, t = Math.tan((C.fov * D2R) / 2), asp = 16 / 9
  const out = []
  for (let k = 0; k < 24; k++) {
    const yaw = (k / 24) * Math.PI * 2, sy = Math.sin(yaw), cy = Math.cos(yaw)
    for (let j = 0; j < 27; j++) for (let i = 0; i < 48; i++) {
      const u = ((i + 0.5) / 48 * 2 - 1) * t * asp, v = ((j + 0.5) / 27 * 2 - 1) * t
      // the ray in the camera's frame (looking down -z, tilted down by the pitch), then turned by the yaw
      const fy = v * Math.cos(p) - Math.sin(p), fz = -v * Math.sin(p) - Math.cos(p)
      if (fy >= -1e-3) continue
      const s = (Math.sin(p) * d) / -fy // down to the ground, the camera being sin(p) d over it
      const x = u * s, z = fz * s + Math.cos(p) * d // from the focus: the camera stands cos(p) d behind it
      out.push(x * cy - z * sy, x * sy + z * cy)
    }
  }
  return out
}
function mapRadius() {
  // + room for dips in the terrain (a 0.5 m dip carries a grazing ray ~3 m further) and the edge fade
  if (world.map === 'falls') return 32 // (past that there is none of its land)
  return Math.min(GROUND_R, (seenRadius(P.cam.maxDist) + 2) * 1.25)
}
const bounded = () => P.view.camera === 'game'
const MIDDLE = new THREE.Vector3() // (of the map)
const focusPoint = (v) => (P.view.camera === 'game' ? v.set(G.cur.x, G.y, G.cur.z) : v.copy(controls.target))
// What the lens is focused on, the dense grass stands round and the tools work at. On the other maps that is the ground in the middle, which is what the camera looks at. By the Rocky Falls it looks at
// a place halfway down their fall, where there is no ground: it stands before that, or far below. So there it goes by the land in the picture, the nearer part of it: rays are sent down
// through the lower half of the picture, and it is focused as far off as the nearest third of them come. grass: the middle of what is seen of that land (x, z), and how far that reaches ahead and to the sides (m). at: where the middle of the picture meets the level of that land; F: how far off it is sharp (m)
const seen = { at: new THREE.Vector3(), grass: new THREE.Vector4(0, 0, 8, 8), F: 0, y: 0, soft: 1, to: { F: 20, y: 0, soft: 1, grass: new THREE.Vector4(0, 0, 8, 8) }, was: '' }, _way = new THREE.Vector3(), _mid = new THREE.Vector3()
const bySight = () => world.map === 'falls' && P.view.camera === 'game'
const LOOKS = [-0.62, -0.4, -0.2, 0].flatMap((y) => [-0.5, -0.25, 0, 0.25, 0.5].map((x) => [x, y])), ALL = [-1, -0.7, -0.4, -0.1, 0.2, 0.5].flatMap((y) => [-1, -0.7, -0.35, 0, 0.35, 0.7, 1].map((x) => [x, y]))
// how far along a ray it first goes under the land (m; no further than most)
function toLand(from, way, most = 90) {
  // (and where it is water that lies there, down among the pools of the Rocky Falls, on that)
  const pools = world.map === 'falls' ? crags.cascade : null
  const over = (t) => { const x = from.x + way.x * t, z = from.z + way.z * t, h = terrainHeight(x, z); return from.y + way.y * t - (pools && h < -1.2 ? Math.max(h, pools.level(x, z)) : h) }
  let a = 0, b = 0
  for (let i = 0; i < 400 && b < most; i++) {
    const h = over(b)
    if (h <= 0) break
    a = b
    b += Math.max(0.1, 0.45 * h)
  }
  if (b >= most) return most
  for (let i = 0; i < 10; i++) { const t = (a + b) / 2; if (over(t) > 0) a = t; else b = t }
  return b
}
function lookAhead(dt) {
  const now = [G.cur.yaw, G.cur.dist, game.position.y, game.aspect].map((v) => v.toFixed(2)).join()
  if (now !== seen.was) {
    seen.was = now
    game.updateMatrixWorld()
    const from = game.position, look = ([x, y]) => { _way.set(x, y, 0.5).unproject(game).sub(from).normalize(); const t = toLand(from, _way); return [t, from.y + _way.y * t, from.x + _way.x * t, from.z + _way.z * t] }, all = LOOKS.map(look).sort((a, b) => a[0] - b[0]), [F, y] = all[Math.floor(all.length / 3)]
    seen.to.F = Math.min(F, 60)
    seen.to.y = y
    // (and what lies nearest of all, where that is far nearer than most, is blurred a little at most: the lens is stopped down for that)
    { const d = all[2][0], over = ((seen.to.F - d) / d - P.dof.band) * P.dof.aperture * (1 + (P.dof.wide - 1) * smooth(9, 16, seen.to.F)); seen.to.soft = over > 0.1 ? 0.1 / over : 1 }
    const top = y > U.uUnder.value // (up on the top, or down among the pools)
    game.getWorldDirection(_mid)
    const l = Math.hypot(_mid.x, _mid.z), fx = _mid.x / l, fz = _mid.z / l, on = ALL.map(look).filter(([t, h, x, z]) => t < 1.8 * F && h > U.uUnder.value === top && Math.hypot(x, z) < 24).map(([, , x, z]) => [x * fx + z * fz, x * fz - z * fx])
    if (on.length > 3) {
      const [a0, a1, b0, b1] = [0, 1].flatMap((i) => [Math.min(...on.map((p) => p[i])), Math.max(...on.map((p) => p[i]))]), a = (a0 + a1) / 2, b = (b0 + b1) / 2
      seen.to.grass.set(a * fx + b * fz, a * fz - b * fx, (b1 - b0) / 2 + 1, (a1 - a0) / 2 + 1)
    }
  }
  // (it goes over from the one to the other softly, as a lens is turned)
  const k = dt < 0 || !seen.F ? 1 : 1 - Math.exp(-dt * 5)
  seen.F = 1 / (1 / (seen.F || seen.to.F) + (1 / seen.to.F - 1 / (seen.F || seen.to.F)) * k)
  seen.y += (seen.to.y - seen.y) * k
  seen.soft += (seen.to.soft - seen.soft) * k
  seen.grass.lerp(seen.to.grass, k)
  game.getWorldDirection(_mid)
  seen.at.copy(game.position).addScaledVector(_mid, Math.max(0.6, game.position.y - seen.y) / Math.max(-_mid.y, 0.05))
}
const sharpPoint = (v) => (bySight() ? v.copy(seen.at) : focusPoint(v))
const sharpAt = (cam) => (bySight() ? seen.F : cam.position.distanceTo(focusPoint(_f)))

function resize() {
  const w = window.innerWidth, h = window.innerHeight
  const dpr = Math.min(window.devicePixelRatio || 1, 2) * P.view.renderScale
  renderer.setPixelRatio(dpr)
  renderer.setSize(w, h, false)
  canvas.style.width = w + 'px'
  canvas.style.height = h + 'px'
  const W = renderer.domElement.width, H = renderer.domElement.height
  sceneRT.setSize(W, H)
  waterRT.setSize(W, H)
  reflRT.setSize(Math.max(1, W >> 1), Math.max(1, H >> 1))
  halfRT.setSize(W >> 1, H >> 1)
  blurRT.setSize(W >> 1, H >> 1)
  bloomRT[0].setSize(Math.max(1, W >> 2), Math.max(1, H >> 2))
  bloomRT[1].setSize(Math.max(1, W >> 2), Math.max(1, H >> 2))
  bloomRT[2].setSize(Math.max(1, W >> 3), Math.max(1, H >> 3))
  bloomRT[3].setSize(Math.max(1, W >> 3), Math.max(1, H >> 3))
  for (const rt of airRT) rt.setSize(Math.max(1, W >> 2), Math.max(1, H >> 2))
  airBlurMat.uniforms.uTexel.value.set(1 / Math.max(1, W >> 2), 1 / Math.max(1, H >> 2))
  GRADEU.uAspect.value = W / H
  gatherMat.uniforms.uTexel.value.set(1 / (W >> 1), 1 / (H >> 1))
  for (const c of [low, game]) { c.aspect = w / h; c.updateProjectionMatrix() }
}
window.addEventListener('resize', () => { resize(); paceReset() })

// named poses for the reference-match tool and quick looks (low camera)
const VIEWS = {
  low: { pos: [0, 1.5, 9.5], target: [0, 0.15, 0], fov: 38 },
  ref1: { pos: [0.4, 1.15, 7.2], target: [0, 0.35, 0], fov: 42 }, // eye level, looking across
  ref2: { pos: [0, 0.75, 7.6], target: [0, 0.55, -2], fov: 45 }, // crouched, looking into the distance
  ref4: { pos: [-2.5, 7.5, 10.5], target: [0, 0, 0.5], fov: 40 }, // high three-quarter
}
function setView(name) {
  const v = typeof name === 'string' ? VIEWS[name] : name
  if (!v) return
  P.view.camera = 'low'
  controls.enabled = true
  low.position.set(...v.pos)
  controls.target.set(...v.target)
  low.fov = v.fov
  low.updateProjectionMatrix()
  controls.update()
}
// jump the game camera there (no easing), over the middle of the map unless o has x, z
function setGame(o = {}) {
  P.view.camera = 'game'
  controls.enabled = false
  Object.assign(G.goal, { x: 0, z: 0 }, o)
  clampGoal()
  Object.assign(G.cur, G.goal)
  G.y = focusY(G.cur.x, G.cur.z)
  placeGame(-1)
}

// ---- uniforms from params ------------------------------------------------------------------------
function syncUniforms() {
  const L = P.light, B = P.blades, W = P.wind, M = P.mow
  setSun(12) // (applyDay moves it to the hour)
  U.uLight.value.set(L.slopeK, L.cloudShadow, L.tipLift, L.rootDark)
  U.uLight2.value.set(L.gustLift, L.jitter, L.fog, L.fogStart + (world.map === 'falls' ? 12 : 0)) // (one looks at the falls from further off than at any other land)
  // the ground regrows on the field species' clock (each plant on its own species')
  const St = { height: 1, ...P.stubble, ...(like() === 'snow' ? P.snow.stubble : dusty() ? dustP().stubble : {}) }
  U.uMowP.value.set(M.height * St.height, regrowS(P, SP[P.species.field] ?? SP.fescue), M.lift, M.stripe)
  U.uStub.value.set(St.width, St.slant, St.uneven, St.sway)
  U.uStub2.value.set(St.foot, St.ground, St.splay, St.lay)
  U.uStub3.value.set(St.tuft, like() === 'snow' ? P.snow.floor : 0, quickS(P), 0)
  U.uSpK.value.set(SP[P.species.field] ?? SP.fescue, P.species.jitter, SOW_CUT, LUT_ROWS)
  const gs = P.grassShade, shades = shadesGrass()
  U.uCastK.value.set(gs.cast, shades ? 0 : gs.over, gs.blur, U.uCastK.value.w || 22 / CAST)
  U.uCastL.value = 1
  U.uGrassK.value.set(shades ? gs.amount : 0, gs.depth, shades ? gs.tufts : 0, 1.1)
  spTable.set(P)
  const wd = W.dirDeg * D2R
  U.uWindDir.value.set(Math.cos(wd), Math.sin(wd))
  U.uWind.value.set(W.strength, W.flutter, 0, 0)
  U.uBlade.value.set(B.height, B.width, B.fan, B.taper)
  U.uBlade2.value.set(B.bend, B.heightVar, B.yawJitter, B.facing)
  U.uCombAmt.value = B.comb
  U.uSheen.value.set(L.sheen, L.sheenView, 0, 0)
  U.uShade.value.set(L.deepBlade, L.deepSkew, L.nearShade, L.nearDist)
  U.uNearFade.value = P.lod.fade
  far.material.uniforms.uBladeK.value.set(P.lod.farWidth, P.lod.farHeight)
  fields.paintMean(P, U.uPaintMean.value)
  hexVec(P.bg, U.uBg.value)
  U.uPushK.value.set(P.push.strength, P.push.variety, like() === 'snow' ? P.snow.hold : dusty() ? dustP().hold : 0, 0)
  // past a full blanket (deep) the snow lies deeper, fewer tufts stand through and those stand
  // lower in it. The tufts' share of the field is a threshold on the noise that places them (mean 0.5,
  // spread ~0.13). Under cloud the shadows on it fade with the light.
  const x = snow.wx
  // each weather reads apart by how deep the drifts lie and how much straw stands through them. With
  // P.snow.depth 0.6 (steady snowfall's drifts): 49 cm clear, 55 flurries, 60 snowfall, 70 blizzard;
  // the tufts standing through thin out (tk: × P.snow.tufts, 1.6 clear .. 1.1 flurries .. 0.7
  // snowfall .. none in a blizzard) and are sunk deeper (tufts' share of the drifts' depth, ts)
  const cv = snow.cover, tk = Math.min(2.2, Math.max(0, 2.9 - 2.2 * cv)), ts = 0.25 + 0.3 * Math.min(1, Math.max(0, (cv - 0.58) / 0.77))
  U.uSnowK.value.set(P.snow.depth * (0.55 + 0.45 * cv), 0.5 + (0.5 - P.snow.tufts * tk) * 0.36, P.snow.relief, P.snow.shade * (0.3 + 0.7 * x.sun))
  U.uSnowC.value.set(P.snow.refill, ROW.snow, snow.clock, 0)
  U.uSnowW.value.set(x.sun, ts, Math.min(1, Math.max(0, (snow.cover - 0.58) / 0.77)), 0)
  // the Dunes' sand (or the Volcano's ash): where grass stands (how high a tussock must stand in the cover's bake to show, from
  // P.sand.grass), how deep a tuft stands in the sand, and the weather's light: dust dims and
  // flattens it, the ripples soften, and the shadows on it fade with the sun
  const d = sand.wx, D = dustP()
  U.uSand.value.set(dusty() ? 1 : 0, D.ripples * (1 - 0.5 * d.haze), D.groove, d.drift * (1 - dampNow()))
  // the tufts stand deeper in the sand as the wind heaps it over them (bury: breezy 0.5 is the 22 cm
  // they're drawn at; calm lets 7 cm show more, a sandstorm buries them to 37 cm)
  // (on the Exotic Beach's stone they stand on it)
  U.uSandK.value.set(0.85 - 0.6 * D.grass, deepSea() ? 0 : 0.22 + 0.3 * (d.bury - 0.5), D.slope * (world.map === 'beach' ? 0.35 + 0.65 * d.sun : 1), D.shade * (0.3 + 0.7 * d.sun)) // (under cloud the Beach's low swells hardly show)
  U.uSandW.value.set(d.sun, D.base - 0.06 * (1 - d.sun), sand.stream, 0)
  snowUniforms()
  fields.setDynRes(Number(P.view.shadowRes) || 1024)
  U.uRayP.value.set(P.rays.air, P.rays.ground, P.rays.height, P.rays.streaks)
  const Fl = P.flowers
  flowers.material.uniforms.uFlower.value.set(Fl.share * (world.map === 'scree' ? 0.4 : 1), Fl.size, Fl.height, Fl.patchy)
  flowers.visible = Fl.share > 0 && like() === 'meadow' // wildflowers are the summer Meadow's
  hexVec(P.rays.color, U.uRayCol.value)
  compMat.uniforms.uOn.value = P.dof.on ? 1 : 0
  compMat.uniforms.uDebug.value = P.dof.debug ? 1 : 0
  const Gr = P.grade
  brightMat.uniforms.uBloomK.value.set(Gr.threshold, 0.12, 0, 0)
  GRADEU.uGrade.value.set(Gr.bloom, Gr.corners, Gr.grain, Gr.saturation)
  hexVec(Gr.glow, GRADEU.uBloomTint.value)
  hexVec(Gr.cornerTint, GRADEU.uVigTint.value)
  // (the Dunes' air and film finish: applyDay turns them on there)
  GRADEU.uFilm.value.set(0, P.film.contrast, P.film.shoulder, 0)
  GRADEU.uFilm2.value.set(0, 0, 0)
  AIRU.uAir.value.set(0, P.air.height, P.air.toward, 1)
  fireflies.mesh.visible = false
  clampGoal()
  applyDay()
  lightBase.bg.copy(U.uBg.value)
  lightBase.tip = U.uLight.value.z
  lightBase.root = U.uLight.value.w
}
const gorgeAir = { haze: 0, blue: new THREE.Vector3(0.36, 0.52, 0.72) }
// the sun and the moon at `hour`, and the light of the one that lights the land (low: the winter sun's)
function setSun(hour, low = 1) {
  skyAt(P, hour, sky, low, world.map === 'exotic' ? P.exotic.sunAz : world.map === 'ice' ? P.ice.sunAz : CRAGS[world.map]?.sunAz ?? P.light.sunAz, CRAGS[world.map]?.sunWay)
  U.uSunDir.value.copy(sky.light)
  U.uKey.value.set(sky.k, sky.lvl + (world.map === 'falls' ? 0.3 * smooth(0.5, 0.1, sky.lvl) : 0), 0, 0) // (the turf of the Rocky Falls stands up on its rocks, free in a low sun)
  SKYU.uSkySun.value.copy(sky.sun)
  uNight.value = sky.night
}
// The sky's colours at `hour` and how clear the weather leaves it (0 overcast .. 1), once applyDay has the rest
function setSky(hour, clear, rayCol, midday = P) {
  const s = skyKeyAt(hour), K = P.sky
  hexVec(s.zen, SKYU.uSkyZen.value).lerp(U.uBg.value, 0.85 * (1 - clear))
  hexVec(s.hor, SKYU.uSkyHor.value).lerp(U.uBg.value, 0.85 * (1 - clear))
  hexVec(s.glow, SKYU.uSkyGlow.value)
  hexVec(s.anti, SKYU.uSkyAnti.value)
  SKYU.uSkyK.value.set(s.glowK * K.glow * clear, s.antiK * K.glow * clear, K.wisps * smooth(0.3, 0.9, clear), s.stars * clear)
  // the light's colour: the hour's, warm to white; the moon's a pale blue-white
  const c = sky.night ? _bg.set(0.8, 0.88, 0.97) : hexVec(rayCol, _bg).lerp(_white, 0.1 + 0.25 * smooth(8, 30, sky.sunEl))
  SKYU.uSkyC.value.set(c.x, c.y, c.z, clear)
  // and what it sheds on the land, beside midday's (a clear sky and full sun): under cloud the sun's goes and
  // the sky is the cloud's own grey; a low sun's is thinner, so the sky's colours tell more
  const L = U.uSkyL.value, R = U.uSkyR.value, rgb = (v) => [v.x, v.y, v.z]
  _bounce.copy(U.uBg.value).multiplyScalar(0.5)
  const midCol = midday.rayCol ?? P.rays.color, midKey = [midCol, midday.bg, P.light.sunAz, P.light.sunEl].join(' ')
  if (noon.key !== midKey) {
    noon.key = midKey
    const m = skyKeyAt(12), t = (h) => rgb(hexVec(h, _tmp))
    skyAt(P, 12, noon.sky)
    skyLight({ zen: t(m.zen), hor: t(m.hor), glow: t(m.glow), anti: t(m.anti), glowK: m.glowK, antiK: m.antiK }, noon.sky.sun, hexVec(midday.bg, _tmp).multiplyScalar(0.5), noon.L)
    noon.sun.copy(hexVec(midCol, _tmp).lerp(_white, 0.35)).multiplyScalar(SUN_SHARE)
  }
  R[0].copy(noon.L[0]).add(noon.sun)
  R[1].copy(noon.L[2])
  skyLight({ zen: rgb(SKYU.uSkyZen.value), hor: rgb(SKYU.uSkyHor.value), glow: rgb(SKYU.uSkyGlow.value), anti: rgb(SKYU.uSkyAnti.value), glowK: SKYU.uSkyK.value.x, antiK: SKYU.uSkyK.value.y }, sky.sun, _bounce, L)
  const sunK = SUN_SHARE * sky.k * clear * (sky.night ? 0.12 : 0.45 + 0.55 * smooth(4, 30, sky.sunEl))
  // (less of it on the Dunes: the sunlit sand all round fills their shade with its own warm light)
  U.uSkyS.value.set(c.x * sunK, c.y * sunK, c.z * sunK, K.light * (dusty() ? 0.4 : 1))
  U.uKey.value.z = 0.6 + 1.2 * smooth(30, 8, sky.sunEl) * smooth(-14, -4, sky.sunEl)
  lightBase.haze = K.haze * s.glowK * clear * smooth(35, 12, sky.sunEl)
  lightBase.belt = K.haze * s.antiK * clear
  lightBase.back = K.back * clear * sky.k * (sky.night ? 0.4 : 1) * smooth(32, 8, sky.night ? sky.moonEl : sky.sunEl)
}
// What the view's direction changes, each frame: looking toward a low sun the haze is warm with its glow,
// away from it dusky (one colour for the view, which turns as it does); and the grass between the eye
// and a low sun is lit from behind, its tips glowing with the light through them over deeper roots
function viewLight(cam) {
  const e = cam.matrixWorld.elements, l = Math.hypot(e[8], e[10]) || 1, fx = -e[8] / l, fz = -e[10] / l
  const facing = (v) => { const h = Math.hypot(v.x, v.z); return h > 1e-4 ? (fx * v.x + fz * v.z) / h : 0 }
  const a = facing(sky.sun), B = lightBase
  const bg = U.uBg.value.copy(B.bg)
  bg.lerp(SKYU.uSkyGlow.value, 0.4 * Math.min(1, B.haze) * smooth(-0.2, 1, a))
  bg.lerp(SKYU.uSkyAnti.value, 0.3 * Math.min(1, B.belt) * smooth(0.2, 1, -a))
  const back = B.back * smooth(0, 0.9, facing(U.uSunDir.value))
  U.uLight.value.z = B.tip + 0.1 * back
  U.uLight.value.w = B.root + 0.1 * back
  // the haze is what lies past the land's end too
  renderer.setClearColor(_clear.setRGB(bg.x, bg.y, bg.z), 1)
  // the dome only where the top of the view looks over the horizon
  dome.visible = Math.asin(Math.min(1, Math.max(-1, e[9]))) * R2D - cam.fov / 2 < 1
}
// the sun's light beside the sky's at midday
const SUN_SHARE = 1.5
const _bounce = new THREE.Vector3(), _tmp = new THREE.Vector3()
const noon = { key: '', sky: { sun: new THREE.Vector3(), moon: new THREE.Vector3(), light: new THREE.Vector3() }, sun: new THREE.Vector3(), L: Array.from({ length: 4 }, () => new THREE.Vector3()) }
const _white = new THREE.Vector3(1, 1, 1), _clear = new THREE.Color(), R2D = 180 / Math.PI
// Time of day on top of the tuned values: the blended colour key, the sun (or moon), how much the
// light shapes the tone, and the godray haze. At midday it changes nothing.
function applyDay() {
  U.uRain.value.set(0, 0, 0, 0) // (where it rains it is set below)
  // the Snowfield and the Dunes bring in their own keys (with the time of day off, at noon's)
  const desert = like() === 'desert', hot = world.map === 'volcano', exo = world.map === 'exotic', salt = world.map === 'pink', coast = world.map === 'beach', deep = deepSea(), dry = dusty(), wet = rainy(), craggy = rocky()
  const w = dry || wet ? 1 : snow.w, straw = dry || wet ? 1 : smooth(0.05, 0.6, snow.s)
  const shower = like() === 'meadow' && !fair() ? meadow.wx : null
  if (!P.tod.on && w <= 0 && straw <= 0 && !shower && !craggy) {
    if (snow.applied.w > 0 || snow.applied.s > 0 || day.rained) { lut.set(P.palette, null, P.steps); hud.swatches() } // back on the meadow, or its rain over
    day.rained = false
    snow.applied.w = w
    snow.applied.s = straw
    setSky(12, 1, P.rays.color)
    return
  }
  const hour = P.tod.on ? P.tod.hour : 12
  const stream = like() === 'stream'
  const keys = desert ? DESERT : hot ? VOLCANO : exo ? EXOTIC : salt ? PINK : coast ? COAST : deep ? (world.map === 'ice' ? ICE : BASALT) : stream ? STREAM : wet ? MARSH : WINTER
  const k = keyAt(P, hour, w, straw, keys, desert ? 'dunes' : hot ? 'volcano' : exo ? 'exotic dunes' : salt ? 'exotic stream' : coast ? 'beach' : deep ? (world.map === 'ice' ? 'exotic ice' : 'exotic beach') : stream ? 'stream' : wet ? 'marsh' : 'snow')
  // the water's ramp: the map's own cover on the Marsh and the Stream; the Marsh's at this hour for the
  // Dunes' puddles, and the summer meadow's green for the grass by them
  const wk = desert && world.oasis ? keyAt(P, hour, 1, 1, MARSH, 'marsh') : null
  // the Meadow's rain: the light on the drops, and the mist far off, are the Marsh's at this hour
  const rk = shower ? keyAt(P, hour, 1, 1, MARSH, 'marsh') : null
  if (world.map === 'mesa') redSand(P, k, hour)
  if (world.map === 'scree') k.palette = turn(k.palette, THIN_TURF)
  if (shower) k.palette = overcast(k.palette, 1 - shower.sun)
  day.rained = !!shower
  if (coast) {
    // (its palms' green, deeper and cooler than the grass; its boulders' ramp; and under cloud all that is green is duller)
    if (sand.wx.sun < 1) {
      k.palette = overcast(k.palette, 0.85 * (1 - sand.wx.sun))
      k.cover = overcast(k.cover, 0.6 * (1 - sand.wx.sun))
    }
    k.rose = turn(k.palette, PALM_GREEN)
    k.hot = wornStone(k.cover)
  }
  if (world.map === 'ice') k.palette = frosted(k.palette)
  // (and so is all of the Exotic Beach's)
  if (deep && sand.wx.sun < 1) for (const [row, by] of [['palette', 0.85], ['cover', 0.6], ['water', 0.8], ['rose', 0.85], ['hot', 0.6]]) if (k[row]) k[row] = overcast(k[row], by * (1 - sand.wx.sun))
  // (and the rows of its own: its grass's, its rocks')
  const own = salt ? { glasswort: k.tuft, samphire: k.red } : coast ? { stormgrass: turn(k.palette, MARRAM) } : exo ? { opalgrass: k.tuft, opal: turn(k.violet, [6, 1.1, 0.92]) } : craggy ? cragRamps(P, world.map, hour, clearNow(), k.palette) : k.tuft ? { ashgrass: k.tuft, ashPlume: turn(k.tuft, [-14, 0.8, 1.06]) } : {}
  if (STREWN[world.map]) Object.assign(own, rockRamps(P, world.map, hour, k, clearNow()))
  lut.set(k.palette, rk ? dropLight(rk.cover) : k.cover, P.steps, wk ? wk.cover : wet ? k.cover : k.water ?? k.rock, wk ? lush(keyAt(P, hour, 0, 0, MARSH, 'marsh').palette, k.palette) : k.rose ?? k.cyan, desert || coast ? DUNE_STRAW : null, hot ? MAGMA : k.hot ?? k.violet ?? k.cover, own)
  setSun(hour, dry || wet ? 1 : 1 + (P.snow.sunLow - 1) * snow.w)
  U.uLight.value.x *= k.shade
  U.uLight.value.y *= k.shade
  U.uGrassK.value.x *= Math.min(1, k.shade) * sky.k
  U.uCastK.value.x *= sky.k
  U.uCastK.value.y *= sky.k * (dry ? sand.wx.sun : 1) * (coast ? 0.55 : 1) // (the Beach's grass stands close, and some of it under a palm besides: against a low sun it came out near black)
  if (snow.w > 0) { U.uCastK.value.x *= snow.wx.sun; U.uCastK.value.y *= snow.wx.sun }
  // (with only the sky's light, a soft shade right under them, so they still stand on the ground. The light passes from
  // the sun to the moon while there is no reach at all, so nothing is seen to turn)
  U.uCastL.value = smooth(0, 0.3, sky.k)
  U.uCastK.value.x = Math.max(U.uCastK.value.x, 0.55 * P.grassShade.cast * (1 - smooth(0, 0.5, sky.k)))
  U.uCastK.value.z *= 1 + 1.5 * (1 - U.uCastL.value)
  U.uSheen.value.x *= k.shade * sky.k
  hexVec(k.bg, U.uBg.value)
  U.uRayP.value.x *= k.rays * sky.k
  U.uRayP.value.y *= k.rays * sky.k
  // the haze fades out by a height; with the sun low that height lies far along the beam, so cap the
  // beam at its tuned (midday) length instead of letting it stretch across the field
  U.uRayP.value.z *= Math.min(1, U.uSunDir.value.y / Math.sin(P.light.sunEl * D2R))
  hexVec(k.rayCol, U.uRayCol.value)
  if (dry) {
    // the Dunes' weather, and the Volcano's: dust (or smoke) flattens the light and fades its shadows, fills the distance
    // with its own colour (the hour's dust: ochre by day, rose at sunset, dusky blue at night), and the wind
    // drives everything
    const x = sand.wx
    U.uLight.value.x *= 0.35 + 0.65 * x.sun
    U.uLight.value.y *= 0.2 + 0.8 * x.sun
    U.uSheen.value.x *= x.sun
    U.uLight2.value.z *= 1 + 4 * x.haze
    U.uLight2.value.w *= 1 - 0.6 * x.haze
    U.uBg.value.lerp(hexVec(k.dust, _bg), Math.min(1, 0.35 * (1 - x.sun) + 0.55 * x.haze))
    // (rain greys the distance instead, toward the hour's rain mist)
    if (x.rain > 0.001) U.uBg.value.lerp(hexVec(keyAt(P, hour, 1, 1, MARSH, 'marsh').mist, _bg), 0.45 * Math.min(1, x.rain / 0.6))
    U.uWind.value.x *= x.wind
    dunesFinish(k)
    if (hot) lavaLight()
    if (exo) mineralLight(k)
    if (salt) saltLight(k)
    if (coast) seaLight(k)
    if (deep) deepLight(k)
    else U.uGlow.value.w = 0
    // rain on the dunes: the grass wet and deeper in colour, drops ringing the puddles, veils far off
    U.uRain.value.set(0.6 * x.rain * P.marsh.wet, 0, x.rain, 0)
    if (wk) {
      // the puddles: the Marsh's water at this hour, in the Dunes' weather. The wind ruffles it, dust
      // dulls it (as rain cloud greys the Marsh's), a storm's sand dimples it, rain rings it
      const M = P.marsh
      hexVec(wk.bed, U.uBed.value)
      hexVec(wk.sky, WATERU.uSky.value).lerp(U.uBg.value, Math.min(1, 1.2 * (1 - x.sun) + 0.6 * x.haze))
      WATERU.uWater.value.set(M.absorb * 3.5, M.ripples, M.near, M.far) // (shallower than the Marsh's pools, and as blue)
      WATERU.uWater2.value.set(x.wind, 0, Math.min(1, (1 - x.sun) * 0.8 + 0.4 * x.haze), x.sun)
      WATERU.uDrops.value.set(M.rings, M.veils, 0, 0.6 * smooth(0.5, 1, x.grains)) // (in a light wind it was a stray bright dot)
    }
  } else if (wet) {
    // the Marsh's weather: under rain cloud the light flattens and its shadows and godrays fade, rain fills
    // the distance with the hour's mist, and the wind roughens the water; the water itself takes the hour's
    // silt, sky and ramp (its row of the LUT) and greys toward steel as the sun goes
    const x = marsh.wx, M = P.marsh
    // (the air in the Rocky Falls' gorge: the sky's, dim in the shade, and pale where the light has the spray)
    if (world.map === 'falls') { hexVec(k.sky, U.uDeepA.value).lerp(U.uBg.value, 0.3).multiplyScalar(0.62); hexVec(k.mist, U.uDeepB.value).lerp(U.uBg.value, 0.3) }
    U.uGrassK.value.x *= x.sun
    U.uCastK.value.x *= x.sun
    U.uLight.value.x *= 0.35 + 0.65 * x.sun
    U.uLight.value.y *= 0.2 + 0.8 * x.sun
    U.uSheen.value.x *= x.sun
    U.uRayP.value.x *= x.rays
    U.uRayP.value.y *= x.rays
    U.uLight2.value.z *= 1 + 3 * x.haze
    U.uLight2.value.w *= 1 - 0.55 * x.haze
    U.uBg.value.lerp(hexVec(k.mist, _bg), Math.min(1, 0.3 * (1 - x.sun) + 0.5 * x.haze))
    // (the Rocky Falls: the air between them is blue by day, and the ring of falls behind the lake stands back in it. And no beams: they are made to fall on a meadow, and here came down over the gorge, on dark water)
    if (world.map === 'falls') { gorgeAir.haze = x.haze; U.uRayP.value.x = U.uRayP.value.y = 0; U.uLight2.value.z = 0.045 + 0.02 * x.haze; U.uBg.value.lerp(gorgeAir.blue, 0.75 * smooth(0.2, 0.55, U.uSunDir.value.y) * U.uKey.value.x * x.sun) }
    U.uWind.value.x *= x.wind
    hexVec(k.bed, U.uBed.value)
    hexVec(k.sky, WATERU.uSky.value).lerp(U.uBg.value, Math.min(1, 1.2 * (1 - x.sun)))
    WATERU.uWater.value.set(M.absorb, M.ripples, M.near, M.far)
    WATERU.uWater2.value.set(x.wind, 0, 1 - x.sun, x.sun)
    U.uRain.value.set(x.wet * M.wet, 0, x.rain, x.mist)
    WATERU.uDrops.value.set(M.rings, M.veils, M.mist, 0)
    hexVec(k.bed, U.uBed.value) // (again: the Dunes' branch is not taken here)
  } else if (snow.w > 0) {
    // the weather: under cloud the light flattens and its shadows and godrays fade; snowfall whitens the
    // distance toward the snow's own light, and a blizzard's wind drives everything
    const x = snow.wx
    U.uLight.value.x *= 0.35 + 0.65 * x.sun
    U.uLight.value.y *= 0.2 + 0.8 * x.sun
    U.uSheen.value.x *= x.sun
    U.uRayP.value.x *= x.rays
    U.uRayP.value.y *= x.rays
    U.uLight2.value.z *= 1 + 2.5 * x.haze
    U.uLight2.value.w *= 1 - 0.5 * x.haze
    // toward the snow's mid lavender-grey, so the white flakes still read against it
    U.uBg.value.lerp(hexVec(k.cover[3], _bg), Math.min(1, 0.4 * (1 - x.sun) + 0.3 * x.haze))
    U.uWind.value.x *= x.wind
    // (the air over the Rocky Snow's valley: blue in the shade, and as light as its snow where the light has it)
    hexVec(k.cover[2], U.uDeepA.value).lerp(U.uBg.value, 0.45)
    hexVec(k.cover[6], U.uDeepB.value).lerp(U.uBg.value, 0.25)
    // its crystals glint, as the Dunes' sand does
    U.uSparkle.value.set(P.snow.sparkle * snowSparkle(hour) * (0.25 + 0.75 * x.sun) * sky.k * 3, 0.5) // (more and stronger than the sand's: it is nearly white already)
    hexVec(k.rayCol, U.uSparkCol.value).lerp(_white, 0.5)
  }
  if (shower) {
    // rain on the Meadow: as on the Marsh, under cloud the light flattens and its shadows and godrays fade (further
    // here: the open field is all light and shade, and a downpour leaves only a trace of it), and rain fills the
    // distance with the hour's mist
    const x = shower
    U.uGrassK.value.x *= x.sun
    U.uCastK.value.x *= x.sun
    U.uLight.value.x *= 0.35 + 0.65 * x.sun
    U.uLight.value.y *= Math.pow(x.sun, 1.4)
    U.uSheen.value.x *= x.sun
    U.uRayP.value.x *= x.rays
    U.uRayP.value.y *= x.rays
    U.uLight2.value.z *= 1 + 3 * x.haze
    U.uLight2.value.w *= 1 - 0.55 * x.haze
    U.uBg.value.lerp(hexVec(rk.mist, _bg), Math.min(1, 0.3 * (1 - x.sun) + 0.5 * x.haze))
    U.uWind.value.x *= x.wind
    hexVec(rk.bed, U.uBed.value) // (how bright the hour is, for the splashes' drops)
    U.uRain.value.set(x.wet * P.marsh.wet, 0, x.rain, 0)
    WATERU.uDrops.value.set(0, P.marsh.veils, 0, 0)
  }
  if (like() === 'meadow') {
    // (they sit the rain out, and come up again as the grass dries)
    night.out = P.tod.on ? P.fireflies * firefliesAt(hour) * (1 - smooth(0.02, 0.3, meadow.wx.rain)) * (1 - 0.75 * smooth(0.1, 0.5, meadow.wx.wet)) : 0
  }
  const wx = dry ? sand.wx : wet ? marsh.wx : shower
  setSky(hour, wx ? Math.max(0, Math.min(1, wx.sun - 0.5 * wx.haze)) : 1 - snow.w * (1 - snow.wx.sun), k.rayCol,
    keyAt(P, 12, w, straw, keys, ''))
  day.applied = P.tod.hour
  day.name = k.name
  snow.applied.w = w
  snow.applied.s = straw
  hud.swatches()
}
const PALM_GREEN = [9, 0.82, 0.93]
const THIN_TURF = [-10, 0.76, 0.91] // the Rocky Highland's grass: thin and dry, more straw than green
const MARRAM = [-4, 0.62, 0.96] // the Beach's grass: greyer and a little yellower than the field's, as leaves bleached by the salt and the sun are
const DUNE_STRAW = [-8, 0.55, 1.05] // its grass's seed heads: pale straw (turned as far as the Meadow's they would be pink)
// how strongly the magma lights what is round it: more in the dark, when nothing else does, and as the eye opens to it
function lavaLight() {
  const V = P.volcano, dark = 1 - sky.k * (sky.night ? 0.25 : 1) * (0.4 + 0.6 * sand.wx.sun), g = V.glow * (1 + 0.25 * sand.wx.heat)
  U.uMagK.value.set(g * (0.26 + 0.52 * dark), g * (0.07 + 0.15 * dark), V.bloom, dark)
  brightMat.uniforms.uBloomK.value.w = V.bloom * (0.5 + 0.35 * dark)
  // on the grass, by the fireflies' way in (flyLight): how far it lifts the tone, and what it turns the hour's colours by
  U.uFlyK.value.set(g * (0.1 + 0.3 * dark), 1.2 + 1.5 * dark, 0.86 + 0.1 * dark, 0.62 - 0.12 * dark)
}
// The Exotic Dunes' mineral at this hour, in this weather (MINERAL in shaders.js)
function mineralLight(k) {
  const E = P.exotic, x = sand.wx
  const dark = smooth(1.5, -10, sky.sunEl), g = E.glow * dark // (it comes on through the dusk, as the eye would find it)
  U.uMinK.value.set(E.spread + 0.22 * (x.bury - 0.5), E.slide, E.deep * x.sun ** 1.8, 0.55 * g)
  brightMat.uniforms.uBloomK.value.w = 0.6 + 0.45 * dark
  // how strongly the lines the wind has drawn in the sand show
  U.uSandW.value.w = 0.13 - 0.08 * smooth(5, -4, sky.sunEl)
  // its colour slides from the sun's light over to the moon's through the whole of the dusk, by way of the sky's overhead: at that
  // the one gives way to the other (skyAt)
  U.uMinL.value.set(0, 1, 0).lerp(sky.light, smooth(-2.5, sky.night ? -12 : 4.5, sky.sunEl)).normalize()
  // on the grass, as the magma's (flyLight)
  U.uFlyK.value.set(0.3 * g, 0.98, 0.94, 1.32)
  // its haze: both its colours in the hour's light, and a little of its own after dark
  hexVec(k.violet[6], AIRU.uMistA.value).lerp(U.uBg.value, 0.1)
  hexVec(k.cyan[6], AIRU.uMistB.value).lerp(AIRU.uMistA.value, 0.45)
  AIRU.uMistA.value.x += 0.07 * g; AIRU.uMistA.value.y += 0.04 * g; AIRU.uMistA.value.z += 0.16 * g
  AIRU.uMistB.value.x += 0.03 * g; AIRU.uMistB.value.y += 0.1 * g; AIRU.uMistB.value.z += 0.17 * g
  U.uSpark.value.set(E.sparkle * k.film.sparkle * x.glint * (0.3 + 0.7 * x.sun) * sky.k, 0.35, 22)
}
// The Exotic Stream's salt at this hour, in this weather, and its water (COVER 6 of groundFrag; waterFrag)
function saltLight(k) {
  const E = P.pink, x = sand.wx, M = P.marsh, dark = smooth(1.5, -10, sky.sunEl), g = E.glow * dark
  U.uMinK.value.set(E.deep, E.stir, E.crust, 0.42 * g)
  brightMat.uniforms.uBloomK.value.w = 0.5 * dark
  U.uSandW.value.w = 0
  U.uMinL.value.set(0, 1, 0)
  U.uFlyK.value.set(0.12 * g, 1.3, 0.9, 1.1) // (what it sheds on the grass: flyLight)
  hexVec(k.rose[6], AIRU.uMistA.value).lerp(U.uBg.value, 0.15)
  hexVec(k.rose[7], AIRU.uMistB.value).lerp(U.uBg.value, 0.3)
  AIRU.uMistA.value.x += 0.08 * g; AIRU.uMistA.value.z += 0.05 * g
  U.uSpark.value.set(0, 0.35, 22) // (salt: nothing in it flashes)
  hexVec(k.bed, U.uBed.value)
  hexVec(k.sky, WATERU.uSky.value).lerp(U.uBg.value, Math.min(1, 1.2 * (1 - x.sun) + 0.6 * x.haze))
  WATERU.uWater.value.set(E.absorb, M.ripples, M.near, M.far)
  WATERU.uWater2.value.set(x.wind, 0, Math.min(1, (1 - x.sun) * 0.5), x.sun)
  WATERU.uDrops.value.set(0, 0, 0, 0)
}
// The Beach's sea at this hour, in this weather (seaFrag in shaders.js)
function seaLight(k) {
  const x = sand.wx, M = P.marsh
  U.uSandW.value.w = 0
  hexVec(k.bed, U.uBed.value)
  hexVec(k.sky, WATERU.uSky.value).lerp(U.uBg.value, Math.min(1, 1.1 * (1 - x.sun) + 0.5 * x.haze))
  // (with the sun low, the sand under the shallows and the sky they mirror are one orange, and only the foam told the sea from the
  // sand: it shows more of its own green then, and mirrors less)
  const low = smooth(30, 10, sky.sunEl) * smooth(-14, -4, sky.sunEl), mirror = 1 - 0.45 * low
  WATERU.uWater.value.set(P.beach.absorb * (1 + 0.9 * low), M.ripples, M.near * mirror, M.far * mirror)
  WATERU.uWater2.value.set(x.wind, 0, Math.min(1, (1 - x.sun) * 0.9), x.sun)
  WATERU.uDrops.value.set(M.rings, M.veils, 0, 0)
}
// The Exotic Beach's at this hour, in this weather (deepFrag and stoneFrag in shaders.js)
function deepLight(k) {
  const x = sand.wx, M = P.marsh, D = dustP()
  U.uSandW.value.w = 0
  hexVec(k.bed, U.uBed.value)
  hexVec(k.sky, WATERU.uSky.value).lerp(U.uBg.value, Math.min(1, 1.1 * (1 - x.sun) + 0.5 * x.haze))
  const low = smooth(30, 10, sky.sunEl) * smooth(-14, -4, sky.sunEl), mirror = 1 - (world.map === 'ice' ? 0.6 : 0.3) * low // (as the Beach's: with the sun low it keeps more of its own colour)
  WATERU.uWater.value.set(0, M.ripples, M.near * mirror, M.far * mirror)
  WATERU.uWater2.value.set(x.wind, 0, Math.min(1, (1 - x.sun) * 0.9), x.sun)
  WATERU.uDrops.value.set(M.rings, M.veils, 0, 0)
  U.uSkyUp.value.copy(WATERU.uSky.value) // (as the sea mirrors it, so does wet stone)
  U.uDeep.value.set(D.absorb, 1, D.shafts, world.map === 'ice' ? 0.8 : 0) // (round the ice the milk looked like a light under it)
  if (world.map === 'ice') SKYU.uSkyK.value.x *= 0.4 // (a low sun's orange in the turquoise came out brown)
  // (it comes on through the dusk, as the eye would find it)
  U.uGlow.value.set(0.04, 0.44, 0.42, D.glow * smooth(1.5, -10, sky.sunEl))
}
// The Dunes' hour, or the Volcano's (k: keyAt), in the air and in the finish. The haze glows with the light (the sun's or the moon's,
// uRayCol), less of it direct under dust or cloud, and none before the sun is up: then it is the sky's, even all round
function dunesFinish(k) {
  const F = k.film, x = sand.wx, Gr = P.grade, A = P.air, Fi = P.film
  U.uLight2.value.z *= F.fog
  U.uLight2.value.w /= Math.sqrt(F.fog)
  AIRU.uAir.value.set(A.haze * F.haze * (1 + x.haze), A.height, A.toward, Math.min(1, k.shade * 1.15) * (0.25 + 0.75 * x.sun) * sky.k)
  brightMat.uniforms.uBloomK.value.z = GRADEU.uFilm2.value.z = AIRU.uAir.value.x > 0 ? 1 : 0
  U.uSparkle.value.set(F.sparkle * x.sun * sky.k, 0.22)
  hexVec(k.rayCol, U.uSparkCol.value).lerp(_white, 0.5)
  if (!Fi.on) return
  // the glow's colour, strength and onset, the corners' tint, the colour's strength
  GRADEU.uGrade.value.set(Gr.bloom * F.bloom, Gr.corners, Gr.grain, Gr.saturation * F.sat)
  brightMat.uniforms.uBloomK.value.x = Gr.threshold * F.thresh
  hexVec(F.glow, GRADEU.uBloomTint.value)
  hexVec(F.corner, GRADEU.uVigTint.value)
  GRADEU.uFilm.value.set(1, Fi.contrast, Fi.shoulder, Fi.drift * F.drift)
  GRADEU.uFilm2.value.x = Fi.split * F.split
  GRADEU.uFilm2.value.y = Fi.leak * F.leak * sky.k
  hexVec(F.lift, GRADEU.uLift.value)
  hexVec(F.gain, GRADEU.uGain.value)
}
// the sand's tiles of detail (grain.js), drawn when the Dunes are first opened
// (and on the Beach the foam's)
function sandTiles() {
  if (world.map === 'beach' || deepSea()) WATERU.uLace.value ??= createLace()
  if (world.map === 'ice') groundMats.ice.uniforms.uIceN.value ??= createIce()
  U.uSandN.value ??= createGrain()
  U.uRip.value ??= createRipple()
  U.uPit.value ??= createPits()
}
// (cloud: the clouds' head start on the wind's clock, so the Meadow opens with a cloud's edge crossing the view)
// rained: the ramp is one under rain cloud
const day = { applied: -1, name: '', lastHour: P.tod.hour, cloud: 2150, rained: false }
const _bg = new THREE.Vector3()

// ---- maps, and the Snowfield's, the Dunes', the Volcano's and the two exotic maps' weather ------------
// Fifteen maps (one of them out of the game for now: SHELVED in params.js), each its own stretch of country (land: where in the terrain and paint noise it lies;
// kind: 0 rolling hills, 1 dunes, 2 marsh, 3 stream, 4 volcano, 5 exotic dunes, 6 exotic stream, 7 beach, 8 exotic beach, 9 .. 12 the rocky maps). Switching starts the field
// afresh (no mowing or sowing carried over). The Dunes grow marram (Stormgrass) in their hollows, the Volcano
// Ashgrass in its ash, the Exotic Dunes Opalgrass by their rocks, the Exotic Stream Glasswort on its banks and the Beach marram on its dune; the field's own species comes back on leaving them.
const MAPS = {
  meadow: { name: 'Meadow', land: [0, 0], kind: 0 },
  snow: { name: 'Snowfield', land: [173.3, -91.7], kind: 0 },
  desert: { name: 'Dunes', land: S.DUNE.AT, kind: 1, field: 'stormgrass' },
  // its stretch was picked so the focus stands on a shore, with about 40% of the view under water
  marsh: { name: 'Marsh', land: [-393.2, 917.8], kind: 2 },
  // a winding creek through meadow (streamC in shaders.js), passing just by the middle
  stream: { name: 'Stream', land: STREAM_LAND, kind: 3 },
  // a river of magma through a plain of ash (lavaC in shaders.js), passing just by the middle; ashgrass has taken hold in it
  volcano: { name: 'Volcano', land: LAVA_LAND, kind: 4, field: 'ashgrass' },
  // peach sand with rust-red rocks standing in it, laid out round the middle (exotic.js)
  exotic: { name: 'Exotic Dunes', land: EXO_LAND, kind: 5, field: 'opalgrass' },
  // a dark green river winding between narrow banks of pale sand, through dry pink salt (saltAt in shaders.js), passing just by the middle
  pink: { name: 'Exotic Stream', land: SALT_LAND, kind: 6, field: 'glasswort' },
  // a bay of pale sand between the sea and a shallow lagoon (beachAt in shaders.js; beach.js); the middle stands on its sand
  beach: { name: 'Beach', land: S.BEACH.LAND, kind: 7, field: 'stormgrass' },
  // a headland of basalt columns standing in deep water, grown over on top (basalt.js); the middle is where its causeway leaves it
  basalt: { name: 'Exotic Beach', land: [0, 0], kind: 8, field: 'fescue' },
  // a shelf of ice broken up in the same deep sea, with great walls of it behind (ice.js). A first layout
  ice: { name: 'Exotic Ice', land: [0, 0], kind: 8, field: 'fescue' },
  // five stretches of rocky, hilly country, each laid out rock by rock (crags.js), with the weather, the light and the settings of the map it is like
  crag: { name: 'Rocky Meadow', land: CRAG_LAND, kind: 10, like: 'meadow' },
  scree: { name: 'Rocky Highland', land: CRAG_LAND, kind: 13, like: 'meadow' },
  // (a green plateau with a river over its edge: falls.js)
  falls: { name: 'Rocky Falls', land: CRAG_LAND, kind: 9, like: 'stream' },
  mesa: { name: 'Rocky Dunes', land: CRAG_LAND, kind: 11, like: 'desert', field: 'stormgrass' },
  frost: { name: 'Rocky Snow', land: CRAG_LAND, kind: 12, like: 'snow' },
}
const MAP_ORDER = ['meadow', 'snow', 'desert', 'marsh', 'stream', 'volcano', 'exotic', 'pink', 'beach', 'basalt', 'ice', 'crag', 'scree', 'falls', 'mesa', 'frost'].filter((k) => !SHELVED.includes(k))
// the map whose weather, light and settings a map has: a rocky one another's, any other its own. And whether it is a rocky one
const like = (m = world.map) => MAPS[m]?.like ?? m
const rocky = (m = world.map) => MAPS[m]?.kind >= 9
// how clear the sky is over the map you're on (1 .. 0)
const clearNow = () => (dusty() ? sand.wx.sun : rainy() ? marsh.wx.sun : like() === 'snow' ? snow.wx.sun : meadow.wx.sun)
// oasis: the lowest ground by the middle of the Dunes (placeOasis), while on them
const world = { map: 'meadow', field: null, oasis: null }
// the maps with rain and the Marsh's water (the Stream's runs); and every map with water (the Dunes' puddles too)
const rainy = (m = world.map) => m === 'marsh' || like(m) === 'stream'
const reedy = (m = world.map) => m === 'marsh' || m === 'stream' // (and those of them that reeds grow at)
// the maps under loose sand or ash: one ground and one weather for both (sand below), each with settings of its own
// the two maps in the deep sea (basalt.js)
const deepSea = (m = world.map) => m === 'basalt' || m === 'ice'
const dusty = (m = world.map) => like(m) === 'desert' || m === 'volcano' || m === 'exotic' || m === 'pink' || m === 'beach' || deepSea(m)
const dustP = () => (world.map === 'volcano' ? P.volcano : world.map === 'exotic' ? P.exotic : world.map === 'pink' ? P.pink : world.map === 'beach' ? P.beach : world.map === 'ice' ? P.ice : deepSea() ? P.basalt : P.sand)
// the maps whose water runs
const running = (m = world.map) => like(m) === 'stream' || m === 'pink'
// how fast the Stream runs now: it quickens as rain swells it (a third again in a downpour)
const flowClock = { t: 0, at: 0 }
// (the river of the Rocky Falls is as broad again, and runs fast toward its edge)
const streamFlow = () => (world.map === 'pink' ? P.pink.flow : P.stream.flow * (world.map === 'falls' ? 2.6 : 1) * (1 + 1.1 * Math.max(0, marsh.share - RAIN[0].level)))
const hasWater = () => rainy() || world.map === 'pink' || world.map === 'beach' || deepSea() || (like() === 'desert' && !!world.oasis && sand.share > 0.0005)
// w: the winter light and the woods' shadows (1 on the Snowfield); cover: the snow lying (0.58 patchy
// .. 1 a blanket with tufts .. 1.35 deep), easing toward what the weather leaves; s, deep: the
// cover as the shaders take it (how far it has settled 0..1, past the blanket 0..1); wx: the
// weather's look, eased (WEATHER); clock: the snowfall's clock, running as fast as it snows (a mown
// path fills back in by it)
const NEUTRAL = { fall: 0, skim: 0, sun: 1, woods: 1, rays: 1, haze: 0, wind: 1 }
// cutAt: the snowfall's clock at the last mower stroke (a path stays open until it has run P.snow.refill on)
const snow = { w: 0, cover: 0, s: 0, deep: 0, wx: { ...NEUTRAL }, clock: 1000, cutAt: -Infinity, applied: { w: -1, s: -1, key: '' } }
const weatherOf = (key) => WEATHER.find((c) => c.key === key) ?? WEATHER[1]
// The Dunes: wx, the weather's look, eased (DUST); clock: the wind's clock, running as fast as it moves
// sand (a raked trail fills back in by it); stream: how far the streams of blowing sand have travelled
const CALM = { sun: 1, haze: 0, wind: 1, drift: 0, grains: 0, lift: 0, shimmer: 0, fill: 0, bury: 0.5, rain: 0 }
// cutAt: as snow's, on the wind's clock. The puddles: share, the share of the land they stand
// over; heights, the level that leaves each share under water (measured on arrival, as the Marsh's);
// damp, the line they stood at not long ago (the sand under it still wet); green, how lush the grass by
// them has grown; wet, how wet the rain has left the sand
const sand = { wx: { ...CALM }, clock: 1000, stream: 0, cutAt: -Infinity, applied: '', share: 0, heights: null, damp: -100, green: 0, struck: 0, wet: 0, soaked: 0, pitted: 0, pits: 0, snowed: 0 }
// (the Volcano's have a few more: SMOKE in daylight.js)
const STILL = { ...CALM, ash: 0, embers: 0, heat: 0, flow: 1 }
// (and the Exotic Dunes': SHIMMER; and the Exotic Stream's: BRINE)
const FAIR = { ...CALM, mist: 0, glint: 1 }
// (and the Beach's: SURF)
const SWELL = { ...CALM, surf: 0 }
// (and the Exotic Ice's: FROST)
const FROZEN = { ...SWELL, fall: 0, skim: 0 }
const POOL_MAX = 0.3 // the share a downpour fills (DUST in daylight.js)
// the puddles' level for a share of the land (dry: well under the lowest ground, so nothing of them shows. The last of
// them sinks down to that, through the lowest ground, rather than being gone at a stroke)
function poolLevel(s) {
  const H = sand.heights
  if (!H) return -100
  const sunk = 0.2 * (1 - smooth(0, 0.012, s))
  const f = Math.min(1, s / POOL_MAX) * (H.length - 1), i = Math.min(H.length - 2, Math.floor(f))
  return H[i] + (H[i + 1] - H[i]) * (f - i) - sunk
}
const dustOf = (key) => DUST.find((c) => c.key === key) ?? DUST[1]
const smokeOf = (key) => SMOKE.find((c) => c.key === key) ?? SMOKE[1]
const shimmerOf = (key) => SHIMMER.find((c) => c.key === key) ?? SHIMMER[1]
const brineOf = (key) => BRINE.find((c) => c.key === key) ?? BRINE[1]
const frozeOf = (key) => FROST.find((c) => c.key === key) ?? FROST[1]
const surfOf = (key) => SURF.find((c) => c.key === key) ?? SURF[1]
// the weather of the loose ground's map you're on, and what it is made of
const dustNow = () => (world.map === 'volcano' ? smokeOf(P.volcano.weather) : world.map === 'exotic' ? shimmerOf(P.exotic.weather) : world.map === 'pink' ? brineOf(P.pink.weather) : world.map === 'beach' ? surfOf(P.beach.weather) : world.map === 'ice' ? frozeOf(P.ice.weather) : deepSea() ? surfOf(P.basalt.weather) : dustOf(P.sand.weather))
const dustKeys = () => (world.map === 'volcano' ? STILL : world.map === 'exotic' || world.map === 'pink' ? FAIR : world.map === 'ice' ? FROZEN : world.map === 'beach' || deepSea() ? SWELL : CALM)
// The Marsh: wx, the weather's look, eased (RAIN); share: the share of the land under water, easing toward
// the weather's level (within about 15 s, × P.marsh.change); heights: the water level that leaves each share
// of this land under water (measured once, on arrival), so a share is a level
const DRY = { sun: 1, haze: 0, wind: 1, rays: 1, rain: 0, wet: 0, mist: 0 }
const marsh = { wx: { ...DRY }, share: 0.4, level: 0, lowest: 0, heights: null, applied: '' }
const rainOf = (key) => RAIN.find((c) => c.key === key) ?? RAIN[1]
// The Meadow: wx, its weather's look, eased (SHOWERS)
const wxKey = (wx) => Object.values(wx).map((v) => v.toFixed(3)).join()
const meadow = { wx: { ...DRY }, applied: wxKey(DRY) }
const showerOf = (key) => SHOWERS.find((c) => c.key === key) ?? SHOWERS[0]
const fair = () => Object.keys(DRY).every((k) => meadow.wx[k] === DRY[k]) // (nothing of any rain is left)
function stepMeadow(dt) {
  if (like() !== 'meadow') return
  const c = showerOf(P.meadow.weather), x = meadow.wx
  let there = true
  for (const k in DRY) {
    if (x[k] === c[k]) continue
    const drying = k === 'wet' && c.wet < x.wet
    x[k] += (c[k] - x[k]) * (drying ? 1 - Math.exp((-3 * dt) / P.meadow.dries) : wxEase(k, c[k] < x[k], dt))
    if (Math.abs(c[k] - x[k]) < 0.002) x[k] = c[k] // (all the way: a clear day after rain is the clear day it was)
    else there = false
  }
  const key = wxKey(x)
  if (key === meadow.applied) return
  const was = meadow.applied.split(',').map(Number)
  if (!there && !key.split(',').some((v, i) => Math.abs(v - was[i]) > 0.004)) return
  meadow.applied = key
  syncUniforms()
}
const LEVEL_TAU = 5 // s: 95% of the way in 15 s
// the level that leaves `share` of the land under water (between the measured shares, linearly)
function levelFor(share) {
  // the Stream: its banks stand 28 cm over the water's line, and it rises up them by 12 cm in a downpour
  if (like() === 'stream') return (share - RAIN[0].level) * 0.4
  const H = marsh.heights
  if (!H) return 0
  const f = Math.min(1, Math.max(0, share)) * (H.length - 1), i = Math.min(H.length - 2, Math.floor(f))
  return H[i] + (H[i + 1] - H[i]) * (f - i)
}
function stepMarsh(dt) {
  if (!rainy()) return
  const c = rainOf(P.marsh.weather)
  for (const k in DRY) marsh.wx[k] += (c[k] - marsh.wx[k]) * wxEase(k, c[k] < marsh.wx[k], dt)
  marsh.share += (c.level - marsh.share) * (1 - Math.exp(-dt * P.marsh.change / LEVEL_TAU))
  marsh.level = levelFor(marsh.share)
  U.uMarsh.value.y = marsh.level
  const key = Object.values(marsh.wx).map((v) => v.toFixed(3)).join()
  if (key !== marsh.applied) {
    const was = marsh.applied.split(',').map(Number), now = key.split(',').map(Number)
    if (!marsh.applied || now.some((v, i) => Math.abs(v - was[i]) > 0.004)) {
      marsh.applied = key
      syncUniforms()
    }
  }
}
// how far a weather value moves toward the new weather's this frame. What moves (the wind, the snow and
// sand in the air) follows within about a second, quicker still as a storm dies down (down: the value
// falls); the light and the haze take about two; the depth of the cover settles, and a sea gets up,
// within about ten (DEPTH_TAU)
const WX_SLOW = new Set(['bury', 'surf'])
const WX_FAST = new Set(['fall', 'skim', 'wind', 'drift', 'grains', 'lift', 'rain'])
const DEPTH_TAU = 3.3 // s: 95% of the way in 10 s
function wxEase(k, down, dt) {
  const tau = WX_SLOW.has(k) ? DEPTH_TAU : WX_FAST.has(k) ? (down ? 0.5 : 0.8) : 2
  return 1 - Math.exp(-dt / tau)
}
function setCover(c) {
  snow.cover = c
  snow.s = Math.min(1, c)
  snow.deep = Math.min(1, Math.max(0, c - 1) / 0.35)
}
// the ridges between strokes, in sand or snow, run down for a moment after them (fields.slump)
// (sand runs; snow stands till a wall is too thin, and then it breaks down at once)
function slumpRidges(dt, refill, clock, rate = 14, broad = 1) {
  if (slumps && state.time > slumps.until) slumps = null
  if (slumps && dt > 0) fields.slump(slumps.box, 1 - Math.exp(-rate * dt), refill, clock, broad)
}
function stepSnow(dt) {
  if (like() !== 'snow') return
  slumpRidges(dt, P.snow.refill, snow.clock, 30, 0.8)
  const c = weatherOf(P.snow.weather)
  for (const k in NEUTRAL) snow.wx[k] += (c[k] - snow.wx[k]) * wxEase(k, c[k] < snow.wx[k], dt)
  // the cover deepens or thins toward what the weather leaves, within about 10 s
  setCover(snow.cover + (c.cover - snow.cover) * (1 - Math.exp(-dt * P.snow.change / DEPTH_TAU)))
  const fell = dt * (0.03 + snow.wx.fall / 0.5)
  snow.clock += fell // in steady snowfall (fall 0.5) a path fills in over P.snow.refill s
  stones.lying.settle(fell / P.snow.refill, dt) // (and what was brushed off a rock)
  const key = [snow.cover, ...Object.values(snow.wx)].map((v) => v.toFixed(3)).join()
  if (key !== snow.applied.key) {
    const was = snow.applied.key.split(',').map(Number), now = key.split(',').map(Number)
    if (!snow.applied.key || now.some((v, i) => Math.abs(v - was[i]) > 0.004)) {
      snow.applied.key = key
      syncUniforms()
    }
  }
  snowUniforms()
  // the ground traces mown paths only while one is open (writing its own depth costs ~1.5 ms a frame)
  ground.material = groundMat(snow.clock - snow.cutAt < P.snow.refill)
}
// The Dunes' puddles: water stands on the lowest ground once the sand has soaked up all it can (in a downpour after
// about 25 s, in steady rain after about 50, in a drizzle never), rising slowly over about P.sand.fills s, and dries
// after it (from a downpour's in about P.sand.dries s of clear sun; slower under cloud or dust). The sand stays wet
// below the line it stood at as it goes down, drying a little behind it; the grass by it turns a little greener
// while there is water, and back some while after it has gone
function stepOasis(dt) {
  if (!world.oasis) return
  const r = sand.wx.rain, S = P.sand
  let to = dustOf(P.sand.weather).pool ?? 0
  // toward the weather's share: rising as fast as the rain falls (a downpour fills them from dry in about
  // S.fills s), falling as the sun dries them once it stops (from a downpour's in about S.dries s); both
  // slow softly into it, and the rain easing in and out starts and stops them softly
  // (it all sinks in at first: only once the sand is dark all over and has taken S.soak s of downpour more, twice as
  // long in steady rain, does it start to stand)
  if (r < 0.05) sand.soaked = Math.min(sand.soaked, sand.wet)
  else if (sand.struck >= 1) sand.soaked = Math.min(1, sand.soaked + (dt * r) / S.soak)
  if (sand.soaked < 1) to = Math.min(to, sand.share)
  const gap = to - sand.share, soft = Math.min(1, Math.abs(gap) / (0.15 * POOL_MAX))
  if (gap > 0) sand.share += Math.min(gap, dt * soft * POOL_MAX / S.fills * Math.min(1, r / 0.55 + 0.25))
  else sand.share -= Math.min(-gap, dt * soft * POOL_MAX / S.dries * (0.25 + 0.75 * sand.wx.sun) * (1 - Math.min(1, r / 0.15)))
  // (it slows as it nears nothing, and would never quite get there: a trace of water left the lowest sand dark for good)
  if (to <= 0 && sand.share < 0.0004) sand.share = 0
  const level = poolLevel(sand.share)
  sand.damp = Math.max(level, sand.damp - dt * 0.004)
  const has = sand.share > 0.01 * POOL_MAX
  sand.green += ((has ? 1 : 0) - sand.green) * (1 - Math.exp(-dt / (has ? 5 : 15)))
  marsh.level = U.uMarsh.value.y = level
  oasisUniform()
}
// how much of a raked groove's depth the pools' water fills: all of it, but as they first gather and as the last of them
// dries (the grooves the last to empty), so dug sand never holds water where there is none
// (and all of it, always, by the Exotic Stream's river and the Beach's sea)
const poolFill = () => (world.map === 'pink' || world.map === 'beach' || deepSea() ? 1 : world.oasis ? smooth(0, 0.15, sand.share / POOL_MAX) : 0)
let digR = 0 // the longest regrowth of anything cut so far (s): what the field keeps of a cut is when it will be regrown
// (its green is quieter under rain cloud)
function oasisUniform() { U.uOasisK.value.set(0.4 * sand.green * (1 - 0.5 * Math.min(1, sand.wx.rain)), ROW.lush, sand.damp, poolFill()) }
// the Dunes' puddles as the weather leaves them, at once (a settled weather, or arriving on the map)
function settlePools() {
  sand.share = dustOf(P.sand.weather).pool ?? 0
  sand.soaked = sand.wx.rain > 0.05 ? 1 : 0
  marsh.level = U.uMarsh.value.y = poolLevel(sand.share)
  sand.damp = sand.share > 0 ? marsh.level : -100
  sand.green = sand.share > 0 ? 1 : 0
  oasisUniform()
}
// The rain on the sand (rainedOn in shaders.js). struck: the share of it drops have hit so far (a downpour covers it in
// about 6 s, a drizzle in about 45); wet: how wet that still is, drying over about P.sand.dries s once it stops (slower
// under cloud or dust, as the puddles do); pitted, pits: the share of its ripples the rain has beaten, and how flat they
// still are: the wind draws them again once the sand is dry enough to blow (in a breeze within a minute; on a calm day
// it takes several)
function stepDamp(dt) {
  const x = sand.wx, r = x.rain, S = dustP()
  if (r > 0.05) {
    sand.struck = Math.min(1, sand.struck + (dt * r) / 6)
    sand.wet = sand.struck < 0.02 ? 1 : Math.min(1, sand.wet + (dt * r) / 5)
    sand.pitted = Math.max(sand.pitted, sand.struck)
    sand.pits = Math.min(1, Math.max(sand.pits, sand.pitted > sand.struck ? 0 : 1) + (dt * r) / 5)
  } else {
    sand.wet = Math.max(0, sand.wet - (dt / (1.2 * S.dries)) * (0.25 + 0.75 * x.sun))
    if (sand.wet <= 0) sand.struck = 0
    sand.pits = Math.max(0, sand.pits - (dt / 50) * Math.min(1.5, 0.12 + x.fill) * (1 - Math.min(1, sand.wet * 1.4)))
    if (sand.pits <= 0) sand.pitted = 0
  }
  dampUniforms()
}
function dampNow() { return Math.min(1, sand.struck * 1.5) * Math.min(1, sand.wet * 2) }
function dampUniforms() {
  U.uDamp.value.set(sand.struck, sand.wet, sand.pitted, sand.pits)
  U.uSand.value.w = sand.wx.drift * (1 - dampNow()) // (wet sand doesn't blow)
}
// (at once, as settlePools)
function settleDamp() {
  sand.struck = sand.wet = sand.pitted = sand.pits = sand.wx.rain > 0.05 ? 1 : 0
  soaked = false
  sand.snowed = Math.min(1, 1.4 * (sand.wx.fall ?? 0))
  dampUniforms()
}
function stepSand(dt) {
  if (!dusty()) return
  const c = dustNow(), D = dustP()
  for (const k in dustKeys()) sand.wx[k] += (c[k] - sand.wx[k]) * wxEase(k, c[k] < sand.wx[k], dt)
  slumpRidges(dt, D.refill, sand.clock)
  const blown = dt * (0.02 + sand.wx.fill)
  sand.clock += blown // in a breeze (fill 1) a raked trail fills in over P.sand.refill s
  stones.lying.settle(blown / D.refill, dt)
  sand.stream += dt * (0.8 + 1.4 * sand.wx.wind) // the streams run downwind faster in a stronger wind (m/s)
  if (like() === 'desert') {
    stepOasis(dt)
    stepDamp(dt)
  } else if (world.map === 'beach') {
    stepSea()
    washAway(dt)
    soakSand(dt)
    stepDamp(dt)
  } else if (deepSea()) {
    stepDeep()
    stepDamp(dt)
    if (world.map === 'ice') sand.snowed = Math.min(1, Math.max(0, sand.snowed + dt * (sand.wx.fall / 45 - (sand.wx.fall > 0.02 ? 0 : 1 / 240)))) // (it lies thicker while it falls, and settles after)
  } else if (world.map === 'volcano') stepLava(dt)
  else AIRU.uDust.value.set(dustP().mist * sand.wx.mist, sand.stream)
  const key = Object.values(sand.wx).map((v) => v.toFixed(3)).join()
  if (key !== sand.applied) {
    const was = sand.applied.split(',').map(Number), now = key.split(',').map(Number)
    if (!sand.applied || now.some((v, i) => Math.abs(v - was[i]) > 0.004)) {
      sand.applied = key
      syncUniforms()
    }
  }
  snowUniforms()
  ground.material = groundMat(sand.clock - sand.cutAt < D.refill) // as on the Snowfield
}
// its waves wear down the sand round what was raked where they run, till all is even (fields.wash), a few times a second while there is any
let unwashed = 0 // (s since they last did)
function washAway(dt) {
  if (sand.clock > washes || (unwashed += dt) < 0.08) return
  fields.wash(1 - Math.exp(-7 * unwashed), P.beach.refill, sand.clock, surf.level, U.uSnowC.value.w, U.uSurf.value, U.uSurf2.value)
  unwashed = 0
}
// They wet all the sand they touch (fields.soak), and it drains and dries over about P.beach.drains s, slower under cloud; the wind draws its ripples
// on it again as slowly as it dries after rain (P.beach.dries).
// (in steps long enough for the texture to hold)
let drying = 0, soaked = false // (soaked: false when it is to be as the waves would long have left it: on arriving, or a settled weather)
function soakSand(dt) {
  if (dt <= 0 && soaked) return
  drying += dt
  const by = drying > 0.1 ? drying : 0
  if (by > 0) drying = 0
  U.uSeaWet.value = fields.soak((by / P.beach.drains) * (0.5 + 0.5 * sand.wx.sun), (by / (1.2 * P.beach.dries)) * (0.25 + 0.75 * sand.wx.sun), P.beach.refill, sand.clock, surf.level, U.uSnowC.value.w, U.uSurf.value, U.uSurf2.value, !soaked)
  soaked = true
}
// how wet the sand at (x, z) is with them (0..1), the land there g high: as far up as the last of them ran
const washedAt = (x, z, g) => (world.map !== 'beach' || seaward(beachAt(x, z)) < 0.5 ? 0 : 1 - smooth(0, 0.05, g - surf.level - surf.R))
// The Beach's sea. It stands by the hour (tideAt: with the time of day off, at noon's height); the waves come in by the picture's clock, so
// they stand while that is paused. A falling tide leaves the sand damp for an hour or so (uOasisK.z: up to where it still is)
const seaLevel = (hour) => P.beach.tide * tideAt(hour)
let surfClock = 0 // (the picture's, as of the last of these)
function stepSea() {
  const hour = P.tod.on ? P.tod.hour : 12, dt = Math.max(0, Math.min(0.25, state.time - surfClock))
  surfClock = state.time
  setSurf(sand.wx.surf, P.beach.surf)
  surf.t += dt / surf.T
  surf.level = marsh.level = U.uMarsh.value.y = seaLevel(hour)
  surf.out = edgeAt(surf.level)
  U.uSurf.value.set(surf.t, surf.T, surf.H, surf.R)
  U.uSurf2.value.set(surf.out, P.beach.foam, sand.wx.surf, 1)
  U.uOasisK.value.set(0, ROW.lush, P.tod.on ? Math.max(surf.level, surf.level + 0.85 * (seaLevel(hour - 1.2) - surf.level)) : surf.level, 1)
  if (dt > 0) { breakOnRocks(); hearWaves() }
}
// Where a wave comes up against a boulder it throws up its spray (splash.js), as it reaches that side of it
function breakOnRocks() {
  if (P.marsh.spray <= 0) return
  for (const rk of rocks.list) {
    if (rk.r < 0.19 || rk.top < surf.level + 0.08) continue
    if (rk.shore === undefined) { const at = beachAt(rk.x, rk.z), b = beachAt(rk.x, rk.z - 0.2), c = beachAt(rk.x + 0.2, rk.z), l = Math.hypot(b[0] - at[0], c[0] - at[0]) || 1; rk.shore = { e: at[0], sea: seaward(at), ox: (c[0] - at[0]) / l, oz: (at[0] - b[0]) / l } }
    const s = rk.shore, out = s.e - surf.out, i = Math.floor(surfPhase(Math.max(out + rk.r, 0), rk.x)), was = rk.wave
    rk.wave = i
    if (s.sea < 0.5 || out < -0.5 || was === undefined || i !== was + 1) continue
    const V = 5.9 * Math.min(7.5 * surf.H * surfSize(i, rk.x) * Math.min(1, rk.r / 0.4) * P.marsh.spray, 1.1) ** 0.75, level = surf.level + 0.3 * surf.H // (m/s it goes up at)
    if (V < 1.2) continue
    plumes.burst(rk.x, rk.z, rk.r, s.ox, s.oz, V, state.time, level)
    splash.shed(rk.x, rk.z, rk.r, s.ox, s.oz, V, state.time, level)
  }
}
// The Exotic Beach's sea (basalt.js). It goes by the picture's clock, as the Beach's does; what each wave leaves on the stone and on the water is
// carried on from one to the next (fields.stepSwash)
let deepClock = 0, washed = false // (washed: false when it is to be as the waves would long have left it: on arriving, or a settled weather)
let churn = null // the cursor's way through it since the last step, and how hard it stirred it (stepPush)
function stepDeep() {
  const D = dustP(), dt = Math.max(0, Math.min(0.25, state.time - deepClock)), at = (t) => setSea(t, sand.wx.surf, D.surf, D.foam)
  deepClock = state.time
  if (!washed) for (let i = 45; i > 0; i--) { at(state.time - 0.14 * i); fields.stepSwash(0.14, D.dries, null) }
  washed = true
  at(state.time)
  marsh.level = U.uMarsh.value.y = sea.level
  if (dt <= 0) return
  fields.stepSwash(dt, D.dries * (1.6 - 0.6 * sand.wx.sun), churn)
  churn = null
  breakOnStone()
  fish.update(dt, state.time, { on: pointer.over && state.cursorK * state.reach > 0.3, x: pointer.x, z: pointer.z, v: Math.hypot(trail.vx, trail.vz), down: pointer.down }, sand.wx.surf * D.surf > 0.75, D.fish)
}
// Where a crest comes up against the stone it throws up its spray
function breakOnStone() {
  if (P.marsh.spray <= 0) return
  for (const h of basalt.built.hits) {
    const y = (swellAt(h.x, h.z) - sea.level) / Math.max(sea.high * h.hit, 0.02), was = h.was
    h.was = y > 0.42 ? 1 : y < 0.05 ? 0 : was
    if (!h.was || was) continue
    const V = 5.4 * Math.min(2.7 * sea.size * h.hit * (0.75 + 0.5 * Math.random()) * P.marsh.spray, 1.15) ** 0.75 // (m/s it goes up at)
    if (V < 1.1 || Math.random() < 0.35) continue
    const aside = 1.1 * (Math.random() - 0.5), x = h.x - h.oz * aside, z = h.z + h.ox * aside, level = sea.level + 0.6 * (swellAt(h.x, h.z) - sea.level)
    plumes.curtain(x, z, 0.35 + 0.13 * V, h.ox, h.oz, V, state.time, level)
    if (V > 3) splash.shed(x, z, 0.3, h.ox, h.oz, V, state.time, level, true)
    const far = Math.hypot(x - _f.x, z - _f.z)
    if (far < 15) ambience.surge(V / 3.6, panAt(x, z), smooth(4, 15, far))
  }
}
// and the waves that come up the sand before the middle are heard as they do, from when they break
let heardWave = NaN
function hearWaves() {
  const i = Math.floor(surfPhase(0, 0) + 1.3 / surf.T)
  if (i === heardWave + 1) ambience.wave((surf.H * surfSize(i, 0)) / 0.14)
  heardWave = i
}
// the Volcano's magma runs on: about 0.3 m/s where it is neither wide nor narrow. It goes by the picture's clock, so it
// stands while that is paused; and so does what flies off it
let lavaClock = 0
const bakeLava = () => lava.bake(P.volcano.cracks, rocks.inLava(P.volcano.rocks))
// In an eruption it rises (P.volcano.rise), over its banks and into the grass, in about 20 s, and sinks back more slowly once that is over.
// up: how far along it is (0..1); mark: how high it had stood where the ash has not been laid again since; round: how far along the river its
// edge has been looked over for grass (scorch)
const RISES = 20, SINKS = 34, LAID = 50 // s
const tideL = { up: 0, mark: 0, round: 0 }
const eruptL = () => P.volcano.rise * smooth(0, 1, tideL.up)
function settleLava() { // (all at once)
  tideL.up = smokeOf(P.volcano.weather).rise ?? 0
  tideL.mark = eruptL()
  fields.raise(tideL.mark, tideL.mark)
}
function riseLava(dt) {
  const to = smokeOf(P.volcano.weather).rise ?? 0, was = land.lava
  tideL.up = to > tideL.up ? Math.min(to, tideL.up + dt / RISES) : Math.max(to, tideL.up - dt / SINKS)
  const L = eruptL()
  tideL.mark = Math.max(L, tideL.mark - dt * Math.max(0.0004, (tideL.mark - L) / LAID))
  if (Math.abs(L - was) > 0.0008 || (L !== was && tideL.up === to)) fields.raise(L, tideL.mark)
  else U.uMagL.value.y = tideL.mark
  if (land.lava !== was || tideL.up !== to) scorch(dt)
}
// what grass its edge comes to as it moves is burnt down there: all along the river as far as is in view, a stretch at a time, once over in
// about half a second
function scorch(dt) {
  const n = 130, step = 0.15
  for (let i = Math.min(n, Math.ceil((n * dt) / 0.5)); i > 0; i--) {
    const x0 = _f.x + ((tideL.round = (tideL.round + 1) % n) - n / 2) * step, dc = lavaDC(x0), il = 1 / Math.sqrt(1 + dc * dc)
    for (const side of [-1, 1]) {
      let ac = lavaHW(x0) + 0.05, x, z
      for (let k = 0; k < 4; k++) { x = x0 - dc * il * side * ac; z = lavaC(x0) + il * side * ac; ac -= lavaEdgeNow(x, z) - 0.06 }
      if (tuftAt(x, z) < 0.3) continue
      if (P.volcano.fires > 0 && tideL.up > 0.05) fires.reach(x, z)
      burnDown(x, z, 0.13, 1)
    }
  }
}
function stepLava(grow = 0) { // (grow: s the world has gone on by)
  const V = P.volcano, x = sand.wx, dt = Math.max(0, Math.min(0.25, state.time - lavaClock))
  lavaClock = state.time
  if (dt > 0) riseLava(dt)
  lava.step(dt, 0.3 * V.flow * x.flow)
  U.uMag.value.z = V.heat + 0.6 * x.heat
  U.uMag.value.w = V.crust
  if (dt > 0) embers.step(dt, state.time, { x: _f.x, z: _f.z, sparks: V.embers * x.embers })
  AIRU.uDust.value.set(V.dust * x.drift, sand.stream)
  fires.step(dt, state.time, { x: _f.x, z: _f.z, rate: V.fires * (0.5 + 0.5 * x.embers), grow })
}
// how much grass stands at (x, z), and grown (0..1): what a fire takes there
const cellOf = (x, z) => cellKey(Math.floor(x / CELL), Math.floor(z / CELL))
function tuftAt(x, z) {
  const key = cellOf(x, z), id = speciesAt(key), th = 0.85 - 0.6 * dustP().grass, seed = seedAt(key), o = {}
  if (magmaAt(x, z) < 0.04 || stones.topAt(x, z, o)) return 0
  return (sown.has(key) ? 1 : smooth(th, th + 0.1, 0.8 * vegAt(x, z))) * smooth(0.7, 0.98, grownAt(key, id)) * seed.share * Math.min(1, seed.age)
}
// a fire has taken so much of what stands within r of (x, z): it is as cut there, and grows back as that does
function burnDown(x, z, r, gone) {
  const back = regrowS(P, speciesAt(cellOf(x, z))) * gone, until = state.now + back
  fields.burnAt(x, z, r, state.now, back)
  cutUntil = Math.max(cutUntil, until)
  for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) {
    if (((i + 0.5) * CELL - x) ** 2 + ((j + 0.5) * CELL - z) ** 2 > r * r) continue
    const key = cellKey(i, j)
    cutAt.set(key, Math.max(cutAt.get(key) ?? -Infinity, until))
  }
}
// whether (x, z) lies in the picture, and is sharp there
function inView(x, z) {
  _p.set(x, topY(x, z) + 0.2, z).project(camera())
  return Math.abs(_p.x) < 0.86 && _p.y > -0.8 && _p.y < 0.72 && _p.z < 1 && reachAt(x, z) > 0.6
}
const BARE = { foam: 0, leaves: 0 } // (the Exotic Stream's river carries only what is cut into it)
// (and its salt's light at night comes from everywhere alike)
const saltGlow = new THREE.DataTexture(new Uint8Array([150, 150, 150, 255]), 1, 1)
saltGlow.needsUpdate = true
// what the shaders read of it each frame: settled, frost on the blades (more while it snows), ground
// cover, winter; and the snowfall's clock. On the Dunes the sand is the cover: all of it settled, no
// frost, and the wind's clock instead.
function snowUniforms() {
  if (dusty()) {
    const D = dustP()
    U.uSnow.value.set(1, 0, 1, 0)
    U.uSnowC.value.x = D.refill
    U.uSnowC.value.z = sand.clock
    // a raked groove's depth while one is open: deeper in the loose sand the wind has heaped up
    U.uSnowC.value.w = sand.clock - sand.cutAt < D.refill ? D.groove * (0.75 + 0.5 * sand.wx.bury) : 0
    U.uSandW.value.z = sand.stream
    U.uIce.value.set(sand.snowed, sand.clock - sand.cutAt < D.refill ? 1 : 0, 0, 0)
    U.uDug.value.set(U.uSnowC.value.w * poolFill(), D.refill, sand.clock, state.now + digR)
    return
  }
  U.uDug.value.x = 0
  const s = snow.s
  U.uSnow.value.set(s, (0.15 + 0.45 * Math.min(1, snow.wx.fall)) * smooth(0, 0.3, s), smooth(0, 0.25, s), snow.w)
  U.uSnowC.value.z = snow.clock
  // a mown path's trench: a share of the snow lying there (none while no path is open: the shaders skip it all)
  U.uSnowC.value.w = like() === 'snow' && snow.clock - snow.cutAt < P.snow.refill ? P.snow.groove : 0
}
function clearField() {
  fields.clearHand(); fields.clearMow(); fields.clearSpecies(); fields.clearWave(); fields.bakePaint(P)
  clippings.clear(); splash.clear(); plumes.clear(); sandSplash.clear(); slumps = null; splashAt = sandAt = tornAt = spatAt = stirKick = dye = null; onBrush = 0; washes = -Infinity; cutAt.clear(); dugAt.clear(); raked.clear(); reedCut.clear(); sown.clear(); runnerCells.clear(); tref.dirty = true
  snow.cutAt = sand.cutAt = -Infinity
  stones.lying.clear()
  if (world.map === 'volcano') lava.heal()
  embers.clear(); fires.clear()
  ground.material = groundMat(false)
}
// The Dunes' water: nothing is dug or shaped for it. It gathers where the land happens to lie lowest: this finds the
// lowest ground within 9 m of the middle
function placeOasis() {
  let best = Infinity, x0 = 0, z0 = 0
  for (let x = -9; x <= 9; x += 0.5) for (let z = -9; z <= 9; z += 0.5) {
    if (x * x + z * z > 81) continue
    const h = terrainHeight(x, z)
    if (h < best) { best = h; x0 = x; z0 = z }
  }
  return { wx: x0, wz: z0 }
}
// go to a map: its land, a fresh field, and on the Snowfield its snow already lying as the weather leaves
// it (on the Dunes, the weather already blowing)
// where the Rocky Falls' water leaves the rock: the river, over its notch in the edge; to each side of it an arm of it, that parted from it further up, and a river of its own; then from pool to pool (cascade.js); and where the last of them ends
function overEdge(crag) {
  const { x, z } = crag.notch, R = crag.river, s = R.slope(x), l = Math.hypot(1, s), C = crag.cascade, top = -Math.max(...C.levels), out = crag.spec.edge.low.cascade.out[0], r = Math.hypot(...out.at)
  let t = r - 6
  while (t < r + 6 && C.end((out.at[0] / r) * t, (out.at[1] / r) * t) < 0) t += 0.05
  // (over the rim the river ends in a shallow bow, its arms and the streams beside it straight)
  const lip = (x, z, dx, dz, half, bow, back) => { const n = Math.max(4, Math.round((2 * half) / 0.13)); return Array.from({ length: n + 1 }, (_, i) => { const q = ((2 * i) / n - 1) * half, o = bow * q * q - back; return [x + dx * o - dz * q, z + dz * o + dx * q, dx, dz] }) }
  return [
    { x, y: -0.02, z, dx: 1 / l, dz: s / l, lip: lip(x, z, 1 / l, s / l, R.half(x) * 1.03, 0.016, 0.3), v: 2.6, drop: top, wide: 0.4, run: 0.5, mist: 0.2 },
    ...crag.spec.edge.seeps.map((q) => ({ x: q.at[0], y: q.y, z: q.at[1], dx: q.way[0], dz: q.way[1], lip: lip(...q.at, ...q.way, q.half * 1.03, 0, 0.22), v: 1.9, drop: top + q.y, wide: 0.3, run: 0.5 })),
    ...C.edges.map((f) => ({ ...f, run: 0.5 })),
    { x: (out.at[0] / r) * t, y: -crag.spec.edge.vale, z: (out.at[1] / r) * t, dx: out.at[0] / r, dz: out.at[1] / r, lip: lip((out.at[0] / r) * t, (out.at[1] / r) * t, out.at[0] / r, out.at[1] / r, out.half, 0, 0), v: 1.8, drop: 15, wide: 0, run: 0.6, mist: 0.4, ends: true },
  ]
}
function setMap(name) {
  if (!MAPS[name]) return
  ambience.leave()
  compileAhead(name)
  { const k = farther(name) / farther(); G.goal.dist *= k; G.cur.dist *= k }
  G.goal.x = G.goal.z = G.cur.x = G.cur.z = 0 // (each opens on its middle)
  world.map = name
  const m = MAPS[name]
  // a map with a field of its own: keep the one it replaces, to put back on leaving
  if (m.field) { world.field ??= P.species.field; P.species.field = m.field }
  else if (world.field !== null) { P.species.field = world.field; world.field = null }
  if (dusty(name)) sandTiles()
  ground.geometry = deepSea(name) ? basalt.open(name).geometry : name === 'volcano' || name === 'exotic' || name === 'pink' || name === 'beach' || rocky(name) ? (grids.fine ??= groundGrid(420)) : grids.coarse
  if (name === 'exotic') forms.open(P.exotic.rocks, P.exotic.tall) // (its land goes by where its rocks stand)
  else forms.leave()
  crags.tops = stones.tops
  crags.massif = massif.make
  const crag = rocky(name) ? openCrag(name) : null, high = Boolean(crag?.spec.edge) // (and so does theirs)
  if (high) { U.uSandN.value ??= createGrain(); U.uRim.value = crag.tex; scene.add(cliff.open(crag), valley.open(name === 'falls' ? [ROW.stone, ROW.stone3, ROW.crust2, ROW.soil, ROW.moss, ROW.base, ROW.water] : [ROW.stone, ROW.stone2])) } // (it ends where the rock under it does)
  lowGround.visible = Boolean(high && crag.low)
  massif.mesh.visible = lowGround.visible
  if (lowGround.visible && grids.lowOf !== crag.cascade) { grids.low?.dispose(); grids.lowOf = crag.cascade; lowGround.geometry = grids.low = lowGrid(crag.cascade.turf); U.uSod.value = crag.lowSod }
  pools.open(lowGround.visible ? crag.cascade : null)
  if (cliff.mesh) cliff.mesh.visible = high
  falls.open(name === 'falls' ? overEdge(crag) : null, crag?.cascade?.tex)
  if (name === 'falls') { const g = G.goal, was = g.yaw; g.yaw = Math.round((was + 54) / 360) * 360 - 54; G.cur.yaw = g.yaw } // (it opens on the fall)
  const walled = Boolean(crag?.spec.canyon)
  if (walled) scene.add(canyon.open(crag))
  if (canyon.mesh) canyon.mesh.visible = walled
  fields.setLand(m.land[0], m.land[1], P, m.kind)
  rocks.lay('', 0, 0) // (those of the other maps are laid down in the first frame, once their water stands where it will: render)
  if (crag) { stones.open(crag.kit, crag.rocks, { wet: cragLook(name, ROW).wets, wide: crag.spec.wide, floor: high && crag.low ? -30 : -9, pools: crag.cascade?.seen, shy: crag.cascade ? 0.24 : 0 }); stones.wear(cragLook(name, ROW)) }
  else stones.leave()
  if (walled) stones.also(canyon.laid, canyon.above, canyon.near, canyon.thin)
  else {
    // (and what grows under the rim of the Rocky Falls, and hangs there)
    bushes.open(name === 'falls' ? crag.cascade : null, crag?.cascade?.plants, [ROW.lush, ROW.moss, ROW.stone])
    stones.also(name === 'falls' ? new THREE.Group().add(cliff.laid, massif.laid, bushes.laid) : high ? cliff.laid : null, high ? cliff.above : null)
  }
  U.uBrink.value = high && crag.spec.snow ? -1.2 : -1e3
  U.uStony.value.set(crag?.spec.sward ? 1 : 0, crag?.spec.sward?.[0] ?? 1, ROW.soil, crag?.spec.sward?.[1] ?? 0)
  if (name === 'beach') palms.plant()
  U.uSurf2.value.w = name === 'beach' ? 1 : 0
  U.uDusk.value = U.uSurf2.value.w
  U.uOneShade.value = walled ? 1 : 0
  const hot = name === 'volcano'
  if (hot) { settleLava(); bakeLava() }
  U.uFlyL.value = hot ? lava.light.texture : name === 'exotic' ? forms.glow.texture : name === 'pink' ? saltGlow : flyRT.texture
  if (hot) U.uFlyR.value.copy(lava.rect)
  if (name === 'exotic') U.uFlyR.value.copy(forms.glowRect)
  U.uFlyK.value.x = 0
  world.oasis = like(name) === 'desert' ? placeOasis() : null
  if (world.oasis) {
    // the level that leaves each share of the land under water, up to a downpour's: measured over a wide stretch of it
    // (every 2 m, 48 m each way), so there are about as many wherever one walks, long pools in the hollows between the ridges
    const wide = []
    // (on the Rocky Dunes in the bowl round the middle alone: its hills would have all of that fill)
    const by = rocky(name) ? 0.42 : 2
    for (let i = -24; i <= 24; i++) for (let j = -24; j <= 24; j++) if (by === 2 || i * i + j * j < 576) wide.push(i * by, j * by)
    sand.heights = landShares(Array.from({ length: 33 }, (_, i) => (i / 32) * POOL_MAX), wide)
    fields.setBare(poolLevel(0.44 * POOL_MAX), poolLevel(0.73 * POOL_MAX) + 0.02) // (its lowest ground is bare; the grass at the pools' rims stands in a few cm of a downpour's water)
  }
  clearField()
  const winter = like(name) === 'snow'
  uSnowy.value = winter || name === 'ice' ? 1 : 0
  const c = weatherOf(P.snow.weather)
  snow.w = winter ? 1 : 0
  setCover(winter ? c.cover : 0)
  for (const k in NEUTRAL) snow.wx[k] = winter ? c[k] : NEUTRAL[k]
  snow.applied.key = ''
  const d = dusty(name) ? dustNow() : STILL, all = { ...STILL, ...FAIR, ...FROZEN }
  for (const k in all) sand.wx[k] = d[k] ?? all[k]
  sand.applied = ''
  const shower = like(name) === 'meadow' ? showerOf(P.meadow.weather) : DRY
  for (const k in DRY) meadow.wx[k] = shower[k]
  meadow.applied = wxKey(meadow.wx)
  // the Marsh: its water already standing where the weather leaves it
  const wet = rainy(name), r = rainOf(P.marsh.weather)
  for (const k in DRY) marsh.wx[k] = wet ? r[k] : DRY[k]
  marsh.applied = ''
  if (wet) {
    // the weather's share under water is of what the game camera shows, pixel for pixel, at its usual zoom
    // (the Stream's level goes by its banks instead: levelFor)
    if (name === 'marsh') marsh.heights = landShares(Array.from({ length: 21 }, (_, i) => i / 20), seenPoints(P.cam.dist))
    marsh.share = r.level
    marsh.level = levelFor(marsh.share)
    marsh.lowest = levelFor(RAIN[0].level) // the pools that never dry: no grass grows below it
  } else if (world.oasis) {
    // the Dunes open as their weather leaves them (dry, unless it is raining)
    marsh.lowest = poolLevel(dustOf('rain').pool)
    settlePools()
  } else if (name === 'pink') marsh.level = marsh.lowest = 0 // (the river neither rises nor falls)
  else if (name === 'beach') marsh.lowest = -P.beach.tide * S.BEACH.TIDE // (low water; how high it stands now: stepSea)
  else if (deepSea(name)) marsh.level = marsh.lowest = 0
  else if (hot) marsh.level = marsh.lowest = 0 // (the magma's own level: what the rocks standing in it, and the grass, go by)
  if (like(name) === 'desert' || name === 'beach' || deepSea(name)) settleDamp()
  else { U.uDamp.value.set(0, 0, 0, 0); U.uDrop.value.x = 0 }
  const stands = wet || hot || world.oasis || name === 'pink' || name === 'beach' || deepSea(name)
  U.uMarsh.value.set(stands ? 1 : 0, stands ? marsh.level : -100, // (no water: far under the land)
    marsh.lowest, 0)
  U.uRoots.value = deepSea(name) ? roots(name) : -100
  U.uSodK.value = name === 'falls' ? 1 : 0
  U.uUnder.value = name === 'falls' ? -1.05 : -1e3
  if (name === 'pink') U.uOasisK.value.set(0, ROW.samphire, -100, ROW.glasswort) // (what its grass turns to by the salt, and which that is: saltedAt in shaders.js)
  else if (!world.oasis) U.uOasisK.value.set(0, ROW.lush, -100, 0)
  if (name === 'beach') stepSea()
  fish.clear()
  U.uGlow.value.w = 0
  if (deepSea(name)) { washed = false; stepDeep() }
  if (crag) rides() // (now, not at the first step)
  G.y = focusY(G.cur.x, G.cur.z)
  snowUniforms()
  syncUniforms()
  readyCut(name)
  hud.stats()
  panel.refresh()
}
function toggleMap() { setMap(MAP_ORDER[(MAP_ORDER.indexOf(world.map) + 1) % MAP_ORDER.length]) }
// the weathers of the map you're on, and the settings that hold which it has
const wxOf = () => (like() === 'snow' ? { list: WEATHER, at: P.snow } : like() === 'desert' ? { list: DUST, at: P.sand } : world.map === 'volcano' ? { list: SMOKE, at: P.volcano } : world.map === 'exotic' ? { list: SHIMMER, at: P.exotic } : world.map === 'pink' ? { list: BRINE, at: P.pink } : world.map === 'beach' ? { list: SURF, at: P.beach } : world.map === 'ice' ? { list: FROST, at: P.ice } : deepSea() ? { list: SURF, at: P.basalt } : rainy() ? { list: RAIN, at: P.marsh } : { list: SHOWERS, at: P.meadow })
// a weather by its key, on the map you're on
function setWeather(key) {
  wxOf().at.weather = key
  hud.map()
  panel.refresh()
}

// the Exotic Dunes' rocks laid afresh, and the land round them, once the sliders for them have come to rest (it takes a moment)
let laying = 0
function layRocks() {
  clearTimeout(laying)
  if (exotic.amount === P.exotic.rocks && exotic.tall === P.exotic.tall) return
  laying = setTimeout(() => {
    if (world.map !== 'exotic') return // (it is done on the way there: setMap)
    forms.open(P.exotic.rocks, P.exotic.tall)
    fields.setLand(EXO_LAND[0], EXO_LAND[1], P, MAPS.exotic.kind)
    G.y = focusY(G.cur.x, G.cur.z)
  }, 150)
}
function onChange(kind) {
  // (a whole look, on a map with a grass of its own: the look's is for the other maps)
  if (kind === 'all' && world.field !== null) { world.field = P.species.field; P.species.field = MAPS[world.map].field }
  if (kind === 'lut' || kind === 'all') { lut.set(P.palette, null, P.steps); hud.swatches() }
  if (kind === 'paint' || kind === 'all') fields.bakePaint(P)
  if (kind === 'blades' || kind === 'all') rebuildBlades()
  if (kind === 'size' || kind === 'all') { resize(); paceReset() }
  if (kind === 'ref' || kind === 'all') showRef()
  if (kind === 'music' || kind === 'all') music.sync()
  if (kind === 'sound' || kind === 'all') sound.sync()
  if (world.map === 'volcano') bakeLava() // (nothing, unless its rocks or its cracks have changed)
  if (world.map === 'exotic') layRocks() // (nor here)
  controls.enabled = P.view.camera === 'low'
  syncUniforms()
  hud.stats()
}

// ---- focus, blur and level of detail ------------------------------------------------------------
const _f = new THREE.Vector3(), _p = new THREE.Vector3(), _d = new THREE.Vector3()
// the lens: how blurred a point at view distance d is (0 sharp .. 1 fully), exactly as the DOF pass sees it
const smooth = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t) }
// sideways blur at screen x, y (-1 .. 1; y = -1 is the bottom), as cocAt() in the shader
// (F: how far off the focus is. The further the view is zoomed out, the weaker all of it: dof.wide)
const lens = (F) => (1 + (P.dof.wide - 1) * smooth(9, 16, F)) * (bySight() ? seen.soft : 1)
const sideBlur = (F, x, y = 0) => (blurOn() ? smooth(P.dof.sideFrom, 1, Math.abs(x)) * P.dof.sideAmt * lens(F) * (P.dof.sideBottom + (1 - P.dof.sideBottom) * smooth(0, 0.55, (y + 1) / 2)) : 0)
const blurOn = () => P.dof.on && (P.view.camera === 'game' || P.dof.lowCam)
function blurAt(d, F, x = 0, y = 0) {
  const rel = Math.abs(d - F) / Math.max(d, 1e-3)
  const a = Math.min(1, Math.max(0, (rel - P.dof.band) * P.dof.aperture * lens(F)))
  return Math.max(a, sideBlur(F, x, y))
}
// how strongly the tools act at a ground point: full where sharp, easing out through the blur
function reachAt(x, z, y = topY(x, z)) {
  const cam = camera(), F = sharpAt(cam)
  const d = cam.position.distanceTo(_p.set(x, y, z))
  _p.project(cam)
  const I = P.interact
  const t = Math.min(1, Math.max(0, (blurAt(d, F, _p.x, _p.y) - I.blurLo) / (I.blurHi - I.blurLo)))
  return 1 - t * t * (3 - 2 * t)
}
// Size the near zone from the camera each frame: from the screen's bottom edge (where the ground
// first shows) out to where the blur reaches lod.blurReach. Far blades take over beyond, in the blur.
const NEAR_R = 8.57 // (m: how far it reaches from close to)
function updateZones() {
  const cam = camera(), L = P.lod
  const F = sharpAt(cam)
  sharpPoint(_f)
  cam.getWorldDirection(_d)
  const fwd = U.uCamFwd.value.set(_d.x, _d.z)
  if (fwd.lengthSq() < 1e-6) fwd.set(0, -1)
  fwd.normalize()
  U.uCamRight.value.set(-fwd.y, fwd.x)
  const h = Math.max(0.3, cam.position.y - _f.y)
  const fh = Math.hypot(_f.x - cam.position.x, _f.z - cam.position.z)
  const pitch = Math.atan2(h, fh), half = (cam.fov * D2R) / 2
  const bottom = pitch + half < Math.PI / 2 - 0.01 ? h / Math.tan(pitch + half) : 0
  const back = Math.max(1.5, fh - bottom + 1.2) // focus to the screen's bottom edge, plus blade lean
  const k = lens(F), rel = P.dof.band + L.blurReach / Math.max(P.dof.aperture * k, 0.01)
  const dReach = rel < 0.95 ? F / (1 - rel) : F * 20
  const ahead = Math.max(2, Math.sqrt(Math.max(0, dReach * dReach - h * h)) - fh + 1)
  // the squared ellipse reaches 2^(1/4) x its radius on the diagonal: keep that inside the tile at any yaw
  // (and close to, no further than there is need of: what is past that would be drawn for nothing)
  const maxR = Math.min((L.nearTile / 2 - 0.3) / 1.19, NEAR_R * Math.max(1, F / 9))
  // radius so the fully dense part (inside the edge fade) spans back..ahead; when the tile caps it,
  // keep the foreground covered and let the far end come in sooner
  const solid = 1 - L.fade
  const along = Math.min(maxR, (back + ahead) / 2 / solid)
  // across: out to where the side blur reaches the same amount (or the screen edge)
  let xReach = 1
  if (blurOn() && P.dof.sideAmt * k > L.blurReach) {
    let lo = P.dof.sideFrom, hi = 1
    for (let i = 0; i < 20; i++) { const m = (lo + hi) / 2; if (sideBlur(F, m) < L.blurReach) lo = m; else hi = m }
    xReach = lo
  }
  const wide = Math.min(maxR, (dReach * Math.tan(half) * cam.aspect * xReach + 1) / solid)
  const c = along * solid - back
  U.uNearC.value.set(_f.x + fwd.x * c, _f.z + fwd.y * c, wide, along)
  if (bySight()) U.uNearC.value.set(seen.grass.x, seen.grass.y, Math.min(maxR, seen.grass.z / solid), Math.min(maxR, seen.grass.w / solid))
  near.material.uniforms.uTile.value.x = U.uNearC.value.x
  near.material.uniforms.uTile.value.y = U.uNearC.value.y
  // far ring: from just behind the near zone out into the blur
  let fr = Math.min(L.farRadius, L.farTile / 2 - 0.3)
  let fc = fr - back - 2
  if (bounded()) { // keep the far ring inside the map
    const R = mapRadius()
    if (fc + fr > R) { fr = Math.max(4, (R + back + 2) / 2); fc = fr - back - 2 }
  }
  U.uFarC.value.set(_f.x + fwd.x * fc, _f.z + fwd.y * fc, fr, fr * 0.3)
  if (bySight()) U.uFarC.value.set(0, 0, Math.min(L.farRadius, L.farTile / 2 - 0.3), 4) // (all of its land)
  far.material.uniforms.uTile.value.x = U.uFarC.value.x
  far.material.uniforms.uTile.value.y = U.uFarC.value.y
  // thin the near blades past the focus (lod.thinFrom x the focus distance)
  U.uThin.value.set(F * L.thinFrom, L.thinMin, _f.y, 0)
  // the lens
  DOF.uDof.value.set(F, P.dof.band, P.dof.aperture * k, (P.dof.maxBlur / 2) * (sceneRT.height / 1080))
  DOF.uClip.value.set(cam.near, cam.far)
  groundClip.value.set(cam.near, cam.far)
  DOF.uSide.value.set(P.dof.sideFrom, P.dof.sideAmt * k, P.dof.sideBottom, 0)
}

// ---- HUD, tools, input ------------------------------------------------------------------------
const state = { paused: false, speed: 1, time: 0, now: 0, dt: 1 / 60, cursorK: 0, reach: 1 }
const hudEl = document.getElementById('hud')
// The HUD, in the proto game's dark theme, with line icons: the tools, and beside them a bar for the
// world: its map, its weather and its time
hudEl.innerHTML = `
  <div class="dock">
  <section class="tools" aria-label="tools">
    <div class="seg" role="group" aria-label="left-drag tool">
      <button data-act="mow" title="mow with left-drag">${icon('mow')}<span>Mow</span></button>
      <button data-act="sow" title="sow with left-drag">${icon('sow')}<span>Sow</span></button>
    </div>
    <div class="seeds" role="group" aria-label="grass to sow"></div>
  </section>
  <section class="world day" aria-label="map, weather and time">
    <div class="picks">
      <label class="pick" title="M: the map: the summer Meadow, the winter Snowfield, the Dunes, the Marsh, the Stream, the Volcano, the Exotic Stream, the Beach, the Exotic Beach, the Exotic Ice, the Rocky Meadow, the Rocky Highland, the Rocky Falls, the Rocky Dunes or the Rocky Snow">${icon('map')}<select data-act="map" aria-label="map">${MAP_ORDER.map((k) => `<option value="${k}">${MAPS[k].name}</option>`).join('')}</select></label>
      <label class="pick wx" title="The weather. Meadow: clear, drizzle, light rain, steady rain, downpour (the grass dries after); Snowfield: clear, flurries, snowfall, blizzard (the snow cover follows it); Dunes: calm, breezy, dust haze, sandstorm, drizzle, rain, downpour (the rains fill puddles in the low ground, which dry after); Marsh and Stream: after rain, drizzle, steady rain, downpour (the water rises and falls with it); Volcano: calm, drifting ash, ashfall, eruption (the magma runs hotter and faster); Exotic Stream: calm, breezy, pink haze, salt storm; Beach: calm, breezy, passing shower, storm (the waves rise with it)">${icon('weather')}<select data-act="weather" aria-label="weather"></select></label>
    </div>
    <div class="time">
      <div class="join" role="group" aria-label="play controls">
        <button data-act="play" class="icon" title="T: let the day run, or hold it"></button>
        <button data-act="speed" class="icon" title="F: world speed 1× / 2× / 4× / 8× (wind, leaves, godrays, growth, the day)">${icon('speed')}<b></b></button>
      </div>
      <label class="tod" title="time of day"><input type="range" min="0" max="24" step="0.05" aria-label="time of day"></label>
      <div class="clock"><b></b><span></span></div>
    </div>
  </section>
  </div>
  <div class="stats"></div>`
hudEl.querySelector('.tod').style.setProperty('--day', `linear-gradient(90deg, ${DAY_BAND})`)
// the cursors over the meadow: scissors to mow, a sprout to sow, a hand while turning
for (const [k, c] of Object.entries({ mow: cursor('mow', 12, 12, { turn: -90 }), sow: cursor('sow', 12, 21), turn: cursor('grab', 12, 14, { under: 'M7 11H17V15H7Z' }) })) document.documentElement.style.setProperty(`--cur-${k}`, c)
const statsEl = hudEl.querySelector('.stats')
const refEl = document.getElementById('ref')
const todEl = hudEl.querySelector('.tod input'), clockEl = hudEl.querySelector('.clock b'), dayEl = hudEl.querySelector('.clock span')
const playEl = hudEl.querySelector('[data-act=play]')
const speedEl = hudEl.querySelector('[data-act=speed]')
const mowEl = hudEl.querySelector('[data-act=mow]'), segEl = hudEl.querySelector('.tools .seg')
const mapEl = hudEl.querySelector('select[data-act=map]'), weatherEl = hudEl.querySelector('select[data-act=weather]')
// pick a map or a weather from its list; then hand the keys back to the field (W A S D, M, space)
mapEl.addEventListener('change', () => { setMap(mapEl.value); mapEl.blur() })
weatherEl.addEventListener('change', () => { setWeather(weatherEl.value); weatherEl.blur() })
const sowEl = hudEl.querySelector('[data-act=sow]'), swEl = hudEl.querySelector('.seeds')
// the species you can sow so far (forms not built yet are left out)
swEl.innerHTML = SPECIES.filter(built).map((s) => `<button data-sp="${s.key}" title="${s.name} (${s.real})"><i></i><span>${s.name}</span>${icon('check', 14)}</button>`).join('')
const sow = { on: false }
const sowing = () => sow.on
todEl.addEventListener('pointerup', () => todEl.blur()) // (the keys are the camera's again)
todEl.addEventListener('input', () => { P.tod.hour = +todEl.value; P.tod.on = true; syncUniforms(); hud.clock() })
const hud = {
  clock() {
    todEl.value = P.tod.hour
    clockEl.textContent = clock(P.tod.hour)
    dayEl.textContent = P.tod.on ? day.name.replace(/^.*, /, '') : 'off' // (the map it names first is beside it)
    const running = P.tod.speed > 0
    if (playEl.dataset.icon !== String(running)) {
      playEl.innerHTML = icon(running ? 'pause' : 'play')
      playEl.dataset.icon = String(running)
      playEl.setAttribute('aria-label', running ? 'hold the day' : 'let the day run')
    }
  },
  // each swatch in its species' colour as the light has it now
  swatches() {
    for (const b of swEl.children) {
      b.firstChild.style.background = lut.at(ROW[b.dataset.sp], 0.7)
      b.classList.toggle('on', b.dataset.sp === P.species.sow)
      b.setAttribute('aria-pressed', b.dataset.sp === P.species.sow)
    }
    sowEl.classList.toggle('on', sowing())
    mowEl.classList.toggle('on', !sowing() && P.interact.drag === 'mow')
    // the switch's thumb slides under whichever is on (and hides if neither is)
    segEl.dataset.at = sowing() ? 'sow' : P.interact.drag === 'mow' ? 'mow' : 'none'
    document.body.classList.toggle('sowing', sowing())
  },
  // the world's speed, highlighted while it runs fast
  speed() {
    speedEl.querySelector('b').textContent = `${state.speed}×`
    speedEl.classList.toggle('on', state.speed > 1)
  },
  // the map, and its weather, listed for that map
  map() {
    mapEl.value = world.map
    const { list, at } = wxOf()
    if (weatherEl.dataset.map !== world.map) {
      weatherEl.innerHTML = list.map((c) => `<option value="${c.key}">${c.name}</option>`).join('')
      weatherEl.dataset.map = world.map
    }
    weatherEl.value = at.weather
  },
  stats() {
    hud.clock()
    hud.speed()
    hud.map()
    hud.swatches()
  },
}
function showRef() {
  refEl.style.display = P.view.ref ? 'block' : 'none'
  if (P.view.ref) refEl.src = '/refs/' + P.view.ref
}
// left-drag mows, so the low camera turns with the right button too
controls.mouseButtons = { LEFT: null, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE }
// let the day run (a day in 12 minutes) or hold it
function togglePlay() {
  P.tod.speed = P.tod.speed > 0 ? 0 : 2
  P.tod.on = true
  syncUniforms()
  hud.clock()
}
// run the world 1× → 2× → 4× → 8× → 1× (frame() scales its clocks)
const SPEEDS = [1, 2, 4, 8]
function cycleSpeed() {
  state.speed = SPEEDS[(SPEEDS.indexOf(state.speed) + 1) % SPEEDS.length]
  hud.speed()
}
function toggleCam() {
  P.view.camera = P.view.camera === 'game' ? 'low' : 'game'
  onChange('camera')
  panel.refresh()
}
hudEl.addEventListener('click', (e) => {
  const b = e.target.closest('button')
  if (!b) return
  if (b.dataset.act === 'play') togglePlay()
  if (b.dataset.act === 'speed') cycleSpeed()
  if (b.dataset.act === 'sow') { sow.on = !sow.on; hud.swatches() }
  if (b.dataset.act === 'mow') { sow.on = false; P.interact.drag = 'mow'; hud.swatches(); panel.refresh() }
  if (b.dataset.sp) { P.species.sow = b.dataset.sp; sow.on = true; hud.swatches(); panel.refresh() }
})
// the keys that move the camera, held now (keyMove): by where they lie on the keyboard, whatever is printed on them
const MOVES = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE'], held = new Set()
// a shortcut sounds as its button does (M as what is picked from its list)
const keySounds = {
  c: () => uiSound.play('click'), h: () => uiSound.play('click'), ' ': () => uiSound.play(state.paused ? 'off' : 'on'),
  t: () => uiSound.press(playEl), f: () => uiSound.press(speedEl), '`': () => uiSound.press(panel.el.querySelector('.head')),
}
window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return
  if (e.key === 'c' || e.key === 'C') toggleCam()
  if (e.key === 't' || e.key === 'T') togglePlay()
  if ((e.key === 'f' || e.key === 'F') && !e.repeat) cycleSpeed()
  if ((e.key === 'm' || e.key === 'M') && !e.repeat) { uiSound.play('pick'); toggleMap() }
  if (e.key === '`') panel.toggle()
  if (e.key === 'h' || e.key === 'H') document.body.classList.toggle('clean')
  if (e.key === ' ') state.paused = !state.paused
  if (MOVES.includes(e.code) && !e.ctrlKey && !e.metaKey && !e.altKey) held.add(e.code)
  if (!e.repeat) keySounds[e.key.toLowerCase()]?.()
})
window.addEventListener('keyup', (e) => held.delete(e.code), true) // (first of all: the panel keeps to itself what is typed in it)
window.addEventListener('blur', () => held.clear())

// picking: walk the camera ray onto the terrain
const ray = new THREE.Raycaster()
const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
const hitV = new THREE.Vector3()
function pick(cx, cy) {
  const ndc = new THREE.Vector2((cx / window.innerWidth) * 2 - 1, -(cy / window.innerHeight) * 2 + 1)
  ray.setFromCamera(ndc, camera())
  plane.constant = -focusPoint(_f).y
  if (deepSea()) { // (its columns' tops, or its swell, whichever the ray meets first)
    const t = meetsShore(ray.ray.origin, ray.ray.direction, 120)
    return t < 0 ? null : { x: ray.ray.at(t, hitV).x, z: hitV.z }
  }
  if (rocky()) {
    // (its land is steep: the ray is walked down to where it first goes under it; and one of the rocks may stand before that)
    const from = ray.ray.origin, way = ray.ray.direction, b = toLand(from, way)
    const m1 = stones.meets(from, way, b), m2 = canyon.mesh?.visible ? canyon.meets(from, way, m1 ? m1.t : b) : massif.mesh.visible ? massif.meets(from, way, m1 ? m1.t - 0.25 : b) : null, m = m2 ?? m1
    const past = (x, y, z) => (crags.low && (Math.hypot(x, z) > 25 || y < -crags.spec.edge.vale - 2)) || (crags.spec.edge && !crags.low && (y < -1.6 || crags.inland(x, z) < -0.4)) || (!m && crags.spec.canyon && crags.inland(x, z) < -0.6) // (what lies past a headland's rim, or behind a canyon's walls, is out of reach)
    if (m) return past(m.x, m.y, m.z) ? null : { x: m.x, y: m.y, z: m.z, rock: m.rock }
    if (b >= 90) return null
    ray.ray.at(b, hitV)
    return past(hitV.x, hitV.y, hitV.z) ? null : { x: hitV.x, z: hitV.z }
  }
  if (!ray.ray.intersectPlane(plane, hitV)) return null
  for (let i = 0; i < 12; i++) {
    plane.constant = -terrainHeight(hitV.x, hitV.z)
    if (!ray.ray.intersectPlane(plane, hitV)) return null
  }
  const far = hitV.distanceTo(ray.ray.origin)
  // (on the Exotic Dunes one of the rocks may stand before it; elsewhere it only matters where something lies on them)
  const m = world.map === 'exotic' ? forms.meets(ray.ray.origin, ray.ray.direction, far) : stones.loose ? stones.meets(ray.ray.origin, ray.ray.direction, far) : null
  return m ? { x: m.x, y: m.y, z: m.z, rock: m.rock } : far < 120 ? { x: hitV.x, z: hitV.z } : null
}
// The cursor brushing over a rock wakes its crust: light runs out through it from there (touched, in shaders.js), again for
// every hand's breadth it goes on, a few times a second at most
const TOUCH = 3.4 // (s it lasts: the shaders')
const touch = { next: 0, was: null, until: -Infinity }
function brushRock(h) {
  const t = state.time, w = touch.was
  if (w && t >= w.t && t - w.t < TOUCH && (t - w.t < (h.rock === w.rock ? 0.4 : 0.15) || Math.hypot(h.x - w.x, h.y - w.y, h.z - w.z) < 0.12)) return
  const all = U.uTouch.value
  all[touch.next].set(h.x, h.y, h.z, t)
  touch.next = (touch.next + 1) % all.length
  touch.was = { rock: h.rock, x: h.x, y: h.y, z: h.z, t }
  touch.until = t + TOUCH
}
const pointer = { over: false, rock: null, down: false, last: null, x: 0, z: 0, turnX: null, sx: -1, sy: -1, inside: false, moving: 0 }
// What each pass of the mower cut, on a coarse grid of "fully regrown at" times kept beside the GPU's
// mow texture, so clippings fly only where there was standing grass to cut.
const CELL = 0.125
const cutAt = new Map()
const dugAt = new Map() // and in the snow when, by the snowfall's clock: what was cut there comes back only as that fills in
const cellKey = (i, j) => (i + 32768) * 65536 + (j + 32768)
// how far a plant of species id has grown back on a cell since it was last cut (0 the stubble .. 1), as mowHeld has it
function grownAt(key, id) {
  const a = cutAt.get(key), dug = like() === 'snow' ? dugAt.get(key) : undefined
  const back = a === undefined ? 1 : smooth(0, 1, 1 - (a - state.now) / Math.max(regrowS(P, id), 1e-3))
  return dug === undefined ? back : back * smooth(0, P.snow.refill, snow.clock - dug)
}
// What was sown where, on the same grid, beside the GPU's species field: the clippings and the
// mower's regrow time read the species from it. { old, id, at }: old -1 = the field's species.
const sown = new Map()
// Clover's leaves: all 107k trefoil instances cost ~1.6 ms of vertex work even where nothing is clover,
// so only the clumps that can grow it are drawn. Every cell a runner was sown on (with a margin for the
// sowing's soft rim) is kept until Clear; the clumps whose centres fall there (on the wrapping near
// tile, a world spot is its position modulo the tile) are copied into the drawn instances. A clover
// field draws them all.
const runnerCells = new Map()
const tref = { full: null, buckets: null, dirty: true, B: 0.25 }
function indexTrefoils() {
  const g = trefoils.geometry, L = P.lod.nearTile, B = tref.B, n = Math.ceil(L / B)
  tref.full = { clump: g.attributes.aClump.array.slice(), leaf: g.attributes.aLeaf.array.slice(), count: g.instanceCount }
  tref.buckets = new Map()
  const per = 3, cl = tref.full.clump
  for (let c = 0; c < tref.full.count / per; c++) {
    const x = cl[c * per * 4], z = cl[c * per * 4 + 1]
    const k = (Math.floor(x / B) % n) * n + (Math.floor(z / B) % n)
    if (!tref.buckets.has(k)) tref.buckets.set(k, [])
    tref.buckets.get(k).push(c)
  }
  tref.dirty = true
}
function updateTrefoils() {
  tref.dirty = false
  tref.field = P.species.field
  const g = trefoils.geometry, F = tref.full
  if (!F) return
  const ac = g.attributes.aClump, al = g.attributes.aLeaf
  if (SPECIES[SP[P.species.field] ?? SP.fescue].form === 'runner') {
    ac.array.set(F.clump); al.array.set(F.leaf); g.instanceCount = F.count
  } else {
    const L = P.lod.nearTile, B = tref.B, n = Math.ceil(L / B), per = 3, pick = new Set()
    for (const [i, j] of runnerCells.values()) {
      const lx = ((((i + 0.5) * CELL) % L) + L) % L, lz = ((((j + 0.5) * CELL) % L) + L) % L
      const bi = Math.floor(lx / B), bj = Math.floor(lz / B)
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
        const list = tref.buckets.get((((bi + di) % n) + n) % n * n + ((((bj + dj) % n) + n) % n))
        if (list) for (const c of list) pick.add(c)
      }
    }
    let m = 0
    for (const c of pick) {
      ac.array.set(F.clump.subarray(c * per * 4, (c + 1) * per * 4), m * 4)
      al.array.set(F.leaf.subarray(c * per * 4, (c + 1) * per * 4), m * 4)
      m += per
    }
    g.instanceCount = m
  }
  ac.needsUpdate = true
  al.needsUpdate = true
}
function speciesAt(key) {
  const c = sown.get(key), field = SP[P.species.field] ?? SP.fescue
  if (!c) return field
  const cur = state.now > c.at + SOW_CUT + P.species.jitter * 0.5 ? c.id : c.old
  return cur < 0 ? field : cur
}
// how the plants on a cell stand that were sown there. age: how far they have come from seed, x their grow time (1 and over:
// grown, as what was never sown is), share: how many of them are up (none while it is still stubble)
const GROWN = { age: 1, share: 1 }
function seedAt(key) {
  const c = sown.get(key)
  if (!c) return GROWN
  const S = P.species, age = state.now - c.at - SOW_CUT
  return { age: Math.max(0, age - S.jitter * 0.5) / (SPECIES[c.id].growT / S.speed), share: Math.min(1, Math.max(0, age / Math.max(S.jitter, 0.01))) }
}
// (on the Exotic Beach nothing takes in the sea, only on what stands over it at rest, by so much (m); on the other maps: everywhere)
const roots = (map = world.map) => (map === 'ice' ? 0.25 : 0.03) // (over the small floes, which ride the swell and would leave it standing in the air)
const takesRoot = (x, z) => !deepSea() || terrainHeight(x, z) >= roots()
function sowStamp(x, z, R, dx = 0, dz = 0) {
  const S = P.species, id = SP[S.sow]
  if (id === undefined || magmaAt(x, z) < 0) return // (nothing takes on the magma)
  // cut what grows here first: clippings fly from every cell of another species with grass to cut
  mowStamp(x, z, R * 0.8, dx, dz, 1, id)
  if (SPECIES[id].form === 'runner') {
    const m = R + 0.2, a0 = Math.floor((x - m) / CELL), a1 = Math.floor((x + m) / CELL), b0 = Math.floor((z - m) / CELL), b1 = Math.floor((z + m) / CELL)
    for (let i = a0; i <= a1; i++) for (let j = b0; j <= b1; j++) {
      const cx = (i + 0.5) * CELL - x, cz = (j + 0.5) * CELL - z, key = cellKey(i, j)
      if (cx * cx + cz * cz <= m * m && !runnerCells.has(key)) { runnerCells.set(key, [i, j]); tref.dirty = true }
    }
  }
  fields.sowAt(x, z, R, id, state.now, SP[S.field] ?? SP.fescue, SOW_CUT + S.jitter)
  const i0 = Math.floor((x - R) / CELL), i1 = Math.floor((x + R) / CELL)
  const j0 = Math.floor((z - R) / CELL), j1 = Math.floor((z + R) / CELL)
  for (let i = i0; i <= i1; i++) {
    for (let j = j0; j <= j1; j++) {
      const cx = (i + 0.5) * CELL - x, cz = (j + 0.5) * CELL - z
      if (cx * cx + cz * cz > R * R * 0.6) continue
      const key = cellKey(i, j), c = sown.get(key)
      if ((c && c.id === id) || !takesRoot((i + 0.5) * CELL, (j + 0.5) * CELL)) continue
      const cur = speciesAt(key)
      if (cur === id) { sown.delete(key); continue }
      sown.set(key, { old: cur === (SP[S.field] ?? SP.fescue) ? -1 : cur, id, at: state.now })
      handSound.sow(S.sow, CELL * CELL)
    }
  }
}
// ---- the cuttings: what they come off, and what they come down on (clippings.js; what each plant sheds: cut.js) ----
// how high the water stands at (x, z), where the land is g high (the Beach's waves run up the sand and back, the Exotic Beach's over its steps; under g: there is none there)
const levelAt = (x, z, g = terrainHeight(x, z)) => (g < U.uUnder.value ? (crags.cascade && world.map === 'falls' ? crags.cascade.level(x, z) : -100) : world.map === 'beach' ? waterOver(x, z, g) : deepSea() ? seaOver(x, z, g) : marsh.level)
// What lies under (x, z), into o: y how high, on what (on), how tall the grass stands there (h, m), floor the land's
// own height; slope: and how what is there rises (gx, gz)
function underAt(x, z, o, slope) {
  const g = (o.floor = terrainHeight(x, z)), level = levelAt(x, z, g)
  o.h = o.gx = o.gz = 0
  o.y = g
  if (hasWater() && level > g + 0.004) { o.y = level; o.on = ON.WATER }
  else if (magmaAt(x, z) < 0) o.on = ON.MAGMA
  else if ((dusty() && !sown.has(cellKey(Math.floor(x / CELL), Math.floor(z / CELL)))) || (like() === 'snow' && snow.s > 0.05)) o.on = ON.COVER
  else {
    const key = cellKey(Math.floor(x / CELL), Math.floor(z / CELL)), id = speciesAt(key), s = SPECIES[id], low = Math.min(1, U.uMowP.value.x / s.h)
    const seed = seedAt(key), grown = grownAt(key, id) * seed.share * Math.min(1, seed.age)
    o.h = rainy() && g < U.uMarsh.value.z ? 0 : P.blades.height * s.h * (low + (1 - low) * grown) // (the pools' beds are bare)
    o.on = grown > 0.3 && o.h > 0.13 ? ON.GRASS : ON.TURF
  }
  if ((world.map === 'exotic' ? forms : stones).topAt(x, z, o)) { o.on = ON.ROCK; o.h = 0 }
  else if (slope && o.on !== ON.WATER && !deepSea()) [o.gx, o.gz] = landRise(x, z, 0.1) // (the columns' tops are level)
}
// how the water at (x, z) carries what floats on it, into o: x, z (m/s), turn (rad/s), level
function waterAt(x, z, o) {
  o.level = levelAt(x, z)
  if (running()) { current.carry(x, z, o); return }
  const w = U.uWind.value.x * 0.16, d = U.uWindDir.value // (still water: the wind moves it, slowly)
  o.x = o.z = 0
  if (world.map === 'beach') runs(x, z, o) // (and the waves)
  o.x += d.x * w; o.z += d.y * w
  o.turn = 0.2 * Math.sin(x * 1.7 + z * 2.3)
}
// a stroke at (x, z), R to either side, along (dx, dz) at v m/s, as clippings.js wants it
function cutBy(x, z, R, dx, dz, v) {
  const C = P.clip, cam = camera().position, r = U.uRain.value
  const wet = rainy() || like() === 'meadow' ? Math.min(1, 0.6 * r.x + 0.4 * Math.min(1, r.z)) : dusty() ? dampNow() : 0
  return { x, z, R, dx, dz, v, fling: C.fling, size: C.size, settle: C.settle, wet, camX: cam.x, camZ: cam.z, dry: ROW.wither }
}
// and a plant of species id under it (how it stood, back .. age, is each cell's own: mowStamp)
function plantCut(stroke, id) {
  const s = SPECIES[id], B = P.blades
  return { ...stroke, H: B.height * s.h, cut: B.height * U.uMowP.value.x, back: 1, after: 0, age: 1, width: B.width * (s.w ?? 1), stub: U.uStub.value.x * (s.w ?? 1), taper: B.taper * (s.taper ?? 1), heightVar: B.heightVar * (s.hVar ?? 1),
    scale: s.form === 'runner' ? s.w : Math.sqrt(s.h), sunk: 0, row: ROW[s.key], sheds: shedOf(s) }
}
// What stands on the near tile (the stalks' clumps; the wildflowers), by the cell of the cuts' grid it is in: the tile
// is a whole number of cells across, so each cell of the world is one of them. a: its instances, four numbers each, x and z first
const inCells = new WeakMap()
function standing(attr, i, j) {
  const n = Math.round(P.lod.nearTile / CELL), a = attr.array
  let m = inCells.get(attr)
  if (!m) {
    inCells.set(attr, (m = new Map()))
    const w = (v) => ((Math.floor(v / CELL) % n) + n) % n
    for (let c = 0; c < a.length; c += 4) { const key = w(a[c]) * n + w(a[c + 1]); m.has(key) ? m.get(key).push(c) : m.set(key, [c]) }
  }
  return m.get((((i % n) + n) % n) * n + (((j % n) + n) % n)) ?? none_
}
const none_ = []
const frac = (x) => x - Math.floor(x)
// where instance c of a stands, of all the places the tile puts it: the one in cell i, j
const placed = (v, i) => { const L = P.lod.nearTile, m = (i + 0.5) * CELL; return m + ((((v - m + L / 2) % L) + L) % L) - L / 2 }
// what stood in the cell (i, j) over the leaves: a species' seed heads (stalkVert and flowerAt say where), the wildflowers
// (flowerVert), as far as they had come up and opened by now
function shedOwn(i, j, id, o) {
  const s = SPECIES[id], st = s.stalk, share = st ? (s.key === 'fescue' ? P.species.fescueStalks : st.share) : 0
  const e = Math.min(o.age, (s.regrow ?? 0.1) + (1 - (s.regrow ?? 0.1)) * o.back)
  const head = s.form === 'runner' // (clover's, on its stem; none in winter, nor in the desert)
  const up = smooth(0.75, 0.86, e), full = smooth(0.84, head ? 0.97 : 0.93, e) // (its stalk rises first, then its head fills out)
  if (share > 0 && up > 0.3 && built(s) && !(head && (like() === 'snow' || dusty()))) {
    const a = stalks.geometry.attributes.aClump
    for (const c of standing(a, i, j)) {
      const h = a.array[c + 2]
      if (h >= share) continue
      const x = placed(a.array[c], i), z = placed(a.array[c + 1], j), H = P.blades.height * s.h * st.h * (0.88 + 0.24 * frac(h * 17.31 + 0.7)) * up, ripe = smooth(0.92, 1, e)
      const own = head ? { ...o, row: ROW[st.accent], row2: ROW[st.aged], mix: 0.12 + 0.18 * ripe, stem: ROW[s.key], scale: 0.23 * H * (0.4 + 0.6 * full) }
        : { ...o, row2: ROW[st.accent], mix: 0.15 + 0.65 * ripe, stem: ROW[s.key], scale: 0.34 * H * (0.4 + 0.6 * full), bare: full < 0.1 }
      clippings.drop(o.sheds.stalk, x, z, H * (head ? 0.95 : 0.74) - o.sunk, H * (head ? 1 : 0.9) - o.sunk, own)
    }
  }
  if (flowers.visible && s.form !== 'runner' && e > 0.62) {
    const bloom = smooth(0.55, 0.72, e), open = 0.4 + 0.6 * smooth(0.7, 0.9, e), F = P.flowers, a = flowers.geometry.attributes.aFlower, jit = flowers.geometry.attributes.aJit.array
    for (const c of standing(a, i, j)) {
      const x = placed(a.array[c], i), z = placed(a.array[c + 1], j), drift = smooth(0.36, 0.66, tfbm(x * 0.33 + 17, z * 0.33 + 31))
      if (a.array[c + 2] > F.share * (1 - F.patchy * 0.85 + (F.patchy * 2.45) * drift)) continue
      const pick = a.array[c + 3], u = pick < 0.33 ? frac(pick * 3.37 + 0.13) : frac(tfbm(x * 0.21 + 51, z * 0.21 + 7) * 3.1 + tfbm(x * 0.47 + 3, z * 0.47 + 77) * 0.7)
      // (its row, its eye's, how far across it is from its middle (m), how many petals: a daisy's, a forget-me-not's ..)
      const [row, eye, r, petals] = WILD[u < 0.45 ? 0 : u < 0.67 ? 1 : u < 0.82 ? 2 : u < 0.92 ? 4 : 3], H = P.blades.height * s.h * (0.66 + 0.42 * jit[c + 1]) * F.height * bloom
      const own = { ...o, row: ROW[row], row2: ROW[row], mix: 0, scale: r * (0.8 + 0.4 * jit[c]) * F.size * open }
      clippings.drop(petalOff, x, z, H * 0.94, H, { ...own, count: petals })
      clippings.drop(heartOff, x, z, H * 0.94, H, { ...own, row: ROW[eye], row2: ROW[eye] })
    }
  }
}
const WILD = [['cloverWhite', 'petalGold', 0.042, 7], ['petalBlue', 'petalGold', 0.027, 4], ['petalOrange', 'petalOrange', 0.04, 4], ['petalPink', 'cloverWhite', 0.031, 5], ['petalGold', 'petalGold', 0.03, 4]]
// The Marsh's reeds that a stroke passes through (reedVert says where they stand): lengths of their long leaves, and the
// cattails off their stems. They have grown back when the grass there has (end), over the last quickS of it
const reedCut = new Map(), REED_BIN = 0.5
let reedBins = null
function shedReeds(x, z, R, stroke, end) {
  const a = reeds.geometry.attributes.aClump.array, L = 40, n = L / REED_BIN, w = (v) => ((v % n) + n) % n, low = U.uMarsh.value.z, V = reeds.material.uniforms.uReed.value
  if (!reedBins) { reedBins = new Map(); for (let c = 0; c < a.length; c += 4) { const key = w(Math.floor(a[c] / REED_BIN)) * n + w(Math.floor(a[c + 1] / REED_BIN)); reedBins.has(key) ? reedBins.get(key).push(c) : reedBins.set(key, [c]) } }
  for (let i = Math.floor((x - R) / REED_BIN); i <= Math.floor((x + R) / REED_BIN); i++) for (let j = Math.floor((z - R) / REED_BIN); j <= Math.floor((z + R) / REED_BIN); j++) {
    for (const c of reedBins.get(w(i) * n + w(j)) ?? none_) {
      const rx = a[c] + L * Math.round((x - a[c]) / L), rz = a[c + 1] + L * Math.round((z - a[c + 1]) / L)
      if ((rx - x) ** 2 + (rz - z) ** 2 > R * R) continue
      const h = a[c + 2], g = terrainHeight(rx, rz), band = smooth(low - 0.17, low - 0.11, g) * (1 - smooth(low, low + 0.05, g)), cut = frac(h * 7.31) * 0.7 + 0.1
      if (band <= cut) continue
      const bed = smooth(1 - V.z, 1.15 - V.z, noiseD(rx * 0.08 + 3.7, rz * 0.08 + 3.7, _g2) * 0.7 + noiseD(rx * 0.29 + 1.1, rz * 0.29 + 1.1, _g2) * 0.3)
      if (band * bed <= cut) continue
      const key = `${c},${Math.round(rx - a[c])},${Math.round(rz - a[c + 1])}`, back = reedCut.get(key) ?? 0
      reedCut.set(key, end)
      const grown = smooth(0, 1, 1 - (back - state.now) / quickS(P))
      if (grown < 0.08) continue
      const H = V.x * (0.75 + 0.5 * frac(h * 3.7)) * (0.5 + 0.5 * smooth(cut, cut + 0.3, band * bed)), rh = (v) => frac(Math.sin(v * 91.345 + 3.1) * 43758.5453)
      // (what stood over the cut, and no more: it may have been cut a moment ago)
      const from = Math.min(Math.max(1.3 * P.blades.height * U.uMowP.value.x, U.uMarsh.value.y - g + 0.07), 0.8 * H), most = (0.95 * H - from) * grown
      const o = { ...stroke, scale: 1, most, reach: 0.6 + 0.4 * grown, row: ROW.rainreed, count: P.clip.amount * Math.pow(grown, 0.6) }
      handSound.cut('reeds', 0.05 * grown) // (one counts for as much as that many m² of grass)
      clippings.drop(reedOff, rx, rz, from, from + 0.85 * most, o)
      if (grown > 0.85) for (let q = 0; q < 2; q++) if (rh(h * 37 + q * 1.618 + 100) <= V.w * (q ? 0.45 : 1)) clippings.drop(cattailOff, rx, rz, H * 0.77, H * 0.97, { ...o, count: 1, scale: 0.2 * H * (0.5 + 0.5 * smooth(0.85, 1, grown)), row: ROW.wither, row2: ROW.petalOrange, mix: 0.45, tone: -0.32 })
    }
  }
}
const _g2 = [0, 0]
// where the mow field was last stamped in this stroke (null: a new stroke)
let fieldLast = null
let tornAt = null, spatAt = null // and where one last tore the magma's crust, and made it spatter
const magmaAt = (x, z) => (world.map === 'volcano' ? lavaEdgeNow(x, z) : Infinity) // how far outside the Volcano's magma, wherever that has got to (m; less than 0 on it)
let cutUntil = 0 // when the last of what the mower has cut will have grown back
let splashAt = null // where a stroke through water last splashed (null: it comes down into it afresh)
let sandAt = null // and where one last threw up sand
const SLUMPS = 1.5 // for how long after a stroke the ridges it left run down (s)
let washes = -Infinity // until when (the wind's clock) there may be marks on the Beach for its waves to take away
let slumps = null // where they still do: a box (world: x0, z0, x1, z1), and until when
let dye = null, onBrush = 0 // the Exotic Stream: the salt a stroke lets into the river (from, to, how much), and how much of it the brush has on it
let stirKick = null // a tap on the water: where, and how hard it is still pushed down there (m/s)
// one pass of the mower at (x, z) along (dx, dz) at strength k (it fades into the blur)
// sowId: this is the sow brush cutting before it sows (species sowId): no mow mark is left (the stubble
// is the sowing's, in the species field), and cells already growing that species aren't cut
// how the land rises toward +x and +z, over about a brush's width
const landRise = (x, z, e = 0.4) => [(terrainHeight(x + e, z) - terrainHeight(x - e, z)) / (2 * e), (terrainHeight(x, z + e) - terrainHeight(x, z - e)) / (2 * e)]
// how much of the Exotic Dunes' mineral lies at (x, z) now: none where a stroke has raked it aside, till the wind has drawn it back
const raked = new Map() // (by the sand's clock)
// how much of the ground at (x, z) is the Exotic Stream's pink salt
const saltLies = (x, z) => smooth(-0.16, 0.34, saltAt(x, z)[1])
function mineralLies(x, z) {
  const r = raked.get(cellOf(x, z))
  return forms.lies(x, z) * (r === undefined ? 1 : smooth(0.3, 0.9, (sand.clock - r) / P.exotic.refill))
}
function mowStamp(x, z, R, dx, dz, k, sowId = -1) {
  const M = P.mow
  if (like() === 'meadow') fireflies.startle(x, z, R)
  // The slowest plant under the stroke sets when it will all have grown back. Each comes back over the last of that, on its own
  // clock: a quicker one stays cut a while first (a slower one's clock would have started part grown, and it was never cut down)
  const regrowAt = (px, pz) => regrowS(P, speciesAt(cellKey(Math.floor(px / CELL), Math.floor(pz / CELL))))
  let RG = regrowAt(x, z)
  if (sown.size) for (let a = 0; a < 6.28; a += 0.785) RG = Math.max(RG, regrowAt(x + 0.85 * R * Math.cos(a), z + 0.85 * R * Math.sin(a)))
  // in snow the stroke clears it, stamped with the snowfall's clock (a weaker stroke as if a little
  // while ago, so less)
  // (on the Dunes it rakes a groove, stamped with the wind's clock, that the wind fills back in)
  // (and in the Volcano's ash as in sand)
  const desert = dusty(), D = dustP(), stone = deepSea(), icy = world.map === 'ice' && terrainHeight(x, z) > 0.03
  const clk = stone && !icy ? 0 : desert ? sand.clock - (1 - k) * (1 - k) * D.refill : snow.clock - (1 - k) * (1 - k) * P.snow.refill
  const loose = (desert && !stone) || like() === 'snow' // what it cuts through gives way: a hollow, not only a cut (the Exotic Beach's stone doesn't)
  const bank = magmaAt(x, z), molten = bank < 0
  if (sowId < 0 && bank < R) {
    const near = tornAt && Math.hypot(x - tornAt[0], z - tornAt[1]) < R * 2 ? tornAt : [x, z]
    lava.tear(near[0], near[1], x, z, R * 1.1, k)
    // (it spatters: by how far the stroke has come since it last did, as the sand below)
    const far = spatAt ? Math.hypot(x - spatAt[0], z - spatAt[1]) : Infinity, tap = far === Infinity
    if (far > R * 0.28 && bank < 0.1) {
      const hard = k * (tap ? 1 : pointer.down ? Math.min(1.3, 0.35 + 0.25 * Math.hypot(trail.vx, trail.vz)) : 0.8)
      embers.splash(x, z, tap ? 0 : dx, tap ? 0 : dz, R, hard * P.volcano.embers, state.time)
      handSound.touch('magma', hard)
      if (P.volcano.fires > 0) fires.splash(x, z, R)
      spatAt = [x, z]
    }
    tornAt = [x, z]
  }
  if (sowId < 0 && !molten) {
    // the stamps of a stroke are circles 15 cm apart, and their rim scallops a trench's wall; the field
    // is stamped every 4 cm between them, so the wall runs straight (what is cut is the same either way)
    const L = fieldLast, d = L ? Math.hypot(x - L[0], z - L[1]) : Infinity
    // (in sand a bowl, its sides sloping out past the brush; in snow a packed floor with steep sides: rakeStampFrag)
    const rise = loose ? landRise(x, z) : null
    const cut = loose ? (px, pz) => fields.rakeAt(px, pz, R * (desert ? 1.2 : 1.12), R, state.now, RG * k, clk, desert ? D.refill : P.snow.refill, rise[0], rise[1], !desert) : icy ? (px, pz) => fields.rakeAt(px, pz, R * 1.12, R, state.now, RG * k, clk, D.refill, 0, 0, false) : (px, pz) => fields.mowAt(px, pz, R, state.now, dx * k, dz * k, RG * k, clk)
    if (d < R) for (let s = 0.04; s < d; s += 0.04) cut(L[0] + ((x - L[0]) * s) / d, L[1] + ((z - L[1]) * s) / d)
    cut(x, z)
    if (world.map === 'beach' && rise) washes = sand.clock + P.beach.refill // (till the wind has filled it: the tide or a storm may yet come this far. washAway)
    fieldLast = [x, z]
    cutUntil = Math.max(cutUntil, state.now + RG * k)
    digR = Math.max(digR, RG)
  }
  if (icy && sowId < 0) sand.cutAt = sand.clock
  if (sowId < 0 && loose && !molten) {
    if (desert) sand.cutAt = sand.clock
    else snow.cutAt = snow.clock
    const a = R * 2.2 + 0.3, b = slumps?.box ?? [Infinity, Infinity, -Infinity, -Infinity]
    slumps = { box: [Math.min(b[0], x - a), Math.min(b[1], z - a), Math.max(b[2], x + a), Math.max(b[3], z + a)], until: state.time + SLUMPS }
  }
  const until = state.now + (sowId < 0 ? RG * k : SOW_CUT), after = smooth(0, 1, 1 - k)
  // what lies about there already is chopped as it is swept up again, and what is cut now comes off it
  const swift = pointer.down ? Math.min(6, Math.hypot(trail.vx, trail.vz)) : 2.2 // (m/s)
  if (dx || dz) clippings.stir(x, z, R, dx * swift, dz * swift, k * P.clip.stir, k > 0.3)
  const stroke = cutBy(x, z, R, dx, dz, swift), plants = new Map()
  // under snow only the tufts standing through it have tops to lose; on the Dunes only the low ground's
  // grass (roughly: where it can grow against the threshold the shaders use)
  const above = 1 - 0.85 * smooth(0.2, 0.9, snow.s), th = 0.85 - 0.6 * D.grass
  const i0 = Math.floor((x - R) / CELL), i1 = Math.floor((x + R) / CELL)
  const j0 = Math.floor((z - R) / CELL), j1 = Math.floor((z + R) / CELL)
  for (let i = i0; i <= i1; i++) {
    for (let j = j0; j <= j1; j++) {
      const cx = (i + 0.5) * CELL - x, cz = (j + 0.5) * CELL - z
      if (cx * cx + cz * cz > R * R) continue
      // how what grows here stood: how far it had grown back since it was last cut, how far it had come from seed
      const key = cellKey(i, j), id = speciesAt(key), last = cutAt.get(key) ?? -Infinity, back = grownAt(key, id), seed = seedAt(key)
      const has = desert ? (sown.has(key) ? 1 : smooth(th - 0.12, th + 0.12, 0.8 * vegAt((i + 0.5) * CELL, (j + 0.5) * CELL))) : rainy()
        ? smooth(U.uMarsh.value.z - 0.03, U.uMarsh.value.z + 0.06, terrainHeight((i + 0.5) * CELL, (j + 0.5) * CELL)) // the pools' beds are bare
        : above
      if (sowId >= 0 ? id === sowId : last >= until) continue
      cutAt.set(key, Math.max(last, until))
      if (sowId < 0 && like() === 'snow') dugAt.set(key, Math.max(dugAt.get(key) ?? -Infinity, clk))
      // the grass cut here flies off from this very cell, as tall as it stood
      if (back - after <= 0.02 || has * seed.share < 0.02) continue
      handSound.cut(SPECIES[id].key, has * seed.share * Math.min(1, seed.age) * (back - after) * CELL * CELL, sowId >= 0)
      if (P.clip.amount <= 0) continue
      let o = plants.get(id)
      if (!o) plants.set(id, (o = plantCut(stroke, id)))
      o.back = back
      o.after = after
      o.age = seed.age
      o.tone = (1 - back) * M.lift // (what was cut a while ago is still a little lighter)
      o.sunk = desert ? (sown.has(key) ? 0.03 : U.uSandK.value.y) : like() === 'snow' ? 0.45 * o.H * smooth(0.2, 0.8, snow.s) : 0
      clippings.shed(o.sheds.plant, (i + 0.5) * CELL, (j + 0.5) * CELL, CELL, has * seed.share * P.clip.amount, o)
      if (k > 0.5 && has > 0.5) shedOwn(i, j, id, o)
    }
  }
  if (rainy() && reeds.visible && k > 0.5 && sowId < 0) shedReeds(x, z, R, stroke, until)
  // the snow or the sand it cuts through splashes (sandsplash.js): the sand not where the rain stands, and lower and in
  // crumbs where it has wetted it; the snow by how much of it lies there
  const land = terrainHeight(x, z), level = levelAt(x, z, land), depth = hasWater() ? level - land : -1
  const spray = stone && !icy ? 0 : desert ? D.spray : loose ? P.snow.spray * smooth(0.05, 0.5, snow.s) : 0
  if (sowId < 0 && spray > 0 && !molten) {
    // (by how far it has come since it last did, as the water's splash below)
    const far = sandAt ? Math.hypot(x - sandAt[0], z - sandAt[1]) : Infinity, tap = far === Infinity
    if (far > R * 0.28) {
      const hard = tap ? 1 : pointer.down ? Math.min(1.2, 0.35 + 0.22 * Math.hypot(trail.vx, trail.vz)) : 0.9
      const n = spray * k * (1 - (hasWater() ? smooth(-0.03, 0.02, depth) : 0)) * (tap ? 1 : Math.min(1, 0.4 + 0.6 * hard))
      // (ash is too fine to fly as grains: it billows (embers.js))
      if (n > 0.02 && world.map === 'volcano') embers.puff(x, z, R, tap ? 0 : dx, tap ? 0 : dz, hard, n, state.time)
      else if (n > 0.02 && (world.map === 'exotic' || world.map === 'pink')) {
        const lies = world.map === 'pink' ? saltLies : mineralLies
        // (sand where it lies bare; the mineral in its own colours, and its finest rises as a haze that hangs and drifts off)
        sandSplash.emit(x, z, R, tap ? 0 : dx, tap ? 0 : dz, hard, n, 0, state.time, lies)
        embers.puff(x, z, R, tap ? 0 : dx, tap ? 0 : dz, hard, 0.7 * n, state.time, lies)
      } else if (n > 0.02) sandSplash[desert && !icy ? 'emit' : 'emitSnow'](x, z, R, tap ? 0 : dx, tap ? 0 : dz, hard, n, desert ? Math.max(dampNow(), washedAt(x, z, land)) : 0, state.time)
      handSound.touch(world.map === 'volcano' ? 'ash' : desert && !icy ? 'sand' : 'snow', hard * Math.min(1, n))
      sandAt = [x, z]
    }
  }
  if (world.map === 'exotic' && sowId < 0) for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
    if (((i + 0.5) * CELL - x) ** 2 + ((j + 0.5) * CELL - z) ** 2 <= R * R) raked.set(cellKey(i, j), clk)
  }
  // by the Exotic Stream's river a stroke lets salt into it: a little out of the bank, and more if it has come through the pink
  if (world.map === 'pink' && sowId < 0) {
    onBrush += (saltLies(x, z) - onBrush) * (saltLies(x, z) > onBrush ? 0.6 : 0.05)
    const share = P.pink.bleed * k * (0.2 + 0.65 * onBrush) * (1 - smooth(0.2, 0.75, saltAt(x, z)[0]))
    if (share > 0.004) dye = dye ? { ...dye, bx: x, bz: z, k: Math.min(1.2, dye.k + share) } : { ax: x, az: z, bx: x, bz: z, k: share }
  }
  // a stroke through water splashes (splash.js), more where it is deeper (up to 10 cm) and the faster it is drawn; by
  // how far it has come since it last did, so holding still in it does nothing; a tap throws up a crown
  // (on the Dunes by a stroke's own groove too: raked by a pool's edge, it lets the water in)
  const wet = desert && sowId < 0 && depth > -1 ? depth + D.groove * poolFill() : depth
  if (wet > 0.005 && P.marsh.spray > 0) {
    const far = splashAt ? Math.hypot(x - splashAt[0], z - splashAt[1]) : Infinity, tap = far === Infinity
    if (far > R * 0.28) {
      const hard = pointer.down ? Math.min(1.15, 0.6 + 0.2 * Math.hypot(trail.vx, trail.vz)) : 0.9, w = P.marsh.spray * k * smooth(0.005, 0.1, wet)
      const n = Math.floor((tap ? 13 : 3.2 * hard) * w + Math.random())
      if (n) splash.emit(x, z, R, tap ? 0 : dx, tap ? 0 : dz, hard, n, state.time, Math.max(level, land - D.groove), stone)
      handSound.touch(tap ? 'splash' : 'water', hard * Math.min(1, w))
      if (tap) stirKick = { x, z, k: 0.17 * w } // (and rings run out from it: stepWave)
      splashAt = [x, z]
    }
  } else splashAt = null
  if (cutAt.size > 200000) for (const [key, a] of cutAt) if (a < state.now) cutAt.delete(key)
  if (dugAt.size > 200000) for (const [key, a] of dugAt) if (a < snow.clock - P.snow.refill) dugAt.delete(key)
}
const brushR = (tool) => (tool === 'sow' ? P.species.radius : tool === 'mow' ? P.mow.radius : P.mow.radius * 1.6)
// (a stroke ends, or begins afresh)
function liftStroke() { pointer.last = null; fieldLast = splashAt = sandAt = tornAt = spatAt = null }
// A stroke over a rock, from a to b: what lies loose on it (stones.js: lying) comes off, and flies as the ground's does (mowStamp), down over the rock
const onRocks = (x, z) => { const o = { y: terrainHeight(x, z) }; stones.topAt(x, z, o); return o.y }
function brushStone(a, b, R) {
  const k = reachAt(b.x, b.z, b.y), dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz)
  if (k < 0.01) return
  const far = sandAt ? Math.hypot(b.x - sandAt[0], b.z - sandAt[1]) : Infinity, tap = far === Infinity
  if (far > R * 0.28) {
    const hard = tap ? 1 : Math.min(1.2, 0.35 + 0.22 * Math.hypot(trail.vx, trail.vz)), ash = world.map === 'volcano', dust = dusty()
    const n = (dust ? dustP().spray : P.snow.spray) * k * smooth(0.12, 0.7, stones.lying.depthAt(b.x, b.z) / stones.loose.deep) * (tap ? 0.7 : Math.min(1, 0.4 + 0.6 * hard)) * (dust ? 0.5 : 1)
    const to = tap || len < 1e-4 ? [0, 0] : [dx / len, dz / len]
    if (n > 0.02) {
      if (ash) embers.puff(b.x, b.z, R, ...to, hard, n, state.time, null, onRocks)
      else if (dust) sandSplash.emit(b.x, b.z, R, ...to, 0.6 * hard, n, dampNow(), state.time, null, onRocks)
      else sandSplash.emitSnow(b.x, b.z, R, ...to, 0.8 * hard, n, 0, state.time, onRocks)
      handSound.touch(ash ? 'ash' : dust ? 'sand' : 'snow', hard * Math.min(1, 1.3 * n))
    }
    sandAt = [b.x, b.z]
  }
  stones.lying.brush(a, b, R, k)
}
// a stroke of the left-drag tool from the last point to h
function strokeTo(h) {
  const last = pointer.last || h
  // (the ground's stops at a rock: what lies behind that is out of its reach)
  if (h.rock) {
    fieldLast = splashAt = tornAt = spatAt = null
    if (stones.loose) brushStone(last.rock ? last : { x: last.x, y: terrainHeight(last.x, last.z), z: last.z }, h, P.mow.radius)
    pointer.last = h
    return
  }
  const from = last.rock ? h : last
  const dx = h.x - from.x, dz = h.z - from.z
  const len = Math.hypot(dx, dz), came = Math.hypot(h.x - last.x, h.z - last.z)
  const n = Math.max(1, Math.ceil(len / (P.mow.radius * 0.3)))
  const dir = came > 1e-4 ? [(h.x - last.x) / came, (h.z - last.z) / came] : [0, 0]
  const tool = sowing() ? 'sow' : P.interact.drag
  const R = brushR(tool)
  for (let i = 1; i <= n; i++) {
    const x = from.x + (dx * i) / n, z = from.z + (dz * i) / n
    const k = reachAt(x, z) // the brush weakens as it moves into the blur
    if (k < 0.01) continue
    if (tool === 'mow') mowStamp(x, z, R, dir[0], dir[1], k)
    else if (tool === 'sow') sowStamp(x, z, R * Math.sqrt(k), dir[0], dir[1])
    else fields.paintAt(x, z, R, (tool === 'lighten' ? 0.012 : -0.012) * k)
  }
  // (and what lies on a rock's foot where it passes that)
  if (tool === 'mow' && stones.loose) stones.lying.brush({ x: last.x, y: last.rock ? last.y : terrainHeight(last.x, last.z), z: last.z }, { x: h.x, y: terrainHeight(h.x, h.z), z: h.z }, R, reachAt(h.x, h.z))
  if (tool !== 'mow' && tool !== 'sow') fields.bakePaint(P, [Math.min(from.x, h.x) - R, Math.min(from.z, h.z) - R, Math.max(from.x, h.x) + R, Math.max(from.z, h.z) + R])
  pointer.last = h
}
// left button: mow; right button: turn the game camera (the low camera's OrbitControls turn it there).
// Read from e.buttons on every event, so pressing one button while holding the other works too.
function onPointer(e) {
  pointer.sx = e.clientX
  pointer.sy = e.clientY
  pointer.inside = true
  const h = pick(e.clientX, e.clientY)
  pointer.over = !!h
  if (h) { pointer.x = h.x; pointer.z = h.z }
  pointer.rock = h?.rock ?? null
  const left = (e.buttons & 1) !== 0, right = (e.buttons & 2) !== 0
  if (left && !pointer.down) {
    pointer.down = true; liftStroke()
    if (h && reachAt(h.x, h.z) > 0.1) handSound.press(sowing() ? 'sow' : P.interact.drag, P.species.sow)
  }
  if (!left && pointer.down) { pointer.down = false; liftStroke() }
  if (pointer.down && h) strokeTo(h)
  if (h?.rock && !right) brushRock(h)
  document.body.classList.toggle('turning', right)
  if (right && P.view.camera === 'game') {
    // drag right and the ground in front swings right with the cursor; one screen height = 300°
    if (pointer.turnX !== null) G.goal.yaw += ((e.clientX - pointer.turnX) / window.innerHeight) * 300
    pointer.turnX = e.clientX
  } else pointer.turnX = null
}
canvas.addEventListener('contextmenu', (e) => e.preventDefault())
canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); onPointer(e) })
canvas.addEventListener('pointermove', onPointer)
canvas.addEventListener('pointerup', onPointer)
canvas.addEventListener('pointercancel', () => { pointer.down = false; pointer.last = null; pointer.turnX = null; document.body.classList.remove('turning') })
canvas.addEventListener('pointerleave', () => { pointer.over = false; pointer.inside = false })
canvas.addEventListener('wheel', (e) => {
  if (P.view.camera !== 'game') return
  e.preventDefault()
  G.goal.dist *= Math.exp(e.deltaY * 0.0012)
  clampGoal()
}, { passive: false })
// W A S D move the focus over the ground, the way the camera looks, so many times as far a second as the camera is off (so it goes
// as fast over the screen at every zoom); Q / E turn round it (degrees a second)
const GO = 0.7, TURN = 70
function keyMove(dt) {
  if (P.view.camera !== 'game' || !held.size) return
  const on = (k) => (held.has(k) ? 1 : 0), g = G.goal
  g.yaw += (on('KeyE') - on('KeyQ')) * TURN * dt
  const right = on('KeyD') - on('KeyA'), ahead = on('KeyW') - on('KeyS')
  if (!right && !ahead) return
  const k = (GO * G.cur.dist * dt) / Math.hypot(right, ahead), s = Math.sin(G.cur.yaw * D2R), c = Math.cos(G.cur.yaw * D2R)
  g.x += (right * c + ahead * s) * k
  g.z += (right * s - ahead * c) * k
  clampGoal()
}

// When the camera moves (turning, zooming) the ground slides under a still cursor. Find what the cursor
// is over now, so the brush ring stays under it and a held mow or sow keeps working along the way; and
// lift the cursor's push while the view moves, since the ground sweeping past isn't the hand moving
// through the grass (it read as a fast flick and dragged a parting wave across the field). The push
// comes back softly once the view settles.
const camWas = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), set: false }
function followCursor(dt) {
  const c = camera()
  c.updateMatrixWorld()
  const moved = camWas.set ? c.position.distanceTo(camWas.pos) + c.quaternion.angleTo(camWas.quat) * 6 : 0
  camWas.pos.copy(c.position)
  camWas.quat.copy(c.quaternion)
  camWas.set = true
  // how much the view is moving: 1 while it turns or zooms, easing to 0 over ~0.3 s once it settles
  const now = moved / Math.max(dt, 1e-3) > 0.15 || pointer.turnX !== null ? 1 : 0
  pointer.moving = now ? 1 : Math.max(0, pointer.moving - dt / 0.3)
  if (!moved || !pointer.inside) return
  const h = pick(pointer.sx, pointer.sy)
  pointer.over = !!h
  if (h) { pointer.x = h.x; pointer.z = h.z }
  pointer.rock = h?.rock ?? null
  if (pointer.down && h) strokeTo(h)
}
// the cursor's push: its path since last frame, its speed and direction, then one spring step
const trail = { has: false, x: 0, z: 0, vx: 0, vz: 0 }
function stepPush(dt) {
  const k = state.cursorK * state.reach
  let ax = pointer.x, az = pointer.z
  if (trail.has && Math.hypot(pointer.x - trail.x, pointer.z - trail.z) < 2) { ax = trail.x; az = trail.z }
  trail.has = pointer.over && pointer.moving === 0 // no sweep or speed from the view moving
  const s = Math.min(1, dt * 12), idt = 1 / Math.max(dt, 1e-3)
  trail.vx += ((pointer.x - ax) * idt - trail.vx) * s
  trail.vz += ((pointer.z - az) * idt - trail.vz) * s
  trail.x = pointer.x
  trail.z = pointer.z
  const speed = Math.hypot(trail.vx, trail.vz)
  if (trail.has && !pointer.down && speed > 0.7) clippings.stir(pointer.x, pointer.z, 0.28, trail.vx, trail.vz, 0.55 * k * P.clip.stir)
  const Pp = P.push
  fields.stepPush(_f.x, _f.z, dt, {
    ax, az, bx: pointer.x, bz: pointer.z,
    radius: Pp.radius, strength: k, sweep: Pp.sweep * Math.min(1, speed / 2.5),
    vx: speed > 1e-3 ? trail.vx / speed : 0, vz: speed > 1e-3 ? trail.vz / speed : 0,
  }, Pp)
  U.uPush.value = fields.pushTex()
  // on the Marsh the cursor stirs the water as it parts the grass: moving over it, it leaves rings and a
  // wake; dragging through it with the mower or seed, a deeper one
  if (hasWater()) {
    const M = P.marsh, push = k * M.stir * Math.min(speed, 3) * 0.12 * (pointer.down ? 2.5 : 1)
    // (on the Stream its current carries them off downstream)
    // (a tap pushes it down where it struck, for a tenth of a second or so)
    const tap = stirKick && stirKick.k > 0.01 ? stirKick : null
    if (tap) tap.k *= Math.exp(-dt * 14)
    const letIn = dt > 0 ? dye : null
    if (dt > 0) dye = null
    fields.stepWave(_f.x, _f.z, dt, tap ? { dye: letIn, ax: tap.x, az: tap.z, bx: tap.x, bz: tap.z, radius: 0.15, push: M.stir * tap.k * 2.5 }
      : { dye: letIn, ax, az, bx: pointer.x, bz: pointer.z, radius: 0.09 + 0.07 * (pointer.down ? 1 : 0), push: trail.has || pointer.down ? push : 0 },
      { speed: 0.6, damping: 2.5, level: marsh.level, pull: 40, dug: U.uDug.value, flow: running() ? streamFlow() : 0 }) // (damped well, so its rings die out before they fill a pool with chop)
    // (and it beats the Exotic Beach's to foam)
    if (deepSea()) churn = (trail.has || pointer.down) && speed > 0.15 ? { ax, az, bx: pointer.x, bz: pointer.z, r: pointer.down ? 0.34 : 0.2, k: k * M.stir * Math.min(speed, 3) * (pointer.down ? 3.2 : 0.9) } : null
    WAVEU.uWave.value = fields.waveTex()
    WATERU.uWaveK2.value.set(M.wake, M.wake * 0.9, fields.W.wave.texel, 0)
  }
}

// ---- godrays ----------------------------------------------------------------------------------
// Each beam slot runs its own cycle (period x 0.8-1.2). At the start of a cycle it lands on a spot of
// light grass near the focus; for the first `life` of the cycle it eases in, holds with a slow flicker
// (thin cloud passing) and eases out, then waits for its next cycle.
const hash = (a, b) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x) }
const PROBE = 64
const probeRT = new THREE.WebGLRenderTarget(PROBE, PROBE, { type: THREE.FloatType, depthBuffer: false })
const probeBuf = new Float32Array(PROBE * PROBE * 4)
const probeMat = mat(S.bakeVert, S.rayProbeFrag, { depthTest: false, depthWrite: false }, { uProbeRect: { value: new THREE.Vector4() } })
const slots = Array.from({ length: 6 }, () => ({ cycle: NaN, x: 0, y: 0, z: 0, r: 1 }))
// the canopy tone on a grid around the focus: draws the probe for the focus now (it is left bound)
function drawProbe() {
  const half = P.rays.spread + 1
  probeMat.uniforms.uProbeRect.value.set(_f.x - half, _f.z - half, half * 2, half * 2)
  pass(probeMat, probeRT)
  return [_f.x - half, _f.z - half, half]
}
// Read between frames, so none waits on it: half a second before a beam lands on a new spot (or while one waits
// for its first) the probe is drawn and copied into a buffer behind a fence (probeStart), and taken a few frames
// later, once the GPU has got there (probeTake). Reading it at once held that frame for all those in flight.
// probeAt: the grid of the last read taken ([x0, z0, half]: its corner, and half its width), null until one is in
const gl2 = renderer.getContext()
// (a buffer of its own each time: written twice, Chrome gives up the copy that makes the read quick)
const probeIO = { pbo: null, sync: null, rect: null, started: -Infinity }
let probeAt = null
// (both after the frame's last draw, the take first: Chrome then hands the read over from a copy of its own,
// where with the fence in mid-frame most of them still waited)
function probeTake() {
  const io = probeIO
  if (!io.sync || gl2.getSyncParameter(io.sync, gl2.SYNC_STATUS) !== gl2.SIGNALED) return
  gl2.bindBuffer(gl2.PIXEL_PACK_BUFFER, io.pbo)
  gl2.getBufferSubData(gl2.PIXEL_PACK_BUFFER, 0, probeBuf)
  gl2.bindBuffer(gl2.PIXEL_PACK_BUFFER, null)
  gl2.deleteBuffer(io.pbo)
  gl2.deleteSync(io.sync)
  io.sync = null
  probeAt = io.rect
}
// world seconds until the next beam lands on a new spot; 0 while one waits for a spot
function nextLanding(t) {
  const R = P.rays
  let soon = Infinity
  for (let i = 0; i < Math.min(6, R.count); i++) {
    const per = R.period * (0.8 + 0.4 * hash(i, 1)), u = t / per + hash(i, 2), cyc = Math.floor(u)
    if (cyc !== slots[i].cycle && (u - cyc) / R.life < 1) return 0
    soon = Math.min(soon, (cyc + 1 - u) * per)
  }
  return soon
}
function probeStart() {
  const io = probeIO, now = performance.now()
  if (io.sync || P.rays.count <= 0 || now - io.started < 500 || (state.paused && probeAt)) return
  if (nextLanding(state.time) / Math.max(state.speed, 0.01) > 0.5) return
  io.started = now
  const prev = renderer.getRenderTarget()
  io.rect = drawProbe()
  renderer.state.bindFramebuffer(gl2.FRAMEBUFFER, renderer.properties.get(probeRT).__webglFramebuffer)
  io.pbo = gl2.createBuffer()
  gl2.bindBuffer(gl2.PIXEL_PACK_BUFFER, io.pbo)
  gl2.bufferData(gl2.PIXEL_PACK_BUFFER, probeBuf.byteLength, gl2.STREAM_READ)
  gl2.readPixels(0, 0, PROBE, PROBE, gl2.RGBA, gl2.FLOAT, 0)
  gl2.bindBuffer(gl2.PIXEL_PACK_BUFFER, null)
  io.sync = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0)
  gl2.flush()
  renderer.setRenderTarget(prev)
}
// for tuning (window.__paint.rays.probe): the probe for the focus now, read back at once
function probeNow() {
  const prev = renderer.getRenderTarget(), rect = drawProbe()
  renderer.readRenderTargetPixels(probeRT, 0, 0, PROBE, PROBE, probeBuf)
  renderer.setRenderTarget(prev)
  probeAt = rect
}
// a spot on light grass: cells weighted by how far their lasting tone reaches into ramp step `step` and up
// (the ramp runs 0..1 over its 8 colours), in sun now, away from the other beams and from the camera.
// No light grass in reach: the lightest there is. Read from the last probe taken, on its own grid; false while
// there is none yet
function pickSpot(i, k) {
  if (!probeAt) return false
  const [x0, z0, half] = probeAt
  const R = P.rays, cell = (half * 2) / PROBE
  const lo = (R.step - 0.5) / 7, hi = (R.step + 0.5) / 7
  const cam = U.uCamPos.value, sun = U.uSunDir.value
  const others = slots.filter((o, j) => j !== i && j < R.count && U.uRayS.value[j] > 0)
  const w = new Float32Array(PROBE * PROBE)
  let sum = 0, best = -1, bestTone = -Infinity
  for (let c = 0; c < PROBE * PROBE; c++) {
    const x = x0 + ((c % PROBE) + 0.5) * cell, z = z0 + (Math.floor(c / PROBE) + 0.5) * cell
    if (Math.hypot(x - _f.x, z - _f.z) > R.spread) continue
    if (rocky() && crags.spec.edge && crags.inland(x, z) < 1) continue // (nor over a drop)
    if (others.some((o) => Math.hypot(o.x - x, o.z - z) < 2.5)) continue
    const tone = probeBuf[c * 4 + 2], lit = probeBuf[c * 4 + 1]
    if (lit < 0.9) continue // not under cloud shade
    // not where the beam's axis would pass by the camera (it would read as a wash, not a shaft)
    const cy = topY(x, z)
    const wx = cam.x - x, wy = cam.y - cy, wz = cam.z - z, ws = wx * sun.x + wy * sun.y + wz * sun.z
    if (wx * wx + wy * wy + wz * wz - ws * ws < 16) continue
    const t = Math.min(1, Math.max(0, (tone - lo) / (hi - lo)))
    w[c] = t * t * (3 - 2 * t)
    sum += w[c]
    if (tone > bestTone) { bestTone = tone; best = c }
  }
  let pick = best
  if (sum > 1e-3) {
    let u = hash(k, 3) * sum
    for (let c = 0; c < w.length; c++) { u -= w[c]; if (u <= 0 && w[c] > 0) { pick = c; break } }
  }
  const s = slots[i]
  if (pick < 0) { s.x = _f.x; s.z = _f.z } else {
    s.x = x0 + ((pick % PROBE) + hash(k, 6)) * cell
    s.z = z0 + (Math.floor(pick / PROBE) + hash(k, 7)) * cell
  }
  s.y = topY(s.x, s.z)
  s.r = R.radius * (0.7 + 0.6 * hash(k, 5))
  return true
}
function updateRays(t) {
  const R = P.rays
  U.uRayTime.value = t
  for (let i = 0; i < 6; i++) {
    if (i >= R.count) { U.uRayS.value[i] = 0; slots[i].cycle = NaN; continue }
    const per = R.period * (0.8 + 0.4 * hash(i, 1))
    const u = t / per + hash(i, 2)
    const cyc = Math.floor(u), x = (u - cyc) / R.life
    if (x >= 1) { U.uRayS.value[i] = 0; continue }
    // (until there is a probe to pick from, the beam waits)
    if (cyc !== slots[i].cycle) { if (!pickSpot(i, i * 101 + cyc)) { U.uRayS.value[i] = 0; continue } slots[i].cycle = cyc }
    const ease = (e) => e * e * (3 - 2 * e)
    const env = ease(Math.min(1, x / 0.3)) * (1 - ease(Math.max(0, (x - 0.55) / 0.45)))
    const flicker = 0.85 + 0.15 * Math.sin(t * 0.37 + i * 2.1) * Math.sin(t * 0.23 + i * 5.7)
    const s = slots[i]
    U.uRayA.value[i].set(s.x, s.y, s.z, s.r)
    U.uRayS.value[i] = env * flicker
  }
}

// ---- loop ----------------------------------------------------------------------------------
const perf = { last: performance.now(), acc: 0, frames: 0, fps: 0 }
// the GPU the browser actually renders on, shown in the HUD: on a laptop with two GPUs, Windows may run
// the browser on the integrated one (Settings → Display → Graphics), which costs several times the frame time
const gpuName = (() => {
  const gl = renderer.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info')
  const r = (e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : '').replace(/\((TM|R)\)/g, '')
  const m = /ANGLE \([^,]*, ([^(]*?)\s*(\(0x|Direct3D|,)/.exec(r)
  return (m ? m[1] : r).replace(/\s+Graphics$/, '').trim()
})()
const woods = { sun: new THREE.Vector3(), trees: 0, mountains: 0 }
// the Dunes' tussocks, for the shadows they throw on the sand (fields.bakeDyn): how tall they stand, the mower's
// clock (one that is cut throws none), and what is sown, which stands in their place and throws its own
const stand = { at: 0, h: 0, cut: [0, 0], sown: [0, 0, 0], species: spTable.tex }
function tussocks() {
  stand.at = U.uSandK.value.x
  stand.h = P.blades.height * 0.8 // (marram, less the sand it stands in)
  stand.cut[0] = state.now
  stand.cut[1] = state.now < cutUntil ? U.uMowP.value.y : 0
  stand.sown[0] = SOW_CUT + P.species.jitter * 0.5
  stand.sown[1] = P.blades.height / stand.h
  stand.sown[2] = sown.size ? 1 : 0
  stand.bergs = world.map === 'ice'
  return stand
}
function frameUniforms() {
  const cam = camera()
  focusPoint(_f)
  // (the game's camera keeps inside what is seen from the middle (roam), and the windows and the ground's grid reach as far as that: they
  // stay there, so nothing is baked again as it moves, and what was mown at the other end is not lost)
  const mid = bounded() ? MIDDLE : _f
  fields.follow(mid.x, mid.z)
  U.uMow.value = fields.mowTex()
  U.uSpField.value = fields.spTex()
  const t = fields.W.terrain.texel * 4 // the low camera's ground grid follows its focus in whole terrain texels
  U.uGroundOrigin.value.set(Math.round(mid.x / t) * t, Math.round(mid.z / t) * t)
  U.uGroundR.value = bounded() ? mapRadius() : GROUND_R
  updateZones()
  U.uCamPos.value.copy(cam.position)
  U.uAim.value.set(G.cur.x, G.y - (rocky() && crags.spec.focus || 0) * (1 - offMiddle(G.cur.x, G.cur.z)), G.cur.z)
  cam.updateMatrixWorld()
  viewLight(cam)
  RAYU.uInvProj.value.copy(cam.projectionMatrixInverse)
  RAYU.uCamWorld.value.copy(cam.matrixWorld)
  U.uTime.value = state.time
  U.uNow.value = state.now
  // the cursor parts the grass, and shows the brush while dragging; both ease out into the blur
  if (pointer.over) state.reach = reachAt(pointer.x, pointer.z)
  const k = state.cursorK * state.reach
  stepPush(state.dt)
  // while sowing the ring shows where it will land before the drag starts
  const tool = sowing() ? 'sow' : P.interact.drag
  U.uBrush.value.set(pointer.x, pointer.z, brushR(tool), pointer.rock ? 0 : pointer.down ? k * 0.45 : tool === 'sow' ? k * 0.3 : 0)
  // the clouds' clock: the wind's, plus the drift every hour of the day that has passed (played or
  // dragged; wrapped so midnight is no jump)
  if (P.tod.on) {
    let dh = P.tod.hour - day.lastHour
    dh -= Math.round(dh / 24) * 24
    day.cloud += dh * P.clouds.perHour
  }
  day.lastHour = P.tod.hour
  woods.sun.copy(U.uSunDir.value)
  woods.trees = snow.w * P.snow.trees * snow.wx.woods
  woods.mountains = snow.w * P.snow.mountains * snow.wx.woods
  // the Dunes: a clear sky; the dunes' shadows on each other, the mesa's and the tall dunes' beyond
  const desert = like() === 'desert', exo = world.map === 'exotic', salt = world.map === 'pink', coast = world.map === 'beach', deep = deepSea(), dry = dusty(), craggy = rocky()
  // (none of them on the Rocky Dunes: its own rocks and dunes stand there)
  woods.dunes = desert && !craggy ? P.sand.dunes : 0
  woods.mesa = desert && !craggy ? P.sand.mesa : 0
  woods.range = desert && !craggy ? P.sand.range : 0
  woods.clouds = !desert && !exo && !salt
  woods.wall = exo ? P.exotic.wall : 0
  // leaf shade overhead on the Meadow; the other maps keep their open sky (clouds, or none on the Dunes)
  fields.bakeDyn(P, state.time, U.uWindDir.value, state.time + day.cloud, woods.trees + woods.mountains > 0 || desert || exo || salt ? woods : null, U.uSunDir.value, like() === 'meadow', U.uKey.value.x, dry ? tussocks() : null)
  // snowflakes in a box around the focus
  const fu = flakes.material.uniforms
  // they move by the distance the wind has carried them and they have fallen, summed at this frame's
  // speeds (last frame's here, set below), so a change of weather changes their pace, not their place
  const fdt = Math.max(0, Math.min(0.25, state.time - fu.uFlakeT.value))
  fu.uTravel.value.x += fdt * fu.uGrain.value.z
  fu.uTravel.value.y += fdt * fu.uFlake.value.z
  fu.uFlakeT.value = state.time
  const onSand = (desert || coast || deep) && sand.wx.rain > 0.01
  if (onSand) {
    // rain on the dunes: as on the Marsh (below), as hard as it falls (its splashes off the bare sand)
    const x = sand.wx, R = Math.min(1, x.rain)
    fu.uFlake2.value.set(_f.x, _f.y, _f.z, Math.min(1, P.marsh.drops * x.rain / 1.2 / RAIN_DROPS))
    fu.uFlake.value.set(RAIN_BOX, 7, 4 + 4.5 * R, 0)
    fu.uGrain.value.set(3, 0, 0.6 + 1.5 * x.wind, Math.min(1, P.marsh.splashes / (FLAKES_MAX - RAIN_DROPS)))
    fu.uSplash.value.set(Math.min(x.rain * 0.8, 0.95), R, 0, RAIN_DROPS)
    U.uDrop.value.set(fu.uSplash.value.x, R, state.time, PIT_TILE) // (each leaves its mark in the sand)
  } else if (desert || exo || salt || coast) {
    // flying sand: grains hopping low (higher and faster in a stronger wind), in a storm much of it dust
    // carried high; each drawn as a short dash along its flight (on the Exotic Dunes, of the mineral; on the Beach there is none)
    const x = sand.wx
    const n = P.sand.grains * (exo ? P.exotic.glitter : salt ? P.pink.grains : 1) * x.grains * BLOWN_MORE * (1 - dampNow()) / (FLAKES_MAX * 0.5) // half of them hop, half fly as dust
    fu.uFlake2.value.set(_f.x, _f.y, _f.z, Math.min(1, n * x.lift))
    fu.uFlake.value.set(BLOWN_BOX, 6, 0, 0.011 * (1 + 0.5 * x.lift))
    fu.uGrain.value.set(1, 0.12 + 0.1 * x.wind, 1.2 + 2 * x.wind, Math.min(1, n * (1 - x.lift)))
    fu.uStreak.value = 2.5
    if (exo || salt) { fu.uFlake.value.w = 0.0036; fu.uStreak.value = 1.6 }
    fu.uPale.value = salt ? 0.3 : 0 // (as dark as the ground's own pink they were specks on the pale banks)
  } else if (like() === 'snow' || world.map === 'ice') {
    // snow carried as the sand is: small flakes borne along by the wind (faster, and falling faster, in a
    // blizzard), drifting down as they go, and snow lifted off the surface skimming low; each a short dash
    // along its flight
    const x = world.map === 'ice' ? sand.wx : snow.wx
    const fall = x.fall, skim = x.skim
    // 65% of them fall, 35% skim
    fu.uFlake2.value.set(_f.x, _f.y, _f.z, Math.min(1, P.snow.flakes * BLOWN_MORE * fall / (FLAKES_MAX * 0.65)))
    fu.uFlake.value.set(BLOWN_BOX, 4.5, 0.5 * (1 + 0.8 * x.haze), 0.012 * (1 + 0.3 * x.haze))
    fu.uGrain.value.set(2, 0.08 + 0.06 * x.wind, 0.5 + 1.6 * x.wind, Math.min(1, P.snow.flakes * BLOWN_MORE * skim / (FLAKES_MAX * 0.35)))
    fu.uStreak.value = 2.2
  } else if (rainy() || meadow.wx.rain > 0.005) {
    // rain: streaks falling fast in a box around the focus (faster, longer and slanting more in heavier
    // rain and wind; drizzle's small drops fall slower), and droplets splashing up where they land: where
    // the water's drop rings start, as many as they (more in heavier rain), off the grass tops on land
    const x = rainy() ? marsh.wx : meadow.wx, R = Math.min(1, x.rain)
    fu.uFlake2.value.set(_f.x, _f.y, _f.z, Math.min(1, P.marsh.drops * x.rain / 1.2 / RAIN_DROPS))
    fu.uFlake.value.set(RAIN_BOX, 7, 4 + 4.5 * R, 0)
    fu.uGrain.value.set(3, 0, 0.6 + 1.5 * x.wind, x.rain > 0.005 ? Math.min(1, P.marsh.splashes / (FLAKES_MAX - RAIN_DROPS)) : 0)
    fu.uSplash.value.set(Math.min(x.rain * 0.8, 0.95), R, P.blades.height * 0.85, RAIN_DROPS)
  } else {
    fu.uGrain.value.set(0, 0, 0, 0)
    fu.uFlake2.value.w = 0
  }
  if (!onSand) U.uDrop.value.x = 0
  // the Volcano's falling ash
  ashes.visible = world.map === 'volcano' && P.volcano.ashfall * sand.wx.ash > 0.002
  if (ashes.visible) {
    const x = sand.wx, au = ashes.material.uniforms
    au.uFall.value.w = Math.min(1, (P.volcano.ashfall * x.ash * 5200 * BLOWN_MORE) / FLAKES_MAX)
    au.uFallAt.value.set(_f.x, _f.y, _f.z, state.time)
    au.uFallen.value.x += fdt * (0.1 + 0.55 * U.uWind.value.x)
    au.uFallen.value.y += fdt * 0.36
  }
  flakes.visible = fu.uFlake2.value.w + fu.uGrain.value.w > 0.001
  rain.visible = flakes.visible && (rainy() || like() === 'meadow' || onSand)
  // the water's plants: reeds in beds along its edge (fewer along the Stream's banks), lily pads on the
  // Marsh's pools; the lilies' flowers close in the rain and at night. (Rocks: below)
  reeds.visible = reedy() // (nothing but the dune grass grows at the Dunes' puddles, nor by the Exotic Stream but its own)
  lilies.visible = world.map === 'marsh' && P.marsh.pads > 0 // (off for now: P.marsh.pads is 0)
  if (hasWater() || desert) {
    const M = P.marsh, ru = reeds.material.uniforms, lu = lilies.material.uniforms
    ru.uReedTile.value.x = lu.uLilyTile.value.x = _f.x
    ru.uReedTile.value.y = lu.uLilyTile.value.y = _f.z
    ru.uReed.value.set(M.reedHeight, 0.034, M.reeds * (world.map === 'stream' ? 0.45 : 1), M.cattails)
    U.uMarsh.value.w = M.pebbles
    U.uBedK.value.set(like() === 'stream' ? 1 : 0, M.algae, 0, 0)
    U.uLook.value = M.look === 'painted' ? 1 : 0
    if (rainy()) bed.build(U.uLook.value > 0.5) // (once each: the other look's when it is first chosen)
    // (the Dunes' puddles are too shallow and still for much of the light patterns: a soft trace of them)
    const thin = desert ? 0.2 : 1
    WATERU.uClear.value.set(M.caustics * (salt ? 0.3 : coast ? 0.5 : world.map === 'ice' ? 0.15 : deep ? 0.8 : thin), M.patches * (salt ? 0.75 : coast ? 0.7 : thin), 0, M.broken) // (over the Exotic Stream's smooth sand the light's web would be a scribble)
    // (the Dunes' rain puddles gather little foam)
    WATERU.uReflK.value.set(1, desert || salt || coast || deep ? 0 : M.foam, P.sky.glade * (desert ? 0.25 : coast ? 0.55 : world.map === 'ice' ? 0.3 : deep ? 0.8 : 1), sky.night)
    U.uEdgeK.value.set(M.edge * (desert ? 0.3 : 1), M.wetBank, desert ? 1 : 0, M.lap)
    U.uTurf.value.set(M.margin, M.under, M.moss, 0)
    WATERU.uFlow.value.set(running() ? 1 : 0, streamFlow(), salt ? 0 : P.stream.riffles, salt ? 0 : P.stream.foam) // (the Exotic Stream runs smooth: it has no rocks)
    // the current's clock: its speed summed over the time that passes, so what it carries moves on
    // smoothly as the speed changes (time × speed would jump it all at every change, by as much as the
    // time is long)
    flowClock.t += (state.time - flowClock.at) * streamFlow()
    flowClock.at = state.time
    WATERU.uFlowT.value = flowClock.t
    const open = marsh.wx.sun * smooth(-0.02, 0.2, sky.sun.y)
    lu.uLily.value.set(M.padSize, M.pads, M.lilies, open)
  }
  if (rain.visible) flakes.visible = false
  // the rocks round the pools, along the Stream, about the Volcano's magma and in the Beach's surf (none in the dunes)
  const strewn = STREWN[world.map] ? world.map : '', flow = like() === 'stream' && P.stream.riffles ? streamFlow() : 0
  if (rocks.lay(strewn, { stream: P.stream.rocks, volcano: P.volcano.rocks, beach: P.beach.boulders }[strewn] ?? P.marsh.stones, marsh.lowest) && strewn) {
    if (rocks.list.length) { stones.open(rocks.kit, rocks.list, { wet: true }); stones.wear(rockLook(strewn, ROW)) }
    else stones.leave()
  }
  let redraw = strewn && rocks.list.length > 0 && stones.update({
    sun: U.uSunDir.value, strength: U.uKey.value.x, clear: 0.2 + 0.8 * clearNow(), level: world.map === 'volcano' ? land.lava : marsh.level, wetTop: coast ? 0.05 + 1.1 * surf.H : null, by: flow.toFixed(2),
  })
  palms.update(coast ? P.beach.palms : 0, camera())
  PALMU.uPalmK.value.w = coast ? sand.wx.sun : 1
  if (exo) forms.update(U.uSunDir.value, U.uKey.value.x, P.view.camera === 'game' ? camera() : null)
  if (craggy) {
    const lies = (cover) => 0.62 + 0.38 * Math.min(1.3, cover)
    stones.coat('snow', lies(snow.cover), lies(weatherOf(P.snow.weather).cover))
    redraw = stones.update({ sun: U.uSunDir.value, strength: U.uKey.value.x, clear: 0.2 + 0.8 * clearNow(), cam: P.view.camera === 'game' ? camera() : null, level: hasWater() ? marsh.level : null, by: flow.toFixed(2) })
  }
  {
    const deep = craggy ? crags.spec.edge?.vale ?? 0 : 0, x = rainy() ? marsh.wx : snow.wx
    if (deep) valley.update(deep, { fair: Math.exp(-(2.2 * x.haze + 1.5 * (x.fall ?? 0))), drift: state.time * (0.25 + 0.35 * U.uWind.value.x), sun: U.uSunDir.value })
    else valley.update(0)
  }
  U.uTouchN.value = exo && state.time < touch.until ? U.uTouch.value.length : 0
  // what floats down the Stream, carried on round its rocks (flow.js; afresh on arriving)
  const floating = running()
  splash.mesh.material.uniforms.uSplashT.value = state.time
  splash.update(state.time)
  plumes.update(state.time)
  embers.update(state.time)
  {
    const flying = (dry || like() === 'snow') && sandSplash.active(state.time), over = hasWater() || rain.visible
    sandSplash.mesh.visible = flying && !over
    sandOver.visible = flying && over
  }
  if (floating) current.update(state.time, bounded() ? 0 : _f.x, marsh.level, streamFlow(), salt ? BARE : P.stream, craggy ? (x0, x1) => crags.breaks.filter((o) => o.x > x0 && o.x < x1) : rocks.along)
  else if (current.state.on) current.off()
  floats.visible = floating && current.count > 0
  if (redraw && flow > 0) rocks.wakes(stones, marsh.level, craggy ? crags.breaks : undefined) // (once the current has said how it runs past them)
  if (bushes.mesh.visible) bushes.update(0.2 + 0.8 * clearNow())
  if (world.map === 'falls') U.uLight2.value.w = G.cur.dist * (1 - 0.4 * gorgeAir.haze) + 3 - 1.4 * gorgeAir.haze // (from the middle of the view on, however far off one stands)
  if (falls.on) drift.update(state.time, Math.min(1, marsh.wx.rain))
  if (falls.on) falls.update(state.time, { rain: Math.min(1, marsh.wx.rain), sun: U.uSunDir.value, bow: (sky.night ? 0 : 1) * U.uKey.value.x * smooth(0.6, 1, marsh.wx.sun), eye: cam.position, wind: U.uWind.value.x / DEFAULTS.wind.strength })
  // heat haze over the far sand, in calm air with the sun high
  // (and in the hot air over the Volcano's magma, at every hour)
  compMat.uniforms.uShimmer.value.set(desert ? P.sand.shimmer * sand.wx.shimmer * smooth(0.45, 0.7, sky.sun.y) : world.map === 'volcano' ? 1.5 * P.volcano.shimmer * sand.wx.shimmer : 0, state.time, 0, 0)
  // the sun glinting in the water's highlights (where the water pass marks them: compositeFrag's sunStars)
  // (the lens sees the Exotic Beach's sea, not what lies at the bottom of it)
  if (deep) {
    const e = cam.matrixWorld.elements, tan = Math.tan((cam.fov * D2R) / 2)
    DOF.uSeaP.value.set(-e[1] * tan * cam.aspect, -e[5] * tan, e[9], cam.position.y - sea.level)
  } else DOF.uSeaP.value.w = 0
  compMat.uniforms.uStars.value.set(hasWater() && like() !== 'desert' && world.map !== 'beach' && !deepSea() ? P.marsh.sparkle : 0, state.time, 0, 0) // (none at the Dunes' puddles, nor on the Beach's sea: the foam is its white)
  drawGrassShade()
  drawCast()
  drawBergs()
  updateRays(state.time) // after the cloud bake: new beams pick their spot from this frame's light
  stepFireflies()
  AIRU.uAir2.value.set(_f.y, state.time * P.air.drift, P.air.banks, P.air.sky)
  AIRU.uAirF.value = Math.max(1, cam.position.distanceTo(_f))
}
function render() {
  if (tref.dirty || tref.field !== P.species.field) updateTrefoils()
  trefoils.visible = trefoils.geometry.instanceCount > 0
  frameUniforms()
  // the low camera serves the reference-match views, which have no depth of field
  const blur = blurOn()
  compMat.uniforms.uOn.value = blur ? 1 : 0
  compMat.uniforms.uDebug.value = P.dof.debug ? 1 : 0
  renderer.setRenderTarget(sceneRT)
  renderer.clear()
  renderer.render(scene, camera())
  // on the Marsh the water goes over the scene, and the blur and the finish read that
  // (the rain is drawn in the water pass, so it runs while it rains on dry sand too)
  const water = hasWater() || rain.visible
  if (water) {
    const cam = camera()
    WATERU.uViewProj.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
    if (hasWater()) renderReflection(cam, U.uMarsh.value.y)
    pass(like() === 'meadow' ? showerMat : waterNow(world.map), waterRT)
    if (world.map === 'beach' && U.uSurf2.value.y > 0) {
      renderer.autoClear = false
      pass(bankMat, waterRT)
      renderer.autoClear = true
    }
    if (floats.visible) {
      renderer.setRenderTarget(waterRT)
      renderer.autoClear = false
      renderer.render(floatScene, cam)
      renderer.autoClear = true
    }
    if (falls.on) {
      renderer.setRenderTarget(waterRT)
      renderer.autoClear = false
      renderer.render(falls.scene, cam)
      renderer.autoClear = true
    }
    if (rain.visible || splash.mesh.visible || plumes.mesh.visible || sandOver.visible) {
      const coast = world.map === 'beach' || deepSea()
      if (coast) {
        behindRT.setSize(Math.ceil(waterRT.width / 4), Math.ceil(waterRT.height / 4))
        pass(behindMat, behindRT)
      }
      rain.material.uniforms.uScene.value = splash.mesh.material.uniforms.uScene.value = (coast ? behindRT : sceneRT).texture
      renderer.setRenderTarget(waterRT)
      renderer.autoClear = false
      renderer.render(rainScene, cam)
      renderer.autoClear = true
    }
  }
  const src = water ? waterRT.texture : sceneRT.texture
  cocMat.uniforms.uScene.value = src
  compMat.uniforms.uScene.value = src
  const glow = P.grade.bloom > 0
  if (AIRU.uAir.value.x > 0) { pass(airNow(), airRT[0]); pass(world.map === 'exotic' ? airBlurMistMat : airBlurMat, airRT[1]) }
  if (blur || P.dof.debug || glow) pass(cocMat, halfRT)
  if (blur || P.dof.debug) pass(world.map === 'exotic' ? gatherMistMat : gatherMat, blurRT)
  if (world.map === 'exotic' || world.map === 'beach' || rocky()) {
    const exo = world.map === 'exotic'
    thinRT.setSize(sceneRT.width, sceneRT.height)
    thinBlurRT.setSize(halfRT.width, halfRT.height)
    if (exo) for (const rt of thinAirRT) rt.setSize(airRT[0].width, airRT[0].height)
    const some = exo ? forms.front(thinRT) : rocky() ? stones.front(thinRT) : palms.front(thinRT, camera())
    compMistMat.uniforms.uThinOn.value = some ? (world.map === 'mesa' ? 2 : 1) : 0
    if (some && blur) pass(thinBlurMat, thinBlurRT)
    if (some && exo && AIRU.uAir.value.x > 0) { pass(thinAirMat, thinAirRT[0]); pass(thinAirBlurMat, thinAirRT[1]) }
  } else if (thinRT.width > 1) for (const rt of [thinRT, thinBlurRT, ...thinAirRT]) rt.setSize(1, 1)
  if (glow) bloom()
  pass(compNow(), null)
}
// the glow: threshold the half-res scene into a quarter, blur it there, then again at an eighth (wider)
function bloom() {
  const h = halfRT.texture.image
  brightMat.uniforms.uTexel.value.set(1 / h.width, 1 / h.height)
  pass(brightNow(), bloomRT[0])
  const blurTo = (src, dst, dx, dy) => {
    blurMat.uniforms.uSrc.value = src.texture
    blurMat.uniforms.uDir.value.set(dx / src.texture.image.width, dy / src.texture.image.height)
    pass(blurMat, dst)
  }
  blurTo(bloomRT[0], bloomRT[1], 1, 0)
  blurTo(bloomRT[1], bloomRT[0], 0, 1)
  blurTo(bloomRT[0], bloomRT[2], 1.5, 0)
  blurTo(bloomRT[2], bloomRT[3], 0, 1.5)
  blurTo(bloomRT[3], bloomRT[2], 1.5, 0)
  blurTo(bloomRT[2], bloomRT[3], 0, 1.5)
  GRADEU.uBloom2.value = bloomRT[3].texture
}
// the cursor's strength: in when it is over the grass and the view is still, out quickly when the
// view moves, back in gently
function easeCursor(dt) {
  const goal = pointer.over ? 1 - pointer.moving : 0
  state.cursorK += (goal - state.cursorK) * Math.min(1, dt * (goal < state.cursorK ? 14 : 6))
}
// Frame pacing. When the GPU can't hold a fast display's every refresh (a 240 Hz laptop screen and
// ~6-8 ms frames), frames land 1, 2 or 3 refreshes apart at random, and anything moving judders. In
// auto, after a couple of seconds of watching, it draws on every n-th refresh instead, stepping n up
// until frames fit, so they come evenly spaced (120 fps on a 240 Hz screen here).
// If frames still run late (a bigger window, more grass) it steps to the next n. *frame pacing* in
// View: auto, every refresh, 60 or 30 fps.
const pace = { raw: [], drawn: [], prevRaw: 0, every: 1, vsync: 16.7, from: 0 }
function paceFrame(now) {
  const raw = now - pace.prevRaw
  pace.prevRaw = now
  if (raw > 0.5 && raw < 100) { pace.raw.push(raw); if (pace.raw.length > 90) pace.raw.shift() }
  if (pace.raw.length >= 30) { const s = pace.raw.slice().sort((a, b) => a - b); pace.vsync = s[Math.floor(s.length * 0.1)] }
  const mode = P.view.pacing
  const want = mode === '60' ? 1000 / 60 : mode === '30' ? 1000 / 30 : mode === 'auto' ? pace.every * pace.vsync : 0
  return !(want > pace.vsync * 1.2 && now - perf.last < want - pace.vsync * 0.5) // draw on this refresh?
}
function paceCheck(now, iv) {
  if (P.view.pacing !== 'auto' || pace.vsync > 12.5) return // a 60 Hz screen: missing a refresh is 30 fps, not worth it
  if (!pace.from) pace.from = now + 2000 // let loading hitches pass
  if (now < pace.from) return
  pace.drawn.push(iv)
  if (pace.drawn.length < 120) return
  const late = pace.drawn.filter((x) => x > pace.every * pace.vsync * 1.4).length / pace.drawn.length
  pace.drawn.length = 0
  if (late < 0.1) return
  // one step at a time: frames drawn back to back queue up on the GPU and run later than they would
  // evenly spaced, so the unpaced intervals overstate what is needed
  pace.every = Math.min(pace.every + 1, Math.floor(34 / pace.vsync))
}
function paceReset() { pace.every = 1; pace.drawn.length = 0; pace.from = 0 }
function frame(now) {
  requestAnimationFrame(frame)
  if (!paceFrame(now)) return
  paceCheck(now, now - perf.last)
  const dt = Math.min(0.05, (now - perf.last) / 1000)
  perf.last = now
  // the world runs at the chosen speed (1×, 2×, 4×, 8×): wind, clouds, godrays, regrowth, growth, the day
  // and the clippings. The camera, the cursor and its push (state.dt) and the frame pacing stay real-time.
  const worldDt = dt * state.speed
  if (!state.paused) state.time += worldDt
  state.now += worldDt
  state.dt = dt
  if (P.tod.on && P.tod.speed > 0) {
    P.tod.hour = (P.tod.hour + (worldDt * P.tod.speed) / 60) % 24
    if (Math.abs(P.tod.hour - day.applied) > 0.004) { syncUniforms(); hud.clock() }
  }
  // (a script driving the weather frame by frame with __paint.step() sets state.held, so the loop leaves it)
  if (!state.held) {
    stepSnow(worldDt)
    stepSand(worldDt)
    stepMarsh(worldDt)
    stepMeadow(worldDt)
  }
  const wd = U.uWind.value.x * 0.9 // (as the weather has it: a sandstorm carries them off)
  clippings.update(worldDt, state.now, U.uWindDir.value.x * wd, U.uWindDir.value.y * wd)
  keyMove(dt)
  if (P.view.camera === 'low') controls.update()
  else placeGame(dt)
  followCursor(dt)
  easeCursor(dt)
  render()
  drawCurrent()
  probeTake()
  probeStart()
  hear(dt)
  if (asked.size) readyAsked()
  perf.acc += dt
  perf.frames++
  if (perf.acc > 0.5) {
    perf.fps = perf.frames / perf.acc
    statsEl.textContent = `${perf.fps.toFixed(0)} fps${pace.every > 1 && P.view.pacing === 'auto' ? ' (even pacing)' : ''} · ${((near.geometry.instanceCount + far.geometry.instanceCount) / 1000).toFixed(0)}k blades · ${renderer.domElement.width}×${renderer.domElement.height}${gpuName ? ' · ' + gpuName : ''}`
    perf.acc = 0
    perf.frames = 0
  }
}

// value-sorted ramp and value shares of a list of [r, g, b] (0..255) pixels
function toneStats(arr) {
  const lum = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b
  const hex = (c) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')
  const hsv = ([r, g, b]) => {
    r /= 255; g /= 255; b /= 255
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn
    let h = 0
    if (d > 0) { h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; if (h < 0) h += 360 }
    return [h, mx ? d / mx : 0, mx]
  }
  const s = arr.slice().sort((a, b) => lum(a) - lum(b))
  const ramp = []
  for (let k = 0; k < 8; k++) {
    const a = Math.floor((k * s.length) / 8), b = Math.floor(((k + 1) * s.length) / 8), acc = [0, 0, 0]
    for (let i = a; i < b; i++) for (let c = 0; c < 3; c++) acc[c] += s[i][c]
    ramp.push(hex(acc.map((v) => v / Math.max(1, b - a))))
  }
  const band = (q) => {
    const sub = s.slice(Math.floor((q - 0.08) * s.length), Math.floor((q + 0.08) * s.length)).map(hsv)
    const m = (i) => sub.reduce((a, b) => a + b[i], 0) / Math.max(1, sub.length)
    return `${m(0).toFixed(0)}/${m(1).toFixed(2)}/${m(2).toFixed(2)}`
  }
  const share = (f) => +(arr.filter(f).length / arr.length).toFixed(3)
  return { ramp, bright: share((p) => hsv(p)[2] > 0.75), dark: share((p) => hsv(p)[2] < 0.35), bands: [band(0.1), band(0.5), band(0.9)] }
}

// ---- what is heard (sound.js) --------------------------------------------------------------------
const sound = createSound(SOUNDS, P.sound), ambience = createAmbience(sound), handSound = createHandSounds(sound), uiSound = createUiSounds(sound)
sound.prepare((name) => name.startsWith('ui/') || name === `cut/${P.species.field}`) // (what the first click may be on)
// from which side (x, z) is heard: by where it is on the screen (SIDE: as far as that goes)
const SIDE = 0.6, _side = new THREE.Vector3()
const panAt = (x, z) => SIDE * _side.set(x, 0, z).project(camera()).x
// how things stand, for the place's own sounds (ambience.js): the weather as it is just now, easing over
function listen() {
  const dust = dusty(), x = dust ? sand.wx : rainy() ? marsh.wx : like() === 'snow' ? snow.wx : meadow.wx, hot = world.map === 'volcano', lit = LAVAU.uFireL.value.reduce((s, f) => s + f.x + f.y + f.z + f.w, 0)
  return {
    map: world.map === 'falls' ? 'falls' : like(), gorge: world.map === 'falls' ? 0.9 : 0, hour: P.tod.on ? P.tod.hour : 12, wind: U.uWind.value.x / DEFAULTS.wind.strength, rain: x.rain ?? 0, snow: x.fall ?? 0,
    drift: dust ? x.drift : 0, grains: dust ? x.grains : 0, ash: hot ? x.ash : 0, embers: hot ? P.volcano.embers * x.embers : 0, heat: hot ? x.heat : 0,
    flow: hot ? P.volcano.flow * x.flow : running() ? streamFlow() : 0, fire: hot ? Math.min(1, lit) : 0,
    surf: world.map === 'beach' || deepSea() ? Math.min(1, sand.wx.surf * dustP().surf) : 0,
  }
}
// what the cursor moves through: how high the grass stands there (m), and whether that is water
const under = {}
function brushed(x, z) {
  underAt(x, z, under)
  if (under.on !== ON.COVER) return under.h
  // (out of the snow or the sand stands only some of it)
  const key = cellOf(x, z), id = speciesAt(key), th = 0.85 - 0.6 * dustP().grass
  return P.blades.height * SPECIES[id].h * grownAt(key, id) * (dusty() ? smooth(th - 0.12, th + 0.12, 0.8 * vegAt(x, z)) : 1 - 0.85 * smooth(0.2, 0.9, snow.s))
}
function hear(dt) {
  ambience.update(dt, listen())
  const speed = state.cursorK * state.reach * Math.hypot(trail.vx, trail.vz), grass = speed > 0.2 && pointer.over ? brushed(pointer.x, pointer.z) : 0
  handSound.update(dt, { speed, pan: SIDE * Math.max(-1, Math.min(1, (pointer.sx / window.innerWidth) * 2 - 1)), grass, water: speed > 0.2 && under.on === ON.WATER })
  sound.update(dt, music.playing && !music.wait)
}

// ---- go ----------------------------------------------------------------------------------------
const music = createMusic(SONGS, P.music, createBanner(hudEl))
const panel = createPanel(P, onChange, music, { clear: () => clearField(), cam: () => toggleCam(), map: () => world.map, like: () => like(), grass: () => (world.field === null ? null : { here: MAPS[world.map].field, elsewhere: world.field }) })
if (params.has('clean')) document.body.classList.add('clean')
resize()
const first = MAP_ORDER.includes(params.get('map')) ? params.get('map') : 'meadow'
if (first === 'meadow') compileAhead('meadow') // (another map's setMap does it)
onChange('all')
setGame()
if (params.get('map') === 'dunes') setMap('desert')
if (first !== 'meadow') setMap(first)
if (params.get('view')) setView(params.get('view'))
else if (params.get('cam') === 'low') { P.view.camera = 'low'; onChange('camera') }
requestAnimationFrame(frame)

// for the scripts in scripts/: deterministic frames, views, strokes, timing
window.__paint = {
  P, U, G, state, renderer, fields, cliff, massif, canyon, crags, falls, drift, pools, lowGround, topRT, shadeRT, castRT, casters, drawCast, sky, sync: syncUniforms, SKYU, dome, VIEWS, scene, near, far, stalks, sceneRT, clippings, splash, plumes, pointer, SP, pace, trefoils, flowers, fireflies, AIRU, GRADEU, snow, sand, marsh, meadow, flakes, rain, reeds, lilies, rocks, palms, forms, stones, exotic, mineralAt: mineralLies, saltAt, surf, washAt, waterOver, beachAt, basalt, sea, setSea, swellAt, planAt, fish, lie: { streamC, streamDC, streamHW, terrainHeight, vegAt }, lava, embers, fires, ashes, waterMat, waterRT, world, camera, current, floats, drawCurrent, music, sound, ambience, handSound, listen,
  setMap,
  sand, // (the weather's clock, and what it has laid: the Dunes' and their like)
  advance(dt) { stepSand(dt) }, // (its weather goes on by dt s, with nothing drawn)
  clear: clearField,
  // the map's weather by key; settle: jump the cover and the look straight to it
  weather(key, settle = false) {
    if (settle) stones.lying.now()
    if (rainy()) {
      const c = rainOf(key)
      P.marsh.weather = c.key
      if (settle) {
        for (const k in DRY) marsh.wx[k] = c[k]
        marsh.share = c.level
        marsh.level = U.uMarsh.value.y = levelFor(c.level)
        marsh.applied = ''
        syncUniforms()
      }
      hud.map()
      return
    }
    if (world.map === 'volcano') {
      const c = smokeOf(key)
      P.volcano.weather = c.key
      if (settle) { for (const k in STILL) sand.wx[k] = c[k]; sand.applied = ''; settleLava(); stepLava(0); syncUniforms() }
      hud.map()
      return
    }
    if (world.map === 'exotic') {
      const c = shimmerOf(key)
      P.exotic.weather = c.key
      if (settle) { for (const k in FAIR) sand.wx[k] = c[k]; sand.applied = ''; syncUniforms() }
      hud.map()
      return
    }
    if (world.map === 'pink') {
      const c = brineOf(key)
      P.pink.weather = c.key
      if (settle) { for (const k in FAIR) sand.wx[k] = c[k]; sand.applied = ''; syncUniforms() }
      hud.map()
      return
    }
    if (world.map === 'beach') {
      const c = surfOf(key)
      P.beach.weather = c.key
      if (settle) { for (const k in SWELL) sand.wx[k] = c[k]; sand.applied = ''; stepSea(); settleDamp(); syncUniforms() }
      hud.map()
      return
    }
    if (deepSea()) {
      const c = world.map === 'ice' ? frozeOf(key) : surfOf(key)
      dustP().weather = c.key
      if (settle) { for (const k in dustKeys()) sand.wx[k] = c[k]; sand.applied = ''; washed = false; stepDeep(); settleDamp(); syncUniforms() }
      hud.map()
      return
    }
    if (like() === 'desert') {
      const c = dustOf(key)
      P.sand.weather = c.key
      if (settle) { for (const k in CALM) sand.wx[k] = c[k]; sand.applied = ''; settlePools(); settleDamp(); syncUniforms() }
      hud.map()
      return
    }
    if (like() === 'meadow') {
      const c = showerOf(key)
      P.meadow.weather = c.key
      if (settle) { for (const k in DRY) meadow.wx[k] = c[k]; meadow.applied = wxKey(meadow.wx); syncUniforms() }
      hud.map()
      return
    }
    P.snow.weather = weatherOf(key).key
    if (settle && like() === 'snow') {
      const c = weatherOf(key)
      setCover(c.cover)
      for (const k in NEUTRAL) snow.wx[k] = c[k]
      snow.applied.key = ''
      snowUniforms(); syncUniforms()
    }
    hud.map()
  },
  // set the Snowfield's cover directly (0.58 patchy .. 1 blanket .. 1.35 deep)
  coverTo(c) { stones.lying.now(); setCover(c); snow.applied.key = ''; snowUniforms(); syncUniforms() },
  // sow species `key` along a path of [x, z] points (as a sowing drag does)
  sow(key, points, radius = P.species.radius) {
    P.species.sow = key
    let last = null
    for (const [x, z] of points) {
      if (!last) sowStamp(x, z, radius)
      else {
        const dx = x - last[0], dz = z - last[1], n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / (radius * 0.3)))
        const len = Math.hypot(dx, dz) || 1
        for (let i = 1; i <= n; i++) sowStamp(last[0] + (dx * i) / n, last[1] + (dz * i) / n, radius, dx / len, dz / len)
      }
      last = [x, z]
    }
  },
  // godray spots and the canopy tone probe they are picked from (r tone, g cloud light), for tuning
  rays: { slots, probe() { probeNow(); return { size: PROBE, half: probeAt[2], data: probeBuf } } },
  apply: (next) => panel.apply(merged(next)),
  setView,
  setGame,
  setCamera: (c) => (c === 'game' ? setGame() : (P.view.camera = 'low', onChange('camera'))),
  reachAt,
  mapRadius,
  // render one frame at a fixed animation time (for stills and A/B)
  frameAt(t, now = state.now) { state.time = t; state.now = now; render() },
  // advance n frames of dt as the loop does (clippings, the cursor's spring), then draw
  step(n = 1, dt = 1 / 60) {
    for (let i = 0; i < n; i++) {
      state.time += dt; state.now += dt; state.dt = dt
      stepSnow(dt)
      stepSand(dt)
      stepMarsh(dt)
      stepMeadow(dt)
      clippings.update(dt, state.now, U.uWindDir.value.x * U.uWind.value.x * 0.9, U.uWindDir.value.y * U.uWind.value.x * 0.9)
      keyMove(dt)
      if (P.view.camera === 'game') placeGame(dt)
      followCursor(dt)
      easeCursor(dt)
      render()
      probeTake()
      probeStart()
    }
  },
  mow(points, radius = P.mow.radius) {
    let last = null
    fieldLast = null
    for (const [x, z] of points) {
      if (last) {
        const dx = x - last[0], dz = z - last[1], len = Math.hypot(dx, dz)
        const n = Math.max(1, Math.ceil(len / (radius * 0.3)))
        for (let i = 1; i <= n; i++) {
          const px = last[0] + (dx * i) / n, pz = last[1] + (dz * i) / n, k = reachAt(px, pz)
          if (k > 0.01) mowStamp(px, pz, radius, dx / len, dz / len, k)
        }
      }
      last = [x, z]
    }
  },
  // hue/value histogram of the grass in a screen box (fractions), same bins and mask as match.py
  measure(box) {
    const gl = renderer.getContext()
    const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight
    const x0 = Math.floor(box[0] * W), x1 = Math.floor(box[2] * W)
    const y0 = Math.floor((1 - box[3]) * H), y1 = Math.floor((1 - box[1]) * H)
    const w = x1 - x0, h = y1 - y0
    const px = new Uint8Array(w * h * 4)
    gl.readPixels(x0, y0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px)
    const hist = new Float64Array(24 * 16), sh = new Float64Array(16)
    const vals = []
    let n = 0
    for (let i = 0; i < w * h; i += 2) {
      const r = px[i * 4] / 255, g = px[i * 4 + 1] / 255, b = px[i * 4 + 2] / 255
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn + 1e-9
      let hue = mx === r ? ((((g - b) / d) % 6) + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4
      hue *= 60
      const sat = mx > 0 ? (mx - mn) / (mx + 1e-9) : 0
      if ((hue > 178 && hue < 260 && sat > 0.3) || sat <= 0.12) continue
      const hb = Math.floor(((hue - 40) / 160) * 24), vb = Math.min(15, Math.floor(mx * 16))
      if (hb >= 0 && hb < 24) hist[hb * 16 + vb]++
      sh[Math.min(15, Math.floor(sat * 16))]++
      vals.push(mx)
      n++
    }
    for (let i = 0; i < hist.length; i++) hist[i] /= n || 1
    for (let i = 0; i < 16; i++) sh[i] /= n || 1
    vals.sort((a, b) => a - b)
    const q = (f) => vals[Math.floor(f * (vals.length - 1))] || 0
    return { hist: Array.from(hist), sat: Array.from(sh), p5: q(0.05), p50: q(0.5), p95: q(0.95), cover: n / ((w * h) / 2) }
  },
  // the frame's own value-sorted 8-step ramp, the share of bright (v > 0.75) and dark (v < 0.35)
  // pixels and hue/sat/value at the 10th, 50th and 90th percentile of value, in a screen box, for
  // matching ref5 (the same numbers as for the reference's grass)
  tones(box = [0, 0, 1, 1]) {
    render()
    const gl = renderer.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight
    const x0 = Math.floor(box[0] * W), x1 = Math.floor(box[2] * W), y0 = Math.floor((1 - box[3]) * H), y1 = Math.floor((1 - box[1]) * H)
    const px = new Uint8Array((x1 - x0) * (y1 - y0) * 4)
    gl.readPixels(x0, y0, x1 - x0, y1 - y0, gl.RGBA, gl.UNSIGNED_BYTE, px)
    const arr = []
    for (let i = 0; i < px.length; i += 16) arr.push([px[i], px[i + 1], px[i + 2]])
    return toneStats(arr)
  },
  toneStats,
  // fraction of the dyn window in cloud shadow, sampled at several times
  shadowCover(times = [0, 20, 40, 60, 80, 100, 120, 140]) {
    const rt = fields.dynRT, n = rt.width, buf = new Uint16Array(n * n * 4), out = []
    for (const t of times) {
      fields.bakeDyn(P, t, U.uWindDir.value, t, null, U.uSunDir.value, like() === 'meadow')
      renderer.readRenderTargetPixels(rt, 0, 0, n, n, buf)
      let sh = 0
      for (let i = 0; i < n * n; i += 3) sh += 1 - THREE.DataUtils.fromHalfFloat(buf[i * 4 + 1])
      out.push(sh / (n * n / 3))
    }
    return { mean: +(out.reduce((a, b) => a + b) / out.length).toFixed(3), min: +Math.min(...out).toFixed(3), max: +Math.max(...out).toFixed(3) }
  },
  // median ms per frame with a GPU sync each frame
  bench(n = 120) {
    const gl = renderer.getContext(), px = new Uint8Array(4), times = []
    for (let i = 0; i < n; i++) {
      const t0 = performance.now()
      state.time += 1 / 60
      render()
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px)
      times.push(performance.now() - t0)
    }
    times.sort((a, b) => a - b)
    return { msMedian: +times[n >> 1].toFixed(2), blades: [near.geometry.instanceCount, far.geometry.instanceCount, stalks.geometry.instanceCount, trefoils.geometry.instanceCount], size: [renderer.domElement.width, renderer.domElement.height] }
  },
}
