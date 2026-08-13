# Cursor brief — the player cannot see what kind of place a plot is

A plot is currently a flag and a name. Nothing in the UI says whether it is hot and
fertile or cold and barren, so species choice is guesswork and buying the next plot at
`landCost` is a blind 20k spend.

Scope: a derived helper in `proto/src/game/plots.js`, rendered in `PlotRow`
(`proto/src/components/Hud.jsx:50`).

## What already exists — do not rebuild it

**Species↔plot fit is already solved.** `SeedPicker.jsx` sorts by `fit` and renders it
through `FIT()` (`SeedPicker.jsx:28`, `:85`). "Will this species do well here" is
answered at the moment of sowing. Leave it alone.

The gap is one level down: **what kind of place is this**, independent of any species.

## The climate is static today — scope accordingly

`axisPos` (`core.js:192`) is:

    const axisPos = (idx, k) => plotOf(idx).climate?.[k] ?? 0

It reads the authored value from `PLOTS`. **Nothing writes `climate` at runtime** — the
§21 counters that slide a plot along its axes are designed but not implemented.

So this is **a static readout**. Do not build a current-vs-base axis track, a slider, or
any movement indicator: there is no movement to show, and a marker that never moves
implies a mechanic that does not exist. When counters land, a readout derived from
`axisPos` becomes live for free, and *that* is when a track view earns its place.

---

# Step 1 — the climate strip

In `PlotRow`, under the plot name: a compact strip of the plot's **non-zero** axes.

`PlotRow` is used both as the dropdown trigger (current plot) and inside the dropdown
list, which per the comment at `Hud.jsx:67` is *"Owned plots + the next unclaimed
preview"*. One change therefore covers both "where am I" and "should I buy this".

Expected content, in `AXIS_KEYS` order (temp, water, fert, wind, rad, grav) so plots stay
comparable at a glance:

| Plot | Strip |
|---|---|
| Backyard | Temperate |
| Normandy | Rich |
| Everglades | Hot · Waterlogged |
| Nullarbor | Hot · Barren · Windswept |
| Svalbard | Cold · Waterlogged |
| Sinai | Hot · Arid · Barren |
| Chernobyl | Rich · Irradiated |
| Tiangong | Rich · Low gravity |

**Verify these come out of your implementation before styling anything.**

## Icon + text, sized to the space

- **Dropdown list rows:** icon + text. This is where the player learns the mapping.
- **Trigger:** icons only. Narrower, and by then they have seen the words in the list.

Icons alone are not guessable on first contact — a thermometer does not say hot *or*
cold, and nothing intuitively means "Barren". Colour alone cannot carry it either: it
would be the sole differentiator between Hot and Cold, and Rich/Barren is exactly the
red-green pair that fails for colourblind players. **The icon carries meaning; text
confirms it; colour only reinforces.**

## The icons must not collide with weather — this is the constraint

`Hud.jsx:163` and `:166` currently render:

    storm → cold ? Snowflake : CloudLightning
    rain  → cold ? Snowflake : CloudRain

`Snowflake` is already the cold-weather icon. On **Svalbard** (`temp:−1`) a naive climate
snowflake would sit permanently beside a weather snowflake in the same chip, meaning two
entirely different things: *this place is cold* vs *it is snowing right now*.

**The rule: weather comes from the sky, climate is a property of the ground.**

- Every **weather** icon contains a cloud or a sun.
- No **climate** icon ever does.

The player absorbs it without being told — cloud or sun means happening now, no cloud
means what this place is like. Hold to this rule for any icon added later.

| Pole | Icon | Note |
|---|---|---|
| Cold | `ThermometerSnowflake` | Thermometer reads as a measurement, not an event |
| Heat | `ThermometerSun` | Sun is contained, not standalone |
| Arid | `DropletOff` | |
| Waterlogged | `Droplets` | **Not `Waves`** — see the note below |
| Rich | `Sprout` | |
| Barren | `ZodiacAquarius` | Two wavy lines reading as cracked ground / dune ripple |

**`Waves` is unavailable because Barren took the wavy-line shape.** Lucide's `Waves` is
three wavy horizontal lines and `ZodiacAquarius` is two — at 12–14px in a HUD strip those
are effectively the same glyph, and they would sit on opposite ends of the moisture
reading. `Droplets` still satisfies the sky rule (no cloud), so Waterlogged takes it.

**Watch Sinai.** It renders `Hot · Arid · Barren`, which puts `DropletOff` directly beside
`ZodiacAquarius` — a glyph that is literally the water-bearer. Most players will read two
wavy lines as parched, cracked ground rather than as a zodiac sign, which is the intent.
But check it at real size on the actual screenshot before calling it done; Sinai is the
plot where a water-shaped icon has the most to lose.
| Windswept | `Wind` | Free; storm uses `CloudLightning` |
| Irradiated | `Radiation` | Should echo `radiationSign.js` in the 3D scene |
| Low gravity | `Feather` | |

**Only 9 of the 12 poles are in use.** No plot has `wind:−1` (Sheltered), `rad:−1`
(Shielded) or `grav:+1` (High gravity). Do not design icons for those — but the helper
must still return them so nothing breaks when a plot uses one.

**Colour tints the icon, not the text.** Warm for Heat, cool for Cold, green for Rich.
Labels stay in the normal foreground colour so contrast is predictable on the dark theme
and a three-axis plot does not turn into a rainbow.

## Three rules the strings must follow

**1. Mild is a state, not an absence.** Backyard's `climate: {}` must read
**"Temperate"**. `plots.js` says explicitly that "Zero is the mild climate" — a blank
strip reads as missing data, and Backyard being mild is a real fact about it.

**2. Some pole words do not stand alone.** `Arid`, `Windswept`, `Irradiated`, `Barren`
are self-describing. `AXES.grav` has `neg:'Low'` — "Low" alone is meaningless. Where the
pole word is not self-describing, append the axis name: **"Low gravity"**. Handle this as
a rule, not a per-plot special case.

**3. Unowned plots reveal their climate in full.** Do not tease or hide it. §21 is
explicit that a plot is a climate rather than a puzzle with a correct answer, so there is
nothing to spoil — and a 20k purchase that surprises the player is a bad surprise.

## Where the logic goes

Put the derivation in **`plots.js`, next to `weatherName` and `fireflyHabitat`**. Same
shape: a small exported function taking the plot and returning structured data — an array
of `{ axis, label, value }` — so the component renders and does not decide. That keeps it
importable under Node and testable headlessly, which is how everything in `game/` is
verified. **The icon lookup lives in the component**; `plots.js` must not import lucide.

Include a magnitude threshold now, even though every authored value is currently ±1:
suppress any axis below about |0.25| so the helper behaves sensibly once counters exist.
A label *disappearing* as a plot is terraformed toward temperate is good feedback and
should fall out of the same rule.

---

# Step 2 — snow and blizzard are currently the same icon

Same root cause, smaller. Look at `Hud.jsx:163`/`:166` again: on any cold plot **both**
`rain` and `storm` render `Snowflake`, so a light snow and a blizzard are visually
identical — even though `weatherName` distinguishes them and the audio does too.

Applying the sky rule fixes it: snow → `CloudSnow`, blizzard → something with visible
violence (`CloudHail`, or `Tornado` if it should read as wind-driven).

Do step 1 first and land it. This is a follow-up, not a blocker.

## Verification

1. All eight strips match the table, in `AXIS_KEYS` order.
2. Backyard reads "Temperate", not blank.
3. Tiangong reads "Low gravity", not "Low".
4. The strip appears in **both** places `PlotRow` is used — trigger and list — including
   the unclaimed preview row.
5. **Svalbard specifically**: open it during snow and confirm the climate icon and the
   weather icon are clearly distinguishable side by side. This is the case the icon rule
   exists for.
6. Long strips (Nullarbor, Sinai — three axes) do not overflow or wrap badly. Check the
   trigger, which is narrower than the list.
7. Node-importable: the helper can be called from a script with a plot object and returns
   the right array, with no React, DOM, or lucide involved.
8. Lint, build, headless core.

## Report back

- The computed strip for all eight plots, as text.
- A screenshot of the dropdown open, showing owned plots plus the unclaimed preview.
- A screenshot of **Svalbard during snow**, showing climate and weather icons together.
- What you chose for Barren, and whether it reads against `Sprout`.
- Whether magnitude should show at all once counters exist — your read on whether "Arid"
  at −1.0 and −0.4 need to look different. **Do not implement it**; just say what you
  think.
