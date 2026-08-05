> **SUPERSEDED — do not implement this file.**
> Merged into [`brief-stream-water.md`](brief-stream-water.md). This pass and the
> other were written separately but interlock: the value tuning here is replaced by
> the bed-and-extinction work there, and refraction needs the retuned normal from
> here. Running either alone wastes a round trip. Kept for the reasoning only.

# Cursor brief — retune the stream surface to the field's art style

Follows `.cursor/brief-stream-surface.md`. The mechanism is right — specular, normal
perturbation, flow scroll, flat water surface, deeper channel all landed and work.
This is a **tuning and art-direction pass**, not an architecture change. Do not
remove anything; change values and add irregularity.

The stream currently reads as corrugated satin rather than water, for three reasons
that compound.

---

## 1. Wavelength is about 10x too large

The wave numbers from the previous brief (`2.3` and `5.1`) give wavelengths of ~2.7
and ~1.2 world units. Grass is 0.4–1.2 units tall and a blade is 0.026 wide, so each
ripple is roughly **three times the height of the grass**. At that scale it can only
read as corrugation.

The field's visual identity is high-frequency — 185,000 blades at about 1.5 px each
at the near edge. The water has to live at a comparable detail scale or it reads as
a different material from a different game. That mismatch is the core complaint.

Go multi-octave, an order of magnitude finer, with **decreasing** amplitude:

```glsl
//  k        amplitude     wavelength
//  14       0.020         ~0.45 wu
//  29       0.012         ~0.22 wu
//  61       0.006         ~0.10 wu
```

Total slope amplitude ≈ 0.038, against the current ~0.09. **Less displacement, more
detail** — that is the direction.

**Fade the top octave with distance** or it will alias into shimmer noise at the far
end. Scale its amplitude down as `depthT` falls; the far field should keep only the
coarsest octave.

## 2. Kill the chevrons — they are a beat pattern

Two clean sines crossing at an angle produce a regular V grid. That is what is on
screen, and no amount of retuning the frequencies removes it, because the regularity
is the problem rather than the scale.

Break it up:

- give each octave a slightly **different direction**, a few degrees off the flow
  axis rather than all sharing `f` and `q`
- add a slow **domain warp** — offset the sample position by a low-frequency wave
  before evaluating the high-frequency ones, so the pattern wanders instead of
  gridding
- vary phase with a cheap hash of position so octaves do not lock together

Real ripple is irregular. Anything that reads as a repeating unit is wrong.

## 3. The value is inverted

The water is currently the **brightest thing in the frame** — pale mint against dark
olive. Dark water should be among the *darkest* things on screen, with sparse bright
glints sitting on top of it.

The previous flat version had the right value and no structure. This one has
structure and the wrong value. The target is the flat version's darkness with fine
irregular movement in it.

- Return the base to roughly its previous darkness. Extinction and the deep-water
  colour were doing the right job; the pale sheen is what to remove.
- **Raise the specular exponent** to ~250–400 and lower its intensity. You want small
  bright points that catch and vanish, not a broad satin band. Fixing the wavelength
  in item 1 does half this on its own — with `N` varying slowly, even a tight
  exponent yields wide bands.
- Reflected sky stays as it is. It is correct, it is just dark, and that is fine —
  the glints carry the read, not the reflection.

A useful check: **the water should recede, not dominate.** If your eye goes to the
stream before the grass, the value is still wrong.

---

## Out of scope

- Foam, caustics, refraction.
- The channel shape, the blade cull, the flat water surface, the deeper groove — all
  correct, leave them.
- Any other plot.

## Verification

1. **The stream reads as water in a still frame**, and as roughly the same *material
   family* as the grass — comparable detail frequency, comparable value range.
2. **No repeating unit is visible.** No chevrons, no bands, no grid.
3. **Your eye lands on the field first**, not on the stream.
4. **Still moving when untouched**, and the movement is fine-grained rather than
   large slow waves.
5. **No shimmer or crawl at the far end** — that means the top octave is not fading
   with distance.
6. Check Dawn, Dusk, Night. Glints should track the light and stay sparse.
7. Other plots unchanged. Lint clean, build clean, core headless.

## Report back

- A still, plus the same frame at Dusk.
- The octave set and specular exponent you settled on.
- Whether the domain warp was enough to break the grid, or you needed a hash.
