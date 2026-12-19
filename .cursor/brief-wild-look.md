# Cursor brief — Wild: tufted height and a limp posture

Touches `proto/src/three/shaders/grass.vert.js` and the species look table.

**Depends on `.cursor/brief-species-look.md`** — that brief builds the per-species
channel this one adds rows to. Land it first, or do both together.

Wild is species index **0**. Today it differs from Fescue by **colour only**
(`wildOlive`). Colour is not the problem — measured against Fescue through the
fragment shader's own haze, Wild already sits at dE 15.8 near and 9.2 far, the
strongest colour separation of any pair in the roster. **Leave the tint exactly as
it is.** What is missing is everything else.

Wild is *Poa annua*, annual meadow grass. Its role line is *"whatever creeps back
on its own"*, it is `growT 25` — the fastest grower in the game — and starter
fields are made of it. Two channels, both silhouette, so haze cannot touch them.

---

## 1. Tufted height — and this is NOT per-blade randomness

The important part first, because the obvious implementation is wrong.

Poa annua's signature is that it **never forms a level sward**. It grows in
uneven clumps, which is exactly why it reads as a weed in fine turf. If you widen
the per-blade random height range, you get **fuzz** — every blade independently
tall or short, which reads as noise, not as tufts. Tufting needs **spatial
correlation**: neighbouring blades must agree.

So there are two parts.

### a. Remap the height range per species

`populateGrassMesh` writes `aHeight = 0.4 + random * 0.8`, once, for every blade
regardless of species — and it has to, because species is a runtime property of
the *cell* (from `uField`), not of the blade instance. A blade can be Fescue today
and Wild tomorrow.

So do the remap in the vertex shader. `aHeight` already encodes the uniform draw,
so you can recover it and re-place it in a per-species range:

```glsl
float t = (aHeight - 0.4) / 0.8;          // recover the original 0..1 draw
float h = spHeightLo + t * (spHeightHi - spHeightLo);
```

| species | lo | hi | note |
|---|---|---|---|
| Fescue (baseline) | 0.40 | 1.20 | identity — unchanged by construction |
| **Wild** | **0.10** | **1.15** | lower mean, ~31% wider spread |

Giving Fescue the identity row is deliberate: the baseline must come out
bit-identical, which also makes it a free regression check.

This **replaces** the single per-species height factor from the previous brief —
a lo/hi pair subsumes it. Ryegrass's ×1.50 becomes roughly `lo 0.60, hi 1.80`.

### b. Add a spatial clump term

This is what actually makes it read as tufts. Modulate the height by a
low-frequency function of the blade's **world position**, so neighbours agree:

```glsl
float patch = sin(instanceX * K + 1.7) * sin(instanceZ * K * 0.8 + 0.4);
h *= 1.0 + spClump * patch;              // spClump 0 for every species but Wild
```

Wild's `spClump` around **0.35**; every other species **0**.

**Do not copy the frequency from the ambient wind's patch term.** `grass.vert`
already has this idiom —

```glsl
float ambientPatch = sin(ambientScroll * 0.07 + rPhase * 0.15)
                   * sin(ambientCross  * 0.05 + rPhase * 0.22 + 2.1);
```

— but `0.07` is a *weather* scale: a period of ~90 world units across a field only
127 wide, i.e. one or two gusts visible at a time. That is right for wind and about
ten times too coarse for tufts. Copy the **idiom**, not the constant. Tufts want a
period of a few world units, so start `K` around **1.2** and tune by eye.

---

## 2. Limp posture

Per the previous brief, the species lean factor goes on the **two posture sine
terms only**, never on `vWorldNormal`.

| species | lean factor |
|---|---|
| Fescue | ×1.00 |
| **Wild** | **×1.64** |

*"Limp, never quite upright."* Wild should flop harder than anything else in the
roster — where Fescue swirls, Wild lies over.

Note the previous brief's warning applies in reverse here and is therefore
**harmless**: it cautioned that shrinking Ryegrass's lean would flatten its
per-blade shimmer if the factor reached `vWorldNormal`. Wild's factor is >1, so
routing it to the normal would *exaggerate* shimmer rather than kill it. Keep it
off the normal anyway — one rule, no exceptions, or the next species re-opens the
question.

### Optional, only if lean alone is not enough

The prototype also gives Wild `droop .55` against Fescue's `.15` — the tip sagging
under its own weight, distinct from leaning over. **There is no droop term in the
build's vertex shader at all**, so this would be new geometry work:

```glsl
sag = droop * pow(max(0.0, uv.y - 0.35) / 0.65, 2.2) * 0.30;   // from the prototype
pos.y -= sag * aHeight;
```

Try lean on its own first. Only add droop if Wild still stands too straight.

---

## Explicitly out of scope

- **Colour.** Already the strongest separation in the roster. Do not touch the
  `wildOlive` values beyond moving them into the look table as the other brief
  asks.
- **Width.** Dead channel — 1.50px at the nearest row, 0.28px at the back.
- **A seed head.** *Poa annua* really does set seed at any mowing height, and a
  head that ignores maturity would be a strong Wild signal — but it was considered
  and **deliberately not taken** this round. Do not add one.

## Verification

1. **Wild reads as tufted, not fuzzy.** Stand back from a Wild plot: you should
   see clumps of taller and shorter grass several world units across, not
   per-blade noise. If it looks like static, `K` is too high or the clump term is
   missing and only the range widened.
2. **Wild lies over where Fescue swirls**, at both near and far depth.
3. **Fescue is bit-identical to before.** Its row is the identity; if it moved,
   the remap is wrong.
4. **Wild's colour is unchanged** from today.
5. **Per-blade shimmer intact.** If the field went flat or went sparkly, the lean
   factor reached `vWorldNormal`.
6. The other sixteen species unchanged.
7. `npm run lint` unchanged. Production build clean. Core imports headless.

## Report back

- The `K` you settled on, and roughly how wide a tuft is in world units.
- Whether lean alone was enough or you needed droop.
- A Wild/Fescue comparison at both near and far depth.
