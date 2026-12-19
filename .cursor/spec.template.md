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

{{PREFERENCE_AXES}}

**QUALITIES are one-way.** Nothing can *prefer* them; a species can only tolerate
them. A tolerance costs nothing and earns nothing on ground that lacks the
condition, and it does **not** count toward fussiness.

{{QUALITY_TABLE}}

**Deleted axes:** `light` became the day/night growth phase; `atm` was removed
outright, because thin air cannot be preferred and described only one plot.

**Fit** measures how well a species suits a plot, 0–1. It reads preferences only —
qualities are skipped, because no grass is a better or worse *match* for ground it
merely tolerates.

{{FIT_CONSTANTS}}

---

## 4. What a species is

{{VALUE_FORMULA}}

**Value is derived, never authored.** There is no field to type a bigger number
into. Every species earns the same coins per second at full growth, so a larger
value only ever means a longer wait.

**What rarity buys is a capability — a window or a seed habit — never magnitude.**
Commons are plain grass with no condition; everything above names one.

{{DERIVED_TABLE}}

**`shape`** is how hard a species is to cut early. Value accrues as
`(elapsed/growT)^shape`, so 1.0 pays the same rate whenever you cut — which is what
a machine wants — and 2.6 is worth almost nothing until nearly grown. Since blade
height now tracks value, **shape is visible in the world**: a high-shape crop hugs
the ground and then surges.

**`growsBy`** sets which half of the day a species banks growth in. It banks a full
second in its own phase and {{OFF_PHASE}} of one in the other, calibrated so a
preference is neutral on its home plot.

---

## 5. Primes

A prime is a **condition**, composed from atoms that must all hold at once. It
multiplies value by **{{PRIME_PAY}}** per timed cut, the same on every plot — a
narrow window does not pay more, it comes round less often. Each species is priced
against the openness of its window at home, so it earns the going rate there and
less away from it.

{{ATOM_TABLE}}

**Impossible as an AND:** day+night · dusk+dawn · clear+rain · clear+storm ·
cold+heat. **Redundant:** rain+storm, since `rain` tests weather ≠ clear.

**The one OR.** `either()` composes atoms with ANY instead of ALL, which makes
`dusk or dawn` open on every plot rather than 12% on one. Its atoms must be
mutually exclusive so the width is their sum. Exactly one species holds it.

{{PRIME_TABLE}}

---

## 6. The roster

{{ROSTER}}

---

## 7. The plots

{{PLOTS}}

{{PLOT_NOTES}}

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

{{MASTERY}}

---

## 9. Machines

{{MACHINE_TABLE}}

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

{{FOOTER}}
