# Cursor brief — the water block costs 20 ms on plots that have no water, measured

Pure performance pass. **The rendered image must not change.** Confined to the
`if (uWaterLevel > 0.0)` block in `groundFragShader`, `proto/src/three/scene.js`
(source lines 546–773; runtime lines 725–952 after `${LOT_GLSL}` / `${TERRAIN_GLSL}`
expand).

Measured in Chrome on an M4 MacBook Air at 1412×794, driving `renderer.render()`
directly with a `gl.readPixels()` sync to bypass vsync quantization.

## The finding

| ground shader state | full scene render |
|---|---|
| water block present, branch executing | 29.3 ms |
| water block present, `uWaterLevel = 0` (branch skipped) | 28.9 ms |
| **water block physically absent** (shader truncated before it) | **8.2 ms** |

**It is the block's presence that costs 20 ms, not its execution.** Setting the uniform
to 0 skips all the work and saves 0.4 ms. Deleting the code saves 20 ms.

That is the register-pressure signature. The block is 227 lines with heavy live state;
it inflates the shader's register allocation, which collapses GPU occupancy for *every*
pixel the material draws — including pixels that branch straight past it. Fewer warps
in flight, no latency hiding, everything runs slow.

`waterLevelForView` (`terrain.js:398`) returns 0 for every view except view 2
(Everglades). **Seven of eight plots pay 20 ms for code that never runs.**

A shader-wide cost profile (early-`return` bisection of `main()`, each probe outputting
`col` so the compiler cannot eliminate the work above it) puts everything else in the
file at ~8 ms combined. There is no second hot spot.

---

## Things that are NOT the problem — do not work on these

Each was measured and ruled out. Several were plausible enough that I pursued them and
was wrong; they are recorded here so nobody repeats the work.

**Not the noise.** The 38 `valueNoise()` call sites — ~150 `sin()` per pixel — are all
inside `uLotActive` or `uWaterLevel`, and toggling both off saves **0.4 ms**. Do not
bake noise into textures. Do not touch `hash2` or the quintic fade at `scene.js:208`.

**Not the grass or the clover.** 4.0 ms and 3.8 ms. Deleting both outright still leaves
you short of 60 fps. Out of scope.

**Not the ground's geometry, draw call, or overdraw.** Flat-colour ground gives 9.0 ms,
hiding the ground gives 9.3 ms — equal within noise, so the cost is entirely in the
fragment shader. Leave the 256×256 plane at `scene.js:866` alone.

**Not the renderer, the API, or the engine.** No WebGPU migration, no engine port.

**Not `backdrop-filter`, the motes canvas, or React.** Measured at ~0 ms, 0.25 ms and
negligible respectively.

---

## 1. Compile the block out where there is no water — DOMINANT

Gate the entire `if (uWaterLevel > 0.0)` block behind a `#define`, set through
`ShaderMaterial.defines`, and rebuild the program when the plot changes.

This is **image-exact for views 0,1,3–7**: removing a branch that provably never
executes on those plots cannot change their output. `waterLevelForView` already
provides the predicate.

Plot changes are discrete and infrequent, so a recompile is acceptable — but call
`renderer.compile()` before the transition so the stutter does not land mid-frame.

Expected: ~29 ms → ~9 ms on seven of eight plots. **That alone clears 60 fps.**

## 2. Everglades needs the block, so it needs a different fix

View 2 still pays the 20 ms after step 1. Do **not** attempt this in the same pass —
land step 1, measure, and treat this as separate work.

The architecturally correct fix is to stop folding water into the ground shader at all:
render the water surface as its own mesh with its own material, covering only the
region where `depth > 0`. The ground shader then never carries the register load, and
the water shader only runs on water pixels instead of every ground pixel on the plot.

If that is too large a change, the interim move is reducing live state inside the block
— fewer simultaneously-live variables, computed in stages rather than all at once —
and re-measuring. Register pressure is the target, not instruction count.

---

## Measuring — read this before trusting any number

Four separate instruments gave wrong answers during this investigation. Use the bench
below and nothing else.

**The dev panel's GPU readout is broken.** `EXT_disjoint_timer_query_webgl2` reports as
present but returns a frozen constant — it read 26.1 ms unchanged across a 16x
reduction in pixel count. **Never validate this work with `gpuMs`.** (`jsMs` and
`frameMs` are sound.) Fixing or removing that readout is worthwhile but out of scope.

**Frame time is vsync-quantized** to 16.67 / 33.3 ms, which hides real magnitudes.

**This machine throttles ~45% between samples.** Never measure A then B sequentially;
interleave within one run.

**If you stub the shader to isolate a section, the stub must output `col`**, not a
constant. Writing a constant to `gl_FragColor` lets the compiler dead-code-eliminate
the entire shader, and every variant then measures identically — which looks like a
real result and is not.

Paste into the console with `?dev` on. Synchronous, returns immediately, restores state:

```js
(()=>{const S=window.__scene;if(!S)return'no __scene';let sc=null;const pr=o=>{let x=o;for(let i=0;i<12&&x;i++){if(x.isScene){sc=x;return}x=x.parent}};for(const k of Object.keys(S)){const v=S[k];if(v&&v.isObject3D)pr(v);else if(v&&typeof v==='object')for(const j of Object.keys(v))if(v[j]&&v[j].isObject3D)pr(v[j])}if(!sc)return'no scene';const K=sc.children,R=S.renderer,cam=S.camera,gl=R.getContext(),px=new Uint8Array(4);const inst=K.filter(c=>c.isInstancedMesh&&c.count>500);const clov=inst.filter(c=>c.geometry.attributes.position.count>50);const grass=inst.filter(c=>c.geometry.attributes.position.count<=12);const gr=K.filter(c=>c.isMesh&&!c.isInstancedMesh&&c.material===S.groundMaterial);const gm=S.groundMaterial,orig=gm.fragmentShader,FLAT='void main(){gl_FragColor=vec4(0.3,0.38,0.22,1.0);}';const all=[...clov,...grass,...gr];const setG=f=>{const w=f?FLAT:orig;if(gm.fragmentShader!==w){gm.fragmentShader=w;gm.needsUpdate=true}};const cfg={base:()=>{setG(0);all.forEach(m=>m.visible=true)},flatGround:()=>{setG(1);all.forEach(m=>m.visible=true)},noGround:()=>{setG(0);all.forEach(m=>m.visible=true);gr.forEach(m=>m.visible=false)},noClover:()=>{setG(0);all.forEach(m=>m.visible=true);clov.forEach(m=>m.visible=false)},noGrass:()=>{setG(0);all.forEach(m=>m.visible=true);grass.forEach(m=>m.visible=false)},nothing:()=>{setG(0);all.forEach(m=>m.visible=false)}};const smp=n=>{for(let i=0;i<4;i++)R.render(sc,cam);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);const t=[];for(let i=0;i<n;i++){const a=performance.now();R.render(sc,cam);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);t.push(performance.now()-a)}t.sort((x,y)=>x-y);return t[Math.floor(n/2)]};const names=Object.keys(cfg),acc={};names.forEach(n=>acc[n]=[]);for(let r=0;r<3;r++)for(const n of names){cfg[n]();acc[n].push(smp(12))}cfg.base();const med=a=>{const v=a.slice().sort((x,y)=>x-y);return +v[Math.floor(v.length/2)].toFixed(2)};const o={};names.forEach(k=>o[k]=med(acc[k]));o.groundTotalMs=+(o.base-o.noGround).toFixed(2);o.groundFragMs=+(o.base-o.flatGround).toFixed(2);o.cloverMs=+(o.base-o.noClover).toFixed(2);o.grassMs=+(o.base-o.noGrass).toFixed(2);o.canvas=[R.domElement.width,R.domElement.height];window.__V=o;console.log(JSON.stringify(o,null,2));return o})()
```

Always report canvas size alongside the numbers — they are meaningless without it.

**Puppeteer / headless Chrome is not the console bench.** Print the unmasked
`WEBGL_RENDERER` (`WEBGL_debug_renderer_info`) from the same page as the shots.
On this machine the identity harness reports `ANGLE (Apple, ANGLE Metal Renderer:
Apple M4, Unspecified Version)` — a real GPU, so the pixels are comparable.
If a run reports SwiftShader, llvmpipe, or any software rasterizer, the shots
are still valid for pixel identity; the millisecond numbers from that run are
not.

## Verification

1. **Views 0, 1, 3–7 pixel-identical.** This is the whole safety argument for step 1: the
   removed branch provably never executed on those plots. Screenshot all of them before
   and after at identical framing and diff. Any non-zero diff means the gate is wrong.
2. **Everglades (view 2) pixel-identical**, and still compiling the block. It should be
   unchanged in both image and cost after step 1.
3. All four times of day on Backyard, Sinai and Everglades.
4. Switching plots repeatedly must not leak programs or stutter — confirm the
   `renderer.compile()` pre-warm actually fires before the transition.
5. Rain and storm states correct; planar reflection (`waterMirror.js`) unaffected.
6. Lint, build, headless core, and the relevant `scripts/verify-*.mjs`.

## Report back

- Bench output before and after, with canvas size, for **a non-water plot and
  Everglades separately** — they will differ and both matter.
- Confirmation that non-water plots are pixel-identical, with the diff.
- Whether 60 fps holds after ~5 minutes sustained (this machine throttles; a cold-start
  number is not the whole story).
- If step 1 does not deliver ~29 → ~9 ms, stop and report rather than proceeding to
  step 2 — it would mean the register-pressure model is wrong and the block should be
  re-profiled.
