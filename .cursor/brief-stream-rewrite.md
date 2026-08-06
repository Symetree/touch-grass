> **ABSORBED — do not run standalone.**
> Folded into [`brief-water-swap.md`](brief-water-swap.md), which moves the water from
> Normandy to Everglades. The model, delete list and rules here all still apply and are
> referenced from there; run that brief instead so the rewrite happens once, on the
> right plot, in the right water mode.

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

Fixed spatial phase, linear time, **in channel space** (see the section below — read
it before writing this, the coordinates matter as much as the timing):

```glsl
// along/across defined in the channel-space section. Time enters ONCE, here.
float w = sin((across * kx + along * kz) - uTime * speed);
```

Keep the domain warp for irregularity, but the warp must be **static** — no `uTime`
inside it. Time appears once per octave, in the `- uTime * speed` term. That is the
difference between flowing and boiling.

Keep the three-octave scheme (k ≈ 14/29/61, decreasing amplitude, top octave fading
with distance) and the per-octave direction offsets. Those were right.

---

## Animate in CHANNEL space, not projected world space

The white waves neither follow the river nor belong to it, and there are two separate
causes.

**Measured bug: two foam layers move sideways in discrete hops.**

```glsl
splash  : dot(p, crossDir) * 0.75 + floor(uTime * 3.0) * 0.41
splash2 : dot(p, crossDir) * 1.30 - floor(uTime * 2.2) * 0.29
```

A stepped time term is added to the **cross-stream** axis. `splash` teleports
**0.55 world units sideways, 3 times a second**; `splash2` 0.22 wu at 2.2 Hz. The
channel is 4–8 wu wide, so that is a lateral hop of 7–14% of its width, several times
a second — motion perpendicular to the flow, in visible steps.

**Structural cause: `dot(p, flowDir)` is not a channel coordinate.** `flowDir` is
computed per-fragment from `channelXDeriv(p.y)`, so it *rotates* along the run — up to
about 20 degrees between an inflection and the steepest part of a meander. Scrolling a
noise field along an axis that turns underneath it shears the pattern at every bend.
The waves cannot travel coherently down a curved channel in that frame, no matter what
is scrolled.

**Use the channel's own coordinates.** They are analytic and already available:

```glsl
float along  = p.y;                    // world z, monotonic downstream
float across = p.x - channelX(p.y);    // signed offset from the centreline
```

Advect in `along` only. `across` never receives a time term — nothing in a stream
moves sideways. This frame follows the meander for free, so waves and foam stay
coherent around bends without any special handling.

(`along = z` rather than true arc length, and `across` as horizontal rather than
perpendicular offset, are both within ~6% at these meander slopes. Not worth the
square root.)

**Apply this to the ripple as well**, not just the foam — the ripple octaves currently
use `dot(pw, dir1..3)` built from the same rotating `flowDir` and have the same shear.
Keep the per-octave angular offsets, but express them as offsets within channel space.

## Foam needs a cause, and it must not be white

Beyond the motion, the foam reads as arbitrary because it *is* arbitrary — three
thresholded noise fields that can appear anywhere. Real foam has a reason: shallow
water over the bed, an obstruction, a fast narrow section.

You already have one for free. `channelDepthMul(z)` makes the run shallower and deeper
along its length, so **riffles already exist in the geometry** — put foam where the
water is shallow and let it vanish in the pools:

```glsl
float riffle = 1.0 - smoothstep(0.25, 0.75, depth / localPeak);
foam *= riffle;
```

That alone will make it read as caused rather than sprinkled.

And **drop the near-white**. `vec3(0.94, 0.97, 1.0)` at up to 0.85 alpha is the
brightest thing in a dark green frame. A Normandy farm ditch is not whitewater. One
foam layer, low contrast, tinted toward the water rather than toward white — and if in
doubt, ship it with none. Foam is the least important of everything in this brief.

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
7. **Nothing moves sideways.** Watch a bend for ten seconds: every moving thing —
   ripple, foam, glint — must travel along the channel. Any lateral drift or hop means
   a time term reached `across`, or something is still in the projected frame.
8. **Waves stay coherent around the meanders**, not just on the straight sections.
   Shearing at bends means `dot(p, flowDir)` survived somewhere.
9. **Foam appears only in the shallow riffles**, not uniformly along the run — and it
   is not the brightest thing in frame.
10. Dawn/Dusk/Night. Other plots untouched. Lint, build, headless core.

## Report back

- The final line count of the water block. It should be a fraction of 160.
- Any place you felt a suppression factor was genuinely needed, and why.
- A still, plus two frames ~300 ms apart showing waves travelling rather than boiling.
