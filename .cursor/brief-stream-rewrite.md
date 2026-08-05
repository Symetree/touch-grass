# Cursor brief — rewrite the stream water block from one model

**Supersedes every previous stream brief**, including `brief-stream-water.md`. This is
a deletion-first rewrite, not another tuning pass.

The water block in `scene.js` is ~160 lines carrying roughly ten hand-tuned
suppression factors, each added to hide an artifact caused by the previous layer. Its
own comments are the record: *"was another dark/dirty rim"*, *"the 'too white' shore
lines"*, *"green under the taper read as a wrong strip"*. The physics underneath is no
longer doing any work — the fudge factors are.

**Do not tune this. Delete it and rebuild.**

---

## Measured faults

**Transparency is structurally impossible.** `shoreClear` paints the shallow zone with
opaque bank, and extinction darkens everything past it:

| depth | final pixel |
|---|---|
| 0.3 | **100% bank paint** |
| 0.5 | **93% bank** |
| 0.7 | 22% bank |
| 0.9+ | water, already darkened by extinction |

There is no depth where the bed shows through water. That is the whole complaint, and
no amount of retuning `uExtinction` reaches it.

**Fresnel is wrong four times over.**

```glsl
float F = 0.04 + 0.35 * pow(1.0 - c, 3.0);   // not Schlick: maxes at 0.39, not 1.0
... F * distReflect * shoreF                  // two more suppressors
clamp(..., 0.0, 0.18)                         // then capped
vec3 Nreflect = mix(vec3(0,1,0), Nwater, 0.3) // and a DIFFERENT normal to the specular
reflectCol = mix(uSkyColor, vec3(0.38,0.50,0.64), 0.4)  // reflects a made-up colour
```

Far edge: 0.160 where correct Schlick gives **0.425**.

**Waves boil instead of travelling.** `ph1 = valueNoise(pw * 2.6 + 3.1)` where
`pw = p + warp` and `warp` contains `uTime`. The phase offset therefore changes every
frame. A travelling wave needs a **fixed spatial phase** and a linear time term only.
Foam then uses `floor(uTime * 3.0)`, quantising time so it pops in steps.

---

## Delete these outright

Every one is a symptom-suppressor. Removing them is the task.

```
trans * 0.8                                  arbitrary transmission cap
absorb = mix(0.25, uExtinction, depthBody)   extinction is a material constant
shoreClear + the bankReady overwrite         this is what kills transparency
F = 0.04 + 0.35*pow(1-c, 3.0)                not Schlick
clamp(F * distReflect * shoreF, 0, 0.18)     three suppressors and a cap
distReflect                                  Fresnel already handles distance
Nreflect                                     one surface has one normal
shoreF                                       everywhere it appears
the second far-field waterCol mix            patch on a patch
floor(uTime * ...) in foam                   quantised time
time-varying ripple phase                    makes waves boil
```

## Rebuild as this

The whole water body, replacing all of the above:

```glsl
float depth = channelDepth(p);                       // closed form, already correct

// ONE normal. Everything uses it.
vec3  N     = normalize(vec3(slope.x, 1.0, slope.y));

// Refraction — a second evaluation of the bed, offset. No framebuffer grab.
vec3  bed   = bedShade(p + N.xz * depth * uRefractStrength, bankSoil);

// Beer-Lambert. uExtinction is CONSTANT.
float trans = exp(-depth * uExtinction);
vec3  water = mix(uDeepWaterColor, bed, trans);

// Real Schlick against the real sky. No clamp, no distance factor.
float F     = 0.02 + 0.98 * pow(1.0 - max(dot(V, N), 0.0), 5.0);
water       = mix(water, uSkyColor, F);

// Specular, same N.
vec3  H     = normalize(uWaterSunDir + V);
water      += uWaterSpecColor * uWaterSpecStrength * pow(max(dot(N, H), 0.0), uWaterSpecExponent);

col = mix(col, water, smoothstep(0.0, 0.12, depth));
```

**The shore transition needs no special case.** As depth → 0, `trans` → 1 so you see
straight through to the bed, and `F` stays small at that viewing angle. The water
simply becomes invisible where it is shallow. That is what the physics does for free,
and it is exactly what `shoreClear` was faking badly.

### Waves that travel

Fixed spatial phase, linear time:

```glsl
float w = sin(dot(p, dir) * k - uTime * speed);      // phase from POSITION only
```

Keep the domain warp for irregularity, but the warp must be **static** — no `uTime`
inside it. Time appears once per octave, in the `- uTime * speed` term. That is the
difference between flowing and boiling.

Keep the three-octave scheme (k ≈ 14/29/61, decreasing amplitude, top octave fading
with distance) and the per-octave direction offsets. Those were right.

---

## Rules

- **No suppression factors.** If a term needs multiplying down to look acceptable, the
  term underneath it is wrong. Fix that instead, or say so in the report.
- **One normal**, used by refraction, Fresnel and specular alike.
- **Reflect `uSkyColor`.** It is dark, and that is correct — the specular carries the
  read, not the reflection.
- **No depth-buffer or framebuffer reads.** Everything stays closed form.
- Keep: the channel shape, `channelDepth`, the blade cull, `bedShade`, the pebble and
  grain noise, the flat water surface, the deeper groove. Those are all fine.

## Verification

1. **The bed is visible through shallow water** at the channel margins. This is the
   headline — it is currently impossible at any depth.
2. **A continuous gradient** from clear at the edge to opaque at the centre, with no
   step or ring anywhere.
3. **Waves travel downstream** and hold their shape. If the surface seethes in place,
   `uTime` is still inside the phase or the warp.
4. **Reflection and glint agree** — one normal, so they must move together.
5. **Far water is measurably more reflective than near** — roughly 0.43 vs 0.02, and
   no longer clamped.
6. **No hard line at the bank**, achieved by depth → 0, not by a blend factor.
7. Dawn/Dusk/Night. Other plots untouched. Lint, build, headless core.

## Report back

- The final line count of the water block. It should be a fraction of 160.
- Any place you felt a suppression factor was genuinely needed, and why.
- A still, plus two frames ~300 ms apart showing waves travelling rather than boiling.
