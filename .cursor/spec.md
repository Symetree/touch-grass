# Touch Grass — specification

**What the game is, in the present tense.** Generated in part from the code, so the
numbers here cannot drift from what actually runs.

> **This is not the design history.** Every decision, every rejected alternative and
> every measured failure lives in [`gdd.md`](./gdd.md), which is append-only and now
> runs to fifty-three sections. **Read that before changing anything**, because most
> ideas that look new have been tried, and roughly half of them broke something.
> This file only tells you where things currently stand.
>
> Regenerate with `python3 proto/scripts/spec.py`. Do not hand-edit the tables —
> edit `.cursor/spec.template.md` for the prose, or the code for the numbers.

---

## 1. What it is

You tend a field of tall grass. You cut it by hand because cutting it feels good,
you sell it as you cut, and the money buys more field, better grass, and machines
that cut for you — but the machines are slow, so your hands are always worth more.

### Pillars

1. **The hand beats the machine.** Manual cutting is always the highest-value
   action. Automation buys freedom from obligation, not from the game.
2. **Attention is rewarded; absence is never punished.** Active play earns at a
   higher rate, idle play earns for longer, and neither is the correct one.
3. **Nothing is urgent.** No timers you can fail, no decay, no punishment for
   being away. Coming back is a gift, never a repair job.
4. **The reward is the field.** Progress is legible as beauty first, numbers second.
5. **Protect the frame.** The camera is fixed at `(0, 18, 4)` looking at
   `(0, 1, -29)`, FOV 35. No decision may make the grass smaller.

### Locked

| | |
|---|---|
| Tone | Pure cozy. No fail state, no decay, no penalty. |
| Currency | Coins only. Seed is a consumable, not a parallel economy. |
| Verbs | Two — **cut** and **sow**, on the same drag gesture with a mode toggle. |
| Sell | Auto-sell on cut. No inventory, no haul. |
| Endgame | Self-contained arc, no prestige. Sandbox afterwards. |
| Engine | Web, wrapped in **Tauri**. Not Unity — see §53.1 of the log. |
| Character | None. The player is the cursor. |

---

## 2. The loop

**Cutting takes the crop, not the plant.** A cut cell regrows as the same species
on its own timer, for free. Seed is spent only to *change* what a patch grows, so
it is a capital cost rather than a running one.

**A plot is a climate, not a problem.** Nothing is forbidden anywhere — grass badly
matched to its ground simply creeps along and pays little. There is no whitelist.

**Machines cut only.** They seek the nearest fully-grown cell, cut a swathe, and
bank into that plot's silo. They run on a battery that drains with the weight of
what they cut, and return to a dock to recharge — which is what stops slow crops
being strictly better under automation.

---

## 3. Climate

Six axes, and the split between them is the thing to understand.

**PREFERENCES are two-sided** — a species can want either end, and is penalised at
the other.

| axis | low end | high end | plots naming it |
| --- | --- | --- | --- |
| `temp` | cold | hot | Everglades, Nullarbor, Svalbard, Sinai |
| `water` | arid | wet | Everglades, Svalbard, Sinai |
| `rad` | clean | irradiated | Chernobyl |

**QUALITIES are one-way.** Nothing can *prefer* them; a species can only tolerate
them. A tolerance costs nothing and earns nothing on ground that lacks the
condition, and it does **not** count toward fussiness.

| quality | what it does to everyone | what a tolerance buys back |
| --- | --- | --- |
| `fert` rich | +35% value | — |
| `fert` barren | −45% ready | −10% instead |
| `wind` windy | −55% seed | −15% instead |
| `grav` low-g | +40% value, −45% growth | −12% growth instead |

**Deleted axes:** `light` became the day/night growth phase; `atm` was removed
outright, because thin air cannot be preferred and described only one plot.

**Fit** measures how well a species suits a plot, 0–1. It reads preferences only —
qualities are skipped, because no grass is a better or worse *match* for ground it
merely tolerates.

**Fussiness follows specialisation, not rarity.** `hardiness` is derived from how many PREFERENCES a species names — tolerances do not count, because they are neutral by definition:

    0 flags → 0.35 · 1 flag → 0.6 · 2 flags → 0.9 · 3 flags → 1.1

Mismatch scales at 0.55, and being home pays a flat 55% premium — flat, because multiplying it per matched axis rebuilt the rarity income ladder invisibly.

---

## 4. What a species is

    value = 0.15 × growT × shapeComp(shape) × pay
            ÷ (home window average × home growth phase)

    shapeComp(s) = 1 + 0.15 × (s − 1)

**Value is derived, never authored.** There is no field to type a bigger number
into. Every species earns the same coins per second at full growth, so a larger
value only ever means a longer wait.

**What rarity buys is a capability — a window or a seed habit — never magnitude.**
Commons are plain grass with no condition; everything above names one.

| derived | how | why |
| --- | --- | --- |
| `value` | the formula above | so no species can be given a bigger number |
| `hardiness` | count of preference axes named | fussiness tracks specialisation, not rank |
| `seedCost` | by rarity — 0.35 · 0.7 · 1.1 · 1.5 | it used to scale with growth time, which charged slow crops twice |

**`shape`** is how hard a species is to cut early. Value accrues as
`(elapsed/growT)^shape`, so 1.0 pays the same rate whenever you cut — which is what
a machine wants — and 2.6 is worth almost nothing until nearly grown. Since blade
height now tracks value, **shape is visible in the world**: a high-shape crop hugs
the ground and then surges.

**`growsBy`** sets which half of the day a species banks growth in. It banks a full
second in its own phase and 0.55 of one in the other, calibrated so a
preference is neutral on its home plot.

---

## 5. Primes

A prime is a **condition**, composed from atoms that must all hold at once. It
multiplies value by **×2.2** per timed cut, the same on every plot — a
narrow window does not pay more, it comes round less often. Each species is priced
against the openness of its window at home, so it earns the going rate there and
less away from it.

**Ten atoms in three families.**

| family | atoms | what it does |
| --- | --- | --- |
| clock | `day` `night` `dusk` `dawn` | narrows the window; works on every plot |
| weather | `clear` `rain` `storm` | narrows it further, where that weather falls |
| ground | `heat` `cold` `rads` | narrows nothing — decides WHICH plots can prime at all |

Usage across the roster:

| atom | species |
| --- | --- |
| `day` | Sunwheat, Sandthorn |
| `night` | Moonfescue, Stormgrass, Ashgrass |
| `dusk` | Duskbloom, Halflight |
| `dawn` | Barley, Halflight, Dawnbrome |
| `clear` | Sunwheat, Duskbloom, Snowbend |
| `rain` | Rainreed |
| `storm` | Stormgrass |
| `heat` | Rainreed, Barley, Sandthorn |
| `cold` | *unused* |
| `rads` | Ashgrass |

**Impossible as an AND:** day+night · dusk+dawn · clear+rain · clear+storm ·
cold+heat. **Redundant:** rain+storm, since `rain` tests weather ≠ clear.

**The one OR.** `either()` composes atoms with ANY instead of ALL, which makes
`dusk or dawn` open on every plot rather than 12% on one. Its atoms must be
mutually exclusive so the width is their sum. Exactly one species holds it.


| species | condition | open at home | home plot |
| --- | --- | --- | --- |
| Sunwheat | `day + clear` | 43% | Normandy |
| Rainreed | `rain + heat` | 55% | Everglades |
| Moonfescue | `night` | 45% | Backyard |
| Stormgrass | `storm + night` | 26% | Svalbard |
| Duskbloom | `dusk + clear` | 10% | Nullarbor |
| Barley | `dawn + heat` | 12% | Sinai |
| Sandthorn | `day + heat` | 72% | Sinai |
| Ashgrass | `night + rads` | 45% | Chernobyl |
| Halflight | `dawn or dusk` | 24% | Tiangong |
| Dawnbrome | `dawn` | 12% | Backyard |
| Snowbend | `clear` | 50% | Svalbard |

---

## 6. The roster

| species | rarity | grow | value | shape | seed× | hardy | wants | grows by | best rank | how you get it |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Wild | Common | 25s | 0.52 | 1.4 | 1 | 0.15 | — | — | — | start |
| Fescue | Common | 35s | 5.57 | 1.4 | 1 | 0.35 | — | — | #1 Normandy | start |
| Ryegrass | Common | 75s | 11.25 | 1 | 0.9 | 0.35 | — | — | #6 Tiangong | buy 4,000 |
| Clover | Common | 45s | 6.08 | 1.4 | 1.7 | 0.35 | — | — | #2 Nullarbor | buy 1,200 |
| Sunwheat | Rare | 80s | 8.16 | 1.4 | 1 | 0.35 | — | day | #1 Backyard | Harvest 200 patches in Normandy. |
| Rainreed | Epic | 260s | 24.9 | 1.4 | 1.2 | 0.9 | hot · wet | — | #2 Everglades | Harvest 400 patches in the Everglades. |
| Bamboo | Rare | 110s | 18.48 | 1.8 | 0.7 | 0.9 | hot · wet | — | #1 Everglades | Harvest 220 patches in the Everglades. |
| Moonfescue | Rare | 85s | 9.04 | 1.4 | 1 | 0.35 | — | night | #2 Normandy | Harvest 250 patches at night. |
| Stormgrass | Epic | 300s | 44.35 | 1.4 | 0.9 | 0.6 | wet | night | #2 Svalbard | Harvest 90 patches during thunderstorms. |
| Duskbloom | Rare | 100s | 15.24 | 2.6 | 0.9 | 0.6 | hot | day | #1 Nullarbor | Harvest 200 patches on the Nullarbor. |
| Barley | Rare | 95s | 13.03 | 2.2 | 1.1 | 0.6 | arid | day | #2 Sinai | buy 22,000 |
| Sandthorn | Epic | 175s | 13.24 | 1.4 | 0.8 | 0.9 | hot · arid | day | #1 Sinai | Harvest 200 patches in the Sinai. |
| Caesia | Epic | 150s | 13.12 | 1.4 | 4.2 | 0.6 | irradiated | — | #2 Chernobyl | Harvest 200 patches in Chernobyl. |
| Ashgrass | Epic | 380s | 44.98 | 2.2 | 0.6 | 0.6 | irradiated | night | #1 Chernobyl | Harvest 350 patches in Chernobyl. |
| Stalwart | Legendary | 120s | 18 | 1 | 1 | 0.35 | — | day | #2 Tiangong | Harvest 200 patches on Tiangong. |
| Halflight | Legendary | 280s | 34.57 | 1.4 | 1 | 0.35 | — | night | #1 Tiangong | buy 120,000 |
| Dawnbrome | Rare | 95s | 13.2 | 1.4 | 1 | 0.35 | — | — | #4 Backyard | Harvest 200 patches at first light. |
| Snowbend | Rare | 110s | 12.79 | 1.4 | 1 | 0.9 | cold · wet | day | #1 Svalbard | Harvest 220 patches on Svalbard. |

*Tolerances (barren / windy / low-g) are omitted from **wants** — they are not preferences and do not affect fit.*

---

## 7. The plots

| # | plot | country | conditions | cycle | daylight | rain | storms | slots | land cost | best two crops |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Backyard | England | — | 16m | 55% | 18% | 5% | 4 | yours | Sunwheat 0.162 · Fescue 0.159 |
| 2 | Normandy | France | rich | 20m | 55% | 22% | 8% | 4 | 20,000 | Fescue 0.215 · Moonfescue 0.215 |
| 3 | Everglades | United States | hot · wet | 20m | 50% | 55% | 18% | 4 | 29,000 | Bamboo 0.260 · Rainreed 0.246 |
| 4 | Nullarbor | Australia | hot · barren · windy | 24m | 65% | 15% | 5% | 4 | 42,050 | Duskbloom 0.259 · Clover 0.097 |
| 5 | Svalbard | Norway | cold · wet | 30m | 25% | 50% | 35% | 4 | 60,972 | Snowbend 0.246 · Stormgrass 0.207 |
| 6 | Sinai | Egypt | hot · arid · barren | 30m | 72% | 6% | 2% | 4 | 88,410 | Sandthorn 0.222 · Barley 0.176 |
| 7 | Chernobyl | Ukraine | irradiated · rich | 20m | 55% | 30% | 10% | 4 | 128,194 | Ashgrass 0.370 · Caesia 0.183 |
| 8 | Tiangong | China · 400 km up | rich · low-g | 3m | 50% | none | none | 4 | 185,882 | Halflight 0.264 · Stalwart 0.249 |

Every plot is the same size — **10,050 cells**, four machine slots — so land buys income linearly by plot count rather than by area.

Two plots are special. **Tiangong** has no weather at all: it is a sealed station, so weather atoms cannot fire there, not even `clear`. Its temperature also *cycles* with its own light — the sunlit face bakes and the shadowed one freezes — which is the only non-constant climate in the game.

---

## 8. Mastery

Where surplus seed goes. Two currencies, and the pairing is the structure: **seed**
of that species buys nodes and can be bought with coins, while **harvests** of that
species gate the tiers and cannot be bought at any price. Money buys breadth, time
buys depth.

- **Trunk** — three generic levels, the same for every species.
- **Branches** — two per species from a shared pool, sorted by how you play rather
  than by power. Going deep in one locks the other until late.
- **Crown** — one per species, authored. Where the character lives.

| cost | formula |
| --- | --- |
| trunk | 1800 × rarityScale × 1.75^level |
| branch | 6000 × rarityScale × 2.4^depth |
| crown | 90000 × rarityScale |
| rarity scale | Common 1 · Rare 2.2 · Epic 4.5 · Legendary 9 |

Gates, in harvests of that species: branch nodes at 0 / 250 / 900, crown at 2,500, and at 6,000 the other branch opens.

| branch | for |
| --- | --- |
| Quickhand | For grass you lap yourself. |
| Standing | For grass you leave to stand. |
| Seedsmith | For grass you grow to spread. |
| Hardy | For grass you want to travel. |

| crown | does |
| --- | --- |
| Volunteer | Grown patches quietly seed the bare ground beside them. |
| Openhanded | Sheds seed for every species sharing the plot, not just itself. |
| Steadfast | Pays the same rate whenever it is cut. Nothing is ever wasted. |
| Native | On ground that suits it, worth half again as much. |
| Windfall | Its prime pays half again as much on top. |
| Endless | Never stops gaining value, long after it is grown. |

---

## 9. Machines

|  | value |
| --- | --- |
| harvest threshold | 100% — fully grown only |
| ground per slot | 2,500 cells |
| machine price | 22,000 × 1.12ⁿ |
| battery | 140 charge |
| idle drain | 1.2/s — solar offsets this |
| **cutting drain** | **0.02 per coin cut** — solar never offsets this |
| recharge | 9/s at the dock |
| dock footprint | radius 2 cells of dead ground |

**The battery is the fix for a real bug**, not flavour. A machine's cycle used to be
bounded by travel and a fixed dwell, neither of which depends on the crop — so its
income was decided by value-per-cut, which is just growth time, and the slow half
of every rhythm pair won under automation by up to 2.4×. A battery that drains
**per unit of grass cut** cancels that, because heavy grass empties it sooner and
buys fewer cells per charge.

**Solar offsets idle drain only, never cutting drain.** An upgrade that offset the
work term would hand the bug straight back in the endgame. General rule: **an
upgrade may raise the ceiling, never remove it.**

Docks occupy ground that grows nothing, so automation costs field as well as coins.

---

## 10. The renderer

Two codebases are being merged. `index.html` is the Three.js toy — 295k instanced
blades, custom shaders, the cursor trail, four weather palettes. **It is the
product**, and it is what the merged game renders with. `proto/` holds the economy
and the React UI. `proto/src/game/render.js` is a lo-fi 2D canvas built for
measurement and is being deleted.

**`core.js` stays the authority.** It runs headlessly under Node with no DOM, which
is how essentially every real bug in this project was caught. If the renderer needs
something it does not expose, add a method — game state never moves into the render
layer.

**The bridge** is one 134×75 `DataTexture` written per frame: `R` = maturity
(value-weighted, so height and worth are the same thing), `B` = docked ground.

**Height IS value.** No compression, no fixed springback. Cutting a 380-second crop
leaves the plot bare for six minutes, and that is intended — it is what makes the
choice between a fast and a slow crop something you look at rather than calculate.

**The field encodes ripeness and nothing else, in every mode.** Species never
colours grass, not even in sow mode. **Silhouette is therefore the only species
channel in the world** — which makes taper and seed heads load-bearing rather than
polish, and makes `proto/blade-shapes.html` the spec for them.

---

## 11. Open problems

1. **Nothing has been playtested** since the economy was calibrated. Five sessions
   of mechanical change rest entirely on measurement, and the top-listed risk in
   the log is still that the economy destroys the toy's intrinsic appeal — which no
   amount of arithmetic can answer.
2. **Height-tracks-value is unplayed**, and it is the decision most in need of
   being felt rather than measured.
3. **Taper and seed heads are unbuilt**, and are now the only thing separating one
   species from another once it is in the ground.
4. **The residual machine spread** across rhythm pairs is undiagnosed.
5. **The ending has no mechanism.** Removing ground-altering left the win condition
   with nothing driving it. The oldest open item, and the only one needing a
   decision rather than work.
6. **The Steam overlay is unreliable over a webview**, with no answer yet beyond
   building an in-game equivalent.
7. Battery state is outside the save schema.

---

*Generated 2026-08-02 from `proto/src/game/` by `proto/scripts/spec.py`. 18 species, 8 plots. The numbers cannot drift from the code; the prose can, so keep `.cursor/spec.template.md` honest.*
