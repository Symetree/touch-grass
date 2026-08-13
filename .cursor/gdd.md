# Touch Grass — Game Design Document

**Status:** Draft v1.0 — July 2026 · §17–19 built in `proto/`
**Scope:** Converting the existing ambient WebGL toy (`index.html`) into a commercial cozy idle game.
**Companion docs:** `.cursor/context.md` (systems/behaviour), `.cursor/design.md` (colour/visual reference).

---

## Where things stand (read this first)

**Two codebases, different jobs.**

| | What it is | Status |
|---|---|---|
| `index.html` | The original WebGL toy — Three.js, 295k instanced blades, day/night, rain, audio. **The visual target.** | Untouched by the design work. Still the renderer the real game will use. |
| `proto/` | Vite + React + Tailwind + shadcn. A lo-fi, colour-coded prototype of the **whole economy**, built to tune feel before touching the renderer. | Working. `cd proto && npm run dev` |

**Why the prototype is 2D on purpose:** its value is that the entire economy runs headlessly under Node and can be *measured*. A 3D rebuild would cost that and buy nothing for tuning. See §16.3.

**Reading order for the design:** §1–2 (pillars and locked decisions) → **§17, §18, §19, §21, §24, §28, §29, §30** (the current model — these supersede large parts of §4–16) → **§32–§52** (the roster and economy as they actually stand) → **§53** (the engine decision and the merge plan), **§56** (aspect policy), **§57** (the cell/scar hybrid), **§58** (Everglades standing water + cursor-over-water), **§59** (Chernobyl radiation sign), **§60** (Backyard suburban lot + mown lawn). **[`spec.md`](./spec.md) is the current state in ~350 generated lines — start there; this log is the reasoning.** → §20 (open questions). **§21 supersedes §18's effect system, §19.3's soil gate and §4.2's two-stage growth. §24 removes the climate kit and ground-altering. §29 replaces §21.2's continuous axes with flags. §30 records what the mastery tree actually shipped as, and reconciles the document with the code. §32 stops rarity selling income and is the rule everything after it obeys. §45–§46 are the current state of the roster.** Sections are append-only and later ones override earlier ones; where they conflict, the higher number wins.

**The roster is 18 species across 8 plots** (§41 cut Mars, §45 added two). The reference workbook is generated from the core — `python3 proto/scripts/reference.py` — so it cannot disagree with the game.

**Built and verified:** §17 (cutting keeps the plant), §18 (nine plots), §19 (per-plot clocks, primes), §21 (climate axes, one growth stage, per-plot prime pricing), §24 (kit and altering removed — a plot is a fixed place).

**Not done:** none of the numbers are balanced. Nine plots × sixteen species × twelve effects is a large surface and only the *mechanisms* are verified, not the *values*. Plot bases (×1.0→×20) and counter costs are first-pass. The Dev panel exposes the tuning constants and reports live clock, weather and effect severities.

**Verify changes headlessly** — the game core is framework-agnostic and importable:
```
node --input-type=module -e "import { createGame } from './proto/src/game/core.js'; ..."
```
This caught every real bug in the build; the browser caught almost none of them.

> **v0.2 changes:** Maturity curve compressed ~4× and split into two visible stages so active play is continuously viable. Lap time introduced as the primary tuning constant. Prestige/seasonal reset removed from the core design and deferred to an optional post-launch mode.
>
> **v0.3 changes:** Sowing added as a second verb. Seed introduced as a tiered consumable (Wild / Meadow / Heirloom / Heritage) where higher tiers pay more but grow slower — making seed choice the player-facing dial between active and idle play. Auto-sell on cut. Biome arc set. Mower silos.

---

## 1. Vision

You tend a field of tall grass. You cut it by hand because cutting it feels good. You sell it, and the money buys more field, better grass, and little machines that cut for you — but the machines are impatient, and you are not, so your hands are always worth more than theirs.

The existing build is a meditative toy: 295,000 simulated blades, tactile cursor response, ASMR snips, day/night, rain. **That toy is the product.** Everything in this document exists to give the player a reason to keep touching the grass — never a reason to stop.

### Design pillars

1. **The hand beats the machine.** Manual cutting is always the highest-value action. Automation buys you freedom from obligation, not from the game.
2. **Attention is rewarded; absence is never punished.** Active play earns at a higher rate. Idle play earns for far longer. Both are valid ways to play and neither is the "correct" one.
3. **Nothing is urgent.** No timers you can fail, no decay, no punishment for absence. Coming back is always a gift, never a repair job.
4. **The reward is the field.** Progress is legible as beauty first and numbers second. Prefer showing over telling; prefer diegetic over UI.
5. **Protect the frame.** The tight camera and blade-scale detail are the asset. No design decision may make the grass smaller.

### Anti-pillars (explicitly rejected)

- Popups announcing offline earnings
- Persistent shop UI covering the field
- Scientific-notation number inflation
- Any fail state, penalty, or decay
- Automation that makes manual cutting pointless

---

## 2. Locked decisions

| Question | Decision |
|---|---|
| Tone | Pure cozy — gentle, optional, no pressure |
| Idle model | Hybrid — automation earns, but pays less than hands |
| Commercial intent | Paid release, Steam/itch, target ~$7 |
| Sell model | Auto-sell on cut — no inventory, no haul, no capacity chore |
| Currency | **Coins only.** Seed is a tiered consumable, not a parallel currency |
| Second verb | **Sowing** — same drag gesture as cutting, on a mode toggle with its own cursor. Optional: wild grass regrows free, seed upgrades it |
| Cut feedback | Coin motes flying to the counter — no floating numbers |
| Launch | Title over the live field, fades on first input |
| World growth | Continuous pannable world; biomes as regions expanded into |
| Presentation | Dual: fullscreen fidelity mode + windowed companion mode |
| Endgame | **Self-contained arc, no prestige.** Content runs to a natural conclusion, then free-play sandbox. Prestige deferred to optional post-launch mode. |
| Character | None — the player is the cursor; the hand cursors are the only embodiment |

---

## 3. Core loops

### Moment to moment (seconds)
Drag across grass → blades bend and part → snip audio fires → clip particles spray → coins tick up. This already exists mechanically; only the coin tick is new.

Then, on the same gesture in sow mode: drag across cut ground → seed scatters → that patch will come back better than wild.

### Session (minutes)
Survey the field → cut what's ready → sow behind yourself → spend on gear, seed, or land → pan to newly opened ground → repeat. Cutting and sowing interleave, so the lap is never dead time waiting on regrowth. Session ends whenever the player likes; nothing is left in a bad state.

### Meta (hours to days)
Expand across the world → unlock biomes with higher-value species → deploy automation into plots you aren't personally tending → accumulate permanent soil richness across seasons.

---

## 4. The economy

### 4.1 Value model

The single most important rule in the game:

> **Grass is worth more the taller it is.**

```
cellValue = seedTierBaseValue × maturityMultiplier × biomeMultiplier × soilRichness
```

Cut grass **auto-sells on the spot** — coins tick up as you drag. No inventory, no cart, no trip to a barn. The one exception is mower output, which banks into per-plot silos (§5).

### 4.2 Two-stage growth

Growth happens in two visually distinct stages. This is what makes the rule work for both play styles.

**Stage 1 — Regrowth (0 → ~45 s).** Stubble returns to normal blade height. Fast, close to the current build's ~20 s regrowth feel. This is the active player's cycle.

**Stage 2 — Overgrowth (~45 s → ~12 min).** Grass continues *past* normal height into visibly overgrown territory — taller, seed heads, richer colour. Decelerating. This is what the absent player comes back to.

| Time since cut | Appearance | Value | Read |
|---|---|---|---|
| 0–10 s | Stubble | 0.15× | Just cut |
| **45 s** | **Full normal height** | **1.0×** | **Ready — the active-play target** |
| 2 min | Slightly over | 1.8× | |
| 5 min | Visibly tall | 3.0× | |
| 12 min+ | Overgrown, seed heads | **5.0× (cap)** | Fully mature |

**These are base values at `growthRate = 1.0`.** Growth rate is an upgradable stat (§4.9 axis B) that divides both stage durations:

```
stage1Duration = 45 s   / growthRate
capDuration    = 12 min / growthRate
```

| growthRate | Stage 1 (→1.0×) | Cap (→5.0×) |
|---|---|---|
| 1.0 (start) | 45 s | 12 min |
| 1.8 | 25 s | 6.7 min |
| 2.6 | 17 s | 4.6 min |
| 3.5 (max) | **13 s** | **3.4 min** |

Both stages scale together so the curve keeps its shape — the grass simply lives faster. **Floor the fully-upgraded stage 1 around 10–12 s.** Below that, grass is effectively always ready, maturity stops meaning anything, and the whole value model flattens into "cut constantly."

The curve decelerates deliberately. Consequences:

- **Active lapping earns ~3× the rate of patient harvesting** (1.33×/min vs 0.42×/min). Active play is the higher-rate option, as it should be.
- **Idle compensates with duration, not rate.** Thirty minutes of active play plus twenty-three hours of mowers both contribute meaningfully to a day's income. This is the hybrid model working as intended.
- **The cap makes absence safe.** A weekend away earns the same as fifteen minutes away. There is no optimal check-in schedule to solve for — which is what keeps this cozy instead of a scheduling problem.

### 4.3 Lap time is the primary tuning constant

> **A full circuit of the starting plot should take ≈ 45 s — the same time it takes cut grass to return to 1.0×.**

This single relationship is what makes active play work. Cut your way across the plot and by the time you arrive back at the start, it's ready again. The player never stands around waiting, and never has to think about timing — the geometry handles it.

Two things follow:

1. **Field size enforces the minimum harvest interval.** You physically cannot re-cut a cell faster than your lap time, so the value curve doesn't need to punish fast cutting. Geometry already does.
2. **Gear upgrades create demand for land.** Faster cutting shortens your lap until you start outrunning regrowth and hitting stubble. Buying land lengthens the lap and fixes it. Land purchases therefore have a *felt* purpose beyond a bigger number — they restore the rhythm your new gear broke.

Keep this ratio intact as gear and plots scale. If a lap ever gets meaningfully shorter than regrowth, active play degrades into waiting; that is the failure state this whole section exists to prevent.

### 4.4 Why this carries the design

- Visual height and value stay **coupled** — the player can see what a patch is worth, so nothing needs explaining
- It creates a genuine spatial decision: cut here now, or leave it and work elsewhere
- It rewards *looking* at the field, which is the reason the field was built
- Overgrown grass is legibly different from normal grass, so the offline reward reads instantly
- It is the offline-progress system and the active-play system at once

**Coupling is non-negotiable.** If value keeps climbing after the grass has visually stopped growing, the player is reading invisible state and the diegetic teaching in §10 collapses. Whatever the final numbers, height and value cap at the same moment.

### 4.5 Seed — the second verb

Cut ground **always regrows Wild grass for free.** A player who never sows still has a complete, working game. Sowing is how you make ground better than wild, and it's never an obligation.

**Sowing uses the same drag gesture as cutting**, on a mode toggle. It reuses the trail/brush system wholesale, so the second verb inherits the tactile quality of the first rather than becoming menu work.

The toggle drives a **cursor change** — the build already ships `Hand32.svg` and `Sci32.svg`, so a third sowing cursor slots straight into the existing custom-cursor system. This is the only input scheme that behaves identically on touch, where cutting is already a two-finger drag.

#### Seed tiers

Four tiers. **Higher tiers pay more but grow slower** — this tradeoff is the heart of the system.

| Tier | Stage 1 (→ready) | Cap time | Ready value | Cap value | Seed cost |
|---|---|---|---|---|---|
| **Wild** | 45 s | 12 min | 1 | 5 | free — regrows on its own |
| **Meadow** | 75 s | 20 min | 2 | 9 | low |
| **Heirloom** | 2.5 min | 40 min | 5 | 22 | mid |
| **Heritage** | 5 min | 80 min | 11 | 50 | high |

*(First-pass numbers at `growthRate = 1.0`, for tuning in Phase 1.5. Growth rate upgrades divide all durations as in §4.2.)*

#### Tiers are brackets; grass types live inside them

A **tier** is an economic bracket. Within each tier sit multiple **grass types**, which differ in silhouette, seed head, and one functional trait.

> **The dividing line: tier owns growth time and value. Type owns everything else.**

This constraint is what keeps the system legible. The tier system works because tier means exactly one thing — the fast/cheap ↔ slow/valuable dial of §4.5. If one Heirloom grew fast and another grew slow, tier would stop being a single readable axis and the dial would blur. So types never vary growth time or value; they vary traits *orthogonal* to the tier axis:

| Trait | Effect |
|---|---|
| Seed yield | Higher drop chance at every maturity |
| Density | More blades per cell — more clips, better tactile feedback |
| Resilience | More harvests before reverting to Wild |
| Weather affinity | Grows faster in rain, or tolerates drought |

**One trait per type**, describable in a sentence. Seed price varies with the trait, which self-balances — the better type costs more, so there's no dominant pick. Two types per tier at launch (8 total), expandable.

This is cheap content: a "type" is a parameter set — height/width/lean distributions, segment count, seed-head geometry — not modeled art. Biomes contribute their own types over time, so variety grows without multiplying balance work.

**Tiers must be distinguishable by silhouette, not palette.** Palette is already carrying time of day, weather, and biome; asking it to also encode seed tier will not survive a night rainstorm in the Bioluminescent biome. Height, blade width, curvature, and seed-head shape are the channels available. This needs to be solved visually *before* the economy is built on top of it — if a player can't tell Meadow from Heirloom at a glance from the locked camera, the entire sowing decision is invisible and the mechanic is dead.

#### Why this is the best mechanic in the design

**Seed tier is the player-facing dial between active and idle play.** Lapped at its own ready-time, each tier pays roughly comparably per minute — but the tier has to *match your lap length*:

- Plant **Heritage** on a small plot while actively lapping at 45 s and you arrive at unripe grass four times out of five. The game teaches you this without a word of text.
- Plant **Wild or Meadow** for tight, attentive sessions on ground you're circling constantly.
- Plant **Heirloom or Heritage** before you walk away, or on plots you've handed to mowers — their 80-minute cap is what makes an overnight absence worth something.

So the active/idle balance stops being a number the designer has to solve and becomes a decision the player makes every time they sow. Nobody is playing it wrong.

#### Seed comes from patience or from coins

| Source | Cost | Speed |
|---|---|---|
| Harvest fully-matured grass | Free | Slow — you must let a patch reach its cap |
| Buy from the shop | Coins | Instant |

**Any cut grass can drop seed of its own tier — the chance scales with maturity.**

| Maturity at cut | Seed drop chance |
|---|---|
| Ready (1.0×) | ~8% |
| Mid | ~30% |
| Near cap | ~70% |
| Full cap | 100% |

Superlinear, so patience is strongly rewarded without ever being *required*. This matters: a threshold rule would mean every fast lap felt like a wasted cut, which punishes exactly the active play style §4.3 exists to protect. A curve means every cut contributes something and patience is a lever, not a gate.

It also creates a clean bootstrapping loop. Buy a little Heirloom seed, sow it, let some reach cap, harvest seed, expand from there. Patient players farm their own supply; impatient players buy it. **Time or money, same input.**

#### Reversion

A sown cell holds its tier for a number of harvests (first pass: **3–5**), then **reverts directly to Wild** — not one tier at a time. Nature reclaims it.

Straight-to-Wild is the better rule on three counts: it's one line to explain, it's one field of state per cell rather than a degradation ladder, and the drop is sharp enough that maintenance genuinely matters — which is what makes the auto-sowing upgrade feel worth its price.

The cadence is still forgiving: you re-sow a plot every few laps, never every cell every time.

*Tuning question for Phase 1.5: is harvest-count the right unit, or should it be wall-clock time? Harvest-count is fairer to idle players, who accumulate fewer harvests.*

### 4.6 The offline reward is the field, not a popup

Standard idle games open with "You earned 12,400 while away!" We do not do this. The player returns to a **visibly overgrown, uncut field** and gets to harvest it. Same psychological payoff, delivered diegetically, at zero cost to the mood. Stage-2 overgrowth exists primarily to make this moment land.

### 4.7 Currency

**Coins are the only currency.** Seed is a consumable stock, not a parallel economy — it is bought with coins, spent by sowing, and tracked as four separate counts rather than as spendable wealth.

This matters for the HUD: one number is always visible (coins). Seed counts appear only in the sow interface, where they're relevant.

Magnitudes stay legible — if a number needs a suffix to be readable, the curve is wrong.

**Without prestige resets this matters more, not less.** Numbers now grow monotonically across the entire game with no cycle to bring them back down, so the full-game magnitude ceiling has to be designed up front rather than absorbed by resets. Pick the ceiling first, then fit the curves to it.

### 4.8 Cost curves

Research consensus across Cookie Clicker (1.15), Clicker Heroes (1.07), and AdVenture Capitalist (1.07–1.15) puts the satisfying band at **1.07–1.15**.

| Purchase class | Model | Growth |
|---|---|---|
| Gear (discrete, impactful, ~25–40 across the full game) | Hand-authored costs | n/a |
| Land plots | `cost = base × r^owned` | 1.13 |
| Mowers | `cost = base × r^owned` | 1.15 |
| Species/quality upgrades | Hand-authored, gated by biome | n/a |

**Pacing target:** a purchase roughly every 45–90 s in the first hour, stretching to 5–10 min deep into the game. Hand-author the gear tree; use curves only for repeatables.

### 4.9 The upgrade tree — four axes

Every upgrade belongs to exactly one axis.

**A · Hands** — ground covered per minute
- Cut width (`uBrushSize` already exists as a uniform)
- Cut speed — drag velocity sustainable before cuts start missing
- Reach — distance from cursor at which a cut registers

**B · Grass** — what a patch is worth and how fast it gets there
- **Growth rate** — compresses all maturity stages across every tier (§4.2)
- Density — blades per cell; the existing tier count constants
- Overgrowth ceiling — raises each tier's cap value
- Seed yield — chance/quantity of seed dropped by fully-matured grass
- Sow width — how much ground one sowing pass covers

Note that **seed tier is not an upgrade** — it's a per-sowing choice (§4.5). Axis B upgrades make *every* tier better; the tier you plant is a decision you re-make constantly. This keeps the most frequent choice in the game out of the upgrade tree, where it would have become a solved problem.

**C · Land** — how much ground exists
- Plots
- Biome access

**D · Machines** — idle throughput
- Mower count
- Mower speed and width
- Mower uptime

> **Design rule: no purchase is ever a mistake.** Every upgrade is a straightforward improvement. The axes interact (below) but never so that buying one makes another bad. If a player can regret a purchase, the tree is wrong — regret is anti-cozy.

#### Phase 1 set — three Hands, three Grass

The six upgrades that carry the first hour, before sowing exists. An even split so both axes are understood by the time seed arrives.

| Upgrade | Axis | Effect |
|---|---|---|
| **Wider Swath** | A | More ground covered per pass — raises `uBrushSize` |
| **Sharper Edge** | A | Cut faster without missing cells at speed |
| **Longer Reach** | A | Cuts register further from the cursor |
| **Richer Soil** | B | Growth rate — divides all maturity durations (§4.2) |
| **Denser Turf** | B | More blades per cell: more value, and more clips per cut |
| **Deeper Roots** | B | Raises the maturity cap value |

Two properties worth preserving as this list grows:

- **Every axis-A upgrade is felt in the hand immediately.** The player doesn't read that cutting got better, they feel it on the next drag. Front-load these.
- **Richer Soil teaches the lap-time relationship early.** Buying it shortens regrowth, which the player experiences as "the field keeps up with me now." That intuition is what makes land purchases legible later (§4.10).

Absolute costs are an output of Phase 1.5 tuning, not a design decision. The constraint is the pacing target in §4.8: a purchase every 45–90 s through the first hour.

### 4.10 Growth rate is the counterweight to land

§4.3 established the failure mode: upgrade your hands enough and your lap outruns regrowth, so you arrive at stubble. There are now **two** answers, and they're different playstyles rather than different efficiencies:

| | Effect | Feel |
|---|---|---|
| **More land (C)** | Lengthens the lap | A bigger world to roam. More total ground, more panning, more variety. |
| **Faster growth (B)** | Shortens regrowth | The same ground supports a tighter working area. Less panning, more cutting, a concentrated garden you know well. |

Neither is optimal; they're moods. Once the world spans many plots, lap length becomes a **player choice** anyway — you work a region you like and leave the rest to mowers — at which point growth rate is simply what makes a small region productive.

Two useful properties:

- **Growth rate can never break the rhythm.** The §4.3 failure is laps *shorter* than regrowth. Faster growth only ever moves away from that, so it's safe to upgrade freely and needs no balancing warnings.
- **It lifts idle income too.** A 6-min mower lap against a 12-min cap harvests ~3.2×; double growth and the same mower arrives at capped 5.0× grass, roughly +56% for free. Growth rate is the one axis that meaningfully serves both play styles.

**Over-cutting is soft-failed, not punished.** Arriving early yields immature grass at reduced value — never zero, never blocked. The stubble under your cursor is its own feedback, and the fix is whichever of B or C you feel like buying.

---

## 5. Automation — "the machine is slow"

Mowers are purchasable units that harvest a plot automatically.

*(Superseding v0.1: that draft kept manual cutting ahead by having mowers harvest at low maturity — "the machine is impatient." Under the compressed, decelerating curve in §4, frequent low-maturity cutting is the **highest**-rate strategy, so impatience would have made mowers optimal rather than inferior. The mechanism has to be throughput instead.)*

> **A mower covers ground far more slowly than a pair of hands.**

That single property does all the work, and it does it self-consistently:

| | Lap time (starting plot) | Maturity at harvest | Rate |
|---|---|---|---|
| Player | ~45 s | ~1.0× | **~1.33×/min** |
| Mower | ~6 min | ~3.2× (grass is overgrown by the time it arrives) | **~0.53×/min** |

The mower harvests *more valuable* grass and still earns roughly 40% of the player's rate, because it harvests so much less of it. One variable, easy to tune, no hidden penalty, and it survives changes to the maturity curve.

Secondary properties:
- Mowers work while the game is closed — this is the idle hook
- Mowers are visible and a little charming; catching one working when you pan is a small pleasure
- Mower upgrades improve **speed and coverage** — the same axis as the mechanism, so upgrading a mower always visibly means "it goes faster"
- A plot can hold several mowers; stacking them approaches but never reaches hand-cutting throughput

### 5.1 Mowers cut; they do not sow

Basic mowers harvest only. Sown ground under a mower reverts to Wild on the normal schedule (§4.5), so an unattended plot quietly becomes a Wild plot. That's not a punishment — it still earns — but it's a standing, legible reason to visit your fields personally.

**The Sower** is a separate, later, pricier unit that re-sows behind itself from a seed stock you stake to that plot. It's the upgrade that finally makes a plot run truly unattended, and it should feel like a significant purchase because it is.

This gives automation two distinct upgrade beats instead of one, and preserves pillar 1 through the midgame.

### 5.2 Silos

Mower output banks into a **per-plot silo** rather than auto-selling. Silos have a capacity, upgradable, and stop accepting when full.

This is the offline cap, and it's diegetic: nothing is ever lost, you simply stop accruing until you return and empty it. No hard timer, no "your last six hours didn't count," no popup doing arithmetic at you. A silo that's been full for a while is its own gentle nudge to come back, and a bigger silo is a legible thing to want.

Sizing rule of thumb: a starting silo should fill in roughly a normal night's absence, so the first upgrade is motivated by real experience rather than by a number on a shop card.

**Collection is automatic on pan.** Bringing a plot into view empties its silo, with coin motes flying to the counter. No clicks, no collect-all button, and it scales painlessly to a large world. It also does real design work: it makes the routine act of visiting your fields pay out, which reinforces §5.1's reason to go there in person. A silo sitting full because you never panned over is the intended gentle nudge, not a failure.

*Consider making collection radius an upgradable quality-of-life axis later — it sits on the persistent side of §7.1, so it survives a future prestige.*

**Design guard:** if playtesting shows players stationing mowers everywhere and never cutting, the speed ratio is wrong. The target feeling is "I let the machines handle the far fields so I can tend the good grass myself."

---

## 6. World structure

> **Revised in prototype:** free 2D panning replaced by **fixed screen-sized fields stacked vertically** — the field exactly fills the viewport and you scroll down to the next field, up to the previous. Simpler to build (no instance streaming across a continuous plane), and it keeps the camera genuinely locked, which §6.1 cares about most.
>
> **This breaks the §4.10 counterweight and replaces it with something better.** Buying land no longer lengthens your lap, because every field is one screen. Instead, the lap is `one-screen lap × fields you rotate through`. Measured: at Wider Swath lv8 a single field laps in 7.3 s against a 25 s regrowth (ratio 0.29 — badly outrunning), but rotating six owned fields laps in 43.6 s (ratio 1.75 — comfortable). So land still fixes the problem, just by giving you somewhere else to be rather than more ground in one place. It also makes scrolling between fields the natural rhythm of play, which is exactly what the scroll navigation wants. The prototype's stats panel reports both ratios.

### 6.1 Pannable continuous world

The camera **keeps its exact pose** — position `(0, 18, 4)`, look-at `(0, 1, -29)`, FOV 35 — and translates laterally across a world that grows as you buy land. It never pulls back.

This is non-negotiable and it's the reason: the current framing makes individual blades legible, with visible S-curves and tip gradients. Zooming out to show more land converts your best asset into noise. Panning gives the same "my world grew" feedback while every frame stays at the tuned scale.

### 6.2 Plots

The world is a grid of plots, each roughly one screen wide. Each plot has:
- An owned/unowned state
- A biome
- A per-cell growth grid (extending today's 48×48 `mowCells`)
- Zero or more stationed mowers

Unowned plots are visible at the edge of the frame as a soft haze or fence line — the player can always see where they're going next.

### 6.3 Biomes

Biomes are **regions of the continuous world**, not separate levels. Panning far enough in a direction transitions into new terrain. Each biome supplies:
- A grass species (geometry parameters: height range, width, lean, segment count)
- A palette set for day/night/rain (your existing 4-snapshot system, per biome)
- A base value multiplier
- An ambient audio bed
- Optional biome-specific weather

**The arc runs real → surreal → space.** Six biomes:

| # | Biome | Character | Notes |
|---|---|---|---|
| 1 | **Meadow** | Temperate fescue, soft green | The starting home. This is today's build. |
| 2 | **Barley** | Golden farmland, strong wind | Closest to the existing blade geometry and gust system. |
| 3 | **Wetland** | Reeds and pampas, mist, standing water | Tall plumes; a genuinely different silhouette. |
| 4 | **Bamboo** | Towering vertical stalks | Last of the real. Biggest geometry departure — segment counts and proportions all change. |
| 5 | **Bioluminescent** | Glowing, night-forward, fungal | First surreal step. **Reuses the existing firefly glow system**, so it's cheaper than it looks. |
| 6 | **Orbital** | Zero-g, floating blades, void | The finale. Wind and gravity assumptions in the vertex shader stop applying — expect this one to be its own project. |

Each biome supplies its own seed tier variants, palette set, audio bed, and value multiplier. The real→surreal turn at #5 is the game's one big tonal move; it should be earned and it should land.

Biome transitions in a continuous world need a blend zone. Budget for it; a hard seam will look broken. The Bamboo→Bioluminescent transition is both the hardest blend and the most important moment in the game — plan it deliberately rather than letting it fall out of the streaming system.

---

## 7. Endgame — no prestige

**The game must stand on its own without a reset mechanic.** Progression runs forward only: expand the world, unlock every biome and species, buy every piece of gear, reach a fully-tended world. Then the game becomes a sandbox you can return to and potter around in indefinitely.

### Why prestige is out (for now)

Prestige is the genre's purest min-max mechanic, and the cozy research is direct about optimization pressure being what degrades coziness. More practically: **a design that needs prestige to be satisfying is a design with a hole in it.** Building the arc to work without a reset forces the content, pacing, and upgrade tree to carry their own weight. If they can't, that's a problem worth discovering now rather than papering over with a treadmill.

### What this changes

| Area | Consequence |
|---|---|
| Content volume | Everything must be reachable in one run — no reset to stretch content across. Raises the bar on the gear tree and biome count. |
| Number magnitude | No cycles to bring numbers back down. Full-game ceiling must be designed up front (§4.7). |
| Pacing | The late game has to resolve rather than loop. Needs a real sense of completion. |
| Long tail | Shorter than a prestige design. Accept this; cozy games are forgiven for ending. |

### Deferred: prestige as an opt-in mode

For players who specifically want the treadmill, prestige returns post-launch as an **explicitly optional** mode — never the default, never required, never surfaced to players who haven't finished the base arc. The agricultural framing from v0.1 is worth keeping when that happens: let the field go to seed, winter passes, soil richness compounds, species and biomes persist. It reads as the year turning rather than as a reset, and it reuses the existing `applyWeather()` palette-transition architecture.

Design it later, against a finished game. Do not let it influence the core economy now.

### 7.1 Per-run vs persistent — decide now, use later

> **At launch there is no reset, so everything is persistent.** This taxonomy is a *save-schema* decision, not a live gameplay one.

Deciding it now is close to free and buys a lot: if the save file separates `run` state from `meta` state from day one, adding prestige post-launch is a data migration rather than a redesign. Getting this wrong means retrofitting the split across every system that touches progression.

**The four principles:**

1. **Purchased power resets.** Rebuying it *is* the run. Without this there's no run.
2. **Discovery persists.** Re-finding something you already found is tedium, not gameplay.
3. **Meta-multipliers persist.** This is the entire payoff of resetting.
4. **Convenience persists.** Never make a player re-earn quality of life. Pure friction, zero reward.

| State | Resets (`run`) | Persists (`meta`) | Principle |
|---|:---:|:---:|---|
| Currency | ● | | 1 |
| Cut width / speed / reach (axis A) | ● | | 1 |
| Growth rate (axis B) | ● | | 1 |
| Density, overgrowth ceiling (axis B) | ● | | 1 |
| Plots owned (axis C) | ● | | 1 |
| Mowers — count, speed, width (axis D) | ● | | 1 |
| Sale price / market upgrades | ● | | 1 |
| Seed stock on hand (all four tiers) | ● | | 1 |
| Per-cell sown tier | ● | | 1 |
| Silo contents and capacity | ● | | 1 |
| Sower units | ● | | 1 |
| Seed tiers unlocked for purchase | | ● | 2 |
| Biomes discovered / map revealed | | ● | 2 |
| **Soil richness** | | ● | 3 |
| Pan speed, overview map, auto-collect | | ● | 4 |
| Cosmetics, palettes, unlocked weather | | ● | 4 |
| Settings, quality tier, keybinds | | ● | 4 |
| Statistics, totals, playtime | | ● | 4 |

**Soil richness is the only meta-multiplier**, and it should multiply **value, not growth**. A persistent growth multiplier would compound with axis B and quietly erode the §4.3 lap-time rhythm across runs; a value multiplier leaves all timing untouched and only makes the same actions pay more. Keep the rhythm tuning in exactly one place.

**Edge cases worth ruling on before writing the schema:**
- Currently-equipped species on each plot — resets with the plot, but the *unlock* persists
- Mower positions — reset (the mowers are gone)
- In-progress grass maturity — resets to stubble; winter cleared the field
- Tutorial/first-time-seen flags — persist, always

### Seasons as atmosphere (unrelated, still worth having)

Decoupled from any reset mechanic, seasonal *visuals* remain cheap and lovely — the 2D palette lerp already in the build extends naturally to a season axis. Purely cosmetic, plus perhaps species availability. **No growth-rate penalty in any season** — that would be a punishment mechanic, which pillar 3 rules out.

---

## 8. Presentation modes

Two modes, sharing one simulation, differing in fidelity and framing.

### Fidelity mode (fullscreen)
Today's build. Full blade counts, tight camera, all effects. For focused 20–60 minute sessions.

### Companion mode (windowed)
A small window the player keeps at the edge of their screen while working. This is the commercial gimmick — it is what made Rusty's Retirement legible to buyers — and it comes with a hard constraint:

> **An idle game people leave open for hours has a completely different performance budget than a toy people open for three minutes.**

At 295k blades and ~1.37M triangles you will spin fans and drain batteries, which produces refund-grade reviews. Companion mode requires:

| Lever | Target |
|---|---|
| Blade count | 15–25k (roughly 5–8% of fidelity mode) |
| DPR | 1.0, possibly lower |
| Frame rate | Capped 30 fps, or lower when unfocused |
| Rain streaks | 2–5k instead of 50k |
| Fireflies | Reduced population, no glow instances |
| Unfocused behaviour | Explicit low-power path — do not rely on rAF throttling alone |

Companion mode should still be *pretty*. It is a diorama, not a downgrade — frame it tighter so fewer blades fill more of the window.

### Quality tiers
Expose Low / Medium / High / Ultra covering blade counts, rain density, firefly counts, DPR, and shadow/haze work. Default by detected GPU capability. Your existing dev panel already tunes most of these live — promoting it to a real settings menu is mostly plumbing.

---

## 9. UI and the aesthetic contract

The field is full-bleed and beautiful. A conventional idle-game shop panel would wreck it.

**Persistent HUD:** coins, seed counts, and a shop button. Both currencies stay visible in *both* modes — they do not swap with the cut/sow toggle. Mode-swapping HUD elements read as unstable, and the sow decision needs seed stock visible while you're still cutting, since that's when you're deciding what to sow next.

The seed strip only appears once sowing is unlocked, so the opening minutes stay as clean as today's build.

Small, cornered, low opacity, fades further when idle.

**Launch:** the field renders immediately with the title and a Play prompt over the top, fading on first input. Keeps the wordless reveal that makes the current build feel special, while still giving a paid release the front door players look for. Save, settings, and quit live behind an icon button, not a separate screen.

**Everything else is summoned.** Shop, upgrades, map, settings all appear on demand and **dismiss completely** — a full session must be playable with nothing on screen. Extend the existing icon-button + morphing info-card pattern rather than introducing a new UI language; it's the cheapest path to something that already feels like this game.

**Cut feedback — coin motes, not floating numbers.** Cutting throws small glinting particles that arc toward the coin counter. This reuses the existing 1200-slot clip pool, gives strong moment-to-moment payoff with zero text on screen, and keeps the field clean. Floating `+7`s would teach the maturity curve marginally faster and make a beautiful field look like a mobile game; motes are worth the trade.

*Watch mote density.* Clip particles already spray on every cut — motes are additive on top of that. If it reads as busy, cut motes to a sampled subset rather than one per cell.

**Diegetic where possible:**
- Grass maturity is communicated by grass height, not a number
- Plot ownership by fence lines or haze, not a map overlay
- Mower status by watching the mower
- Time of day and weather by the world itself, as they already are

The player should be able to play a full session with no panel open.

---

## 10. First ten minutes

The most important ten minutes in a paid cozy game. No tutorial text.

| Time | Beat |
|---|---|
| 0:00 | Field. No UI at all. Cursor bends grass. Let it breathe. |
| 0:20 | Cursor changes to scissors on hold; first cut. Snip, clips, satisfaction. |
| 0:40 | Currency counter fades in, small, corner. First coins. |
| 1:00 | First patch they cut has visibly regrown, on its own. The loop is legible without a word of text. |
| 1:30 | First gear upgrade affordable — wider cut. Immediate, tactile improvement. |
| 3:00 | A neglected corner has grown *past* normal height. Player notices tall grass pays more. **Taught by observation, never stated.** |
| 4:30 | First seed affordable. Sow mode introduced — same drag, new verb. Meadow seed on a patch of Wild ground. |
| 6:00 | That patch comes back visibly better than the wild grass around it. The comparison is the tutorial. |
| 5:00 | First plot affordable. Camera pans for the first time — the reveal that the world is bigger. |
| 8:00 | First mower. It keeps working after you close the game. |
| 10:00 | Weather surfaces as mechanical: rain accelerates growth. |

---

## 11. Technical implications

What has to change in `index.html`. Ordered roughly by risk.

| # | Work | Notes |
|---|---|---|
| 1 | **Grass instance streaming** | 295k blades currently cover one screen. A pannable multi-plot world must allocate instances to the visible window and recycle them on pan. Biggest single refactor in the plan. |
| 2 | **Dynamic field bounds** | `fieldMinX/MaxX/MinZ/MaxZ` are computed once at init and feed grass, trail, and mow UVs via `uFieldMinX/Z` and `uFieldInvW/D`. All of this must become per-plot or camera-relative. |
| 3 | **Wall-clock growth state** | `mowElapsed` is frame-accumulated. Offline growth needs `Date.now()` deltas, persisted per cell, with clamping against clock manipulation. |
| 4 | **Persistence layer** | None exists today. Save: currency, gear, plots, mower positions/state, per-cell cut timestamps, soil richness, settings. localStorage for web, file-backed for the Steam build. **Split the schema into `run` and `meta` from the first commit** per §7.1 — everything persists at launch, but the boundary must exist so prestige is later a migration, not a rewrite. |
| 5 | **Packaging** | Single 143KB HTML importing Three.js from esm.sh will not ship on Steam — needs offline-capable bundling and an Electron or Tauri wrapper. |
| 6 | **Modularization** | 143KB single file becomes unmanageable with an economy, upgrade tree, save system, and settings. Needs a bundler and real module boundaries. |
| 7 | **Two-stage growth** | Current regrowth is a single `safeDelta / 20.0` decay to baseline height. Needs a second stage driving `aHeight` *above* 1.0 into overgrowth, with value read from the same value the shader uses — height and worth must not diverge (§4.4). |
| 7b | **Per-cell seed tier** | `mowCells` currently stores one timestamp per cell. It needs to become a struct: cut timestamp, sown tier, harvests-since-sowing. Four tiers means four growth curves resolved per cell, and the tier must reach the shader so tiers look visually distinct. |
| 7c | **Sow mode** | A second brush mode on the existing trail/mow ping-pong RT infrastructure. Mechanically close to `renderMowPass` but writing tier instead of cut state — the cheapest major feature in this list. |
| 8 | **Seasonal palettes** *(optional)* | Extend the existing `applyWeather()` 2D bilinear palette lerp to include a season axis. Cosmetic only. Cheap, high visual payoff, cut freely if time is short. |
| 9 | **Quality tiers** | Promote the dev panel's live-tuning knobs into a real settings menu with GPU-based defaults. |
| 10 | **Companion mode** | Second camera framing, second perf profile, window management. |
| 11 | **Biome blend zones** | Continuous world needs terrain/palette transitions that don't seam. |

### Housekeeping first
- The uncommitted `grassMaterial.side` change from `DoubleSide` → `FrontSide` contradicts `context.md`, which records it as reverted for causing visible culling artefacts. Re-test or revert before building on top of it.
- No `.gitignore` — `.DS_Store` and `node_modules` are polluting status.
- The uncommitted `uMowActive` / `uTrailActive` uniform gating is a sound optimization consistent with the documented perf work.

---

## 12. Risks

| Risk | Severity | Mitigation |
|---|---|---|
| Economy destroys the toy's intrinsic appeal | **Critical** | Prototype the loop in the current single field first. If the field is less fun to touch with money attached, stop and rethink before building world systems. |
| Thermals/battery in companion mode | **High** | Hard perf budget from day one, not a late optimization pass. |
| Instance streaming complexity | **High** | Prototype panning across two plots before committing to biomes. |
| Lap time drifts out of sync with regrowth as gear scales | **High** | The failure mode §4.3 exists to prevent — fast gear on a small plot turns active play back into waiting. Instrument lap time vs regrowth and re-check at every gear tier, not just at launch. |
| No prestige means a shorter long tail than genre norms | **Medium** | Accepted deliberately. Cozy games are forgiven for ending. Revisit as an optional mode post-launch if the audience asks. |
| Content must carry the full arc with no reset to stretch it | **Medium** | Raises the bar on gear tree depth and biome count. Budget for it now rather than discovering the gap in late production. |
| No character hurts Steam page conversion | **Medium** | Lean the capsule art on the field itself and on the hand cursors as embodiment. Consider mowers as incidental mascots. |
| Scope — commercial + expansion + biomes is the largest version of every fork | **Medium** | Phase it (below). Rusty's Retirement began as a two-week prototype that proved the loop first. |
| Marketing runway | **Medium** | Rusty's launched on ~140k wishlists off well-timed festival exposure. Steam page and wishlist campaign need to start long before the game is done. |

---

## 13. Phasing

**Phase 0 — Housekeeping.** `.gitignore`, resolve the `FrontSide` question, commit the WIP.

**Phase 1 — Prove the loop.** Single existing field. Two-stage growth, maturity-based value, auto-sell, coins, 5–6 gear upgrades across axes A and B (including growth rate), localStorage save with the `run`/`meta` split in place. Wild grass only — **no sowing yet.** No panning, no biomes, no mowers. *Gate: is the toy better or worse with money in it?*

**Phase 1.5 — Tune the rhythm.** Dial lap time against regrowth until continuous active play feels good with zero dead time, then verify it still holds at max cut speed and at max growth rate independently. Cheap, and everything downstream inherits these numbers. *Gate: can you cut for ten minutes straight without ever waiting on grass?*

**Phase 1.75 — The second verb.** Sow mode on the existing brush infrastructure, all four seed tiers, seed drops from matured grass, reversion. This is where the design's best idea either proves out or doesn't. *Gate: does choosing a seed tier feel like an interesting decision, or like homework?*

**Phase 2 — Automation.** Mowers, differentiated by coverage speed. Offline growth on wall-clock time. *Gate: does manual cutting still feel worth doing?*

**Phase 3 — The world.** Instance streaming, dynamic field bounds, panning, plot purchase. Highest technical risk; prototype across two plots before scaling.

**Phase 4 — Biomes.** 4–5 regions with species, palettes, audio, blend zones.

**Phase 5 — Resolve the arc.** Late-game pacing, a real sense of completion, sandbox free-play after. This is the work prestige would otherwise have hidden.

**Phase 6 — Ship.** Quality tiers, companion mode, settings, packaging, Steam integration.

**Post-launch (optional).** Seasonal palettes; prestige mode if the audience wants it.

---

## 14. Prototype findings

`prototype.html` is a lo-fi, top-down, colour-coded build of the full loop — cutting, sowing, all four tiers, upgrades, land, mowers, silos, save. Built to tune feel before touching the renderer. Two things it measured that paper couldn't:

**The paper growth times were ~2× too slow.** §4.2's 45 s Wild ready-time was set against an imagined lap. The prototype's live lap readout shows a screenful of grass laps in **~24 s**, so the player was outrunning regrowth at a ratio of **0.31 before buying a single upgrade** — the §4.3 failure mode present from the first second of play. Wild ready is now **25 s**, cap **480 s**, with the other tiers scaled to match, landing the base ratio at 0.96. The whole tier table should be treated as calibrated-against-measurement, not authored.

**`requestAnimationFrame` stops dead in a hidden tab.** Discovered when the loop silently froze during testing. This directly affects companion mode (§8): a game meant to keep running while the player works on something else **cannot drive its simulation from rAF**. It needs a wall-clock tick — `setInterval`, a Web Worker, or catch-up integration from `Date.now()` deltas — with rAF used only for rendering when visible. Worth deciding early; it shapes how the update loop is structured.

Measured at base gear, no upgrades: hand **~95 coins/s** vs two mowers **~21 coins/s** — hand beats machine by **4.6×**, comfortably above the §5 target. Seed conservation, tier reversion, and save roundtrip all verify exactly.

### Dormancy changes the rhythm (added)

Cut ground now sits **dormant for 60 s** before Wild even begins growing. Sowing skips dormancy entirely — you actively planted, the ground isn't recovering — which quietly gives seed a second reason to exist beyond value: **it buys back a minute.**

The balance consequence is large and deliberate. Effective regrowth is now `60 s dormant + 25 s to ready = 85 s` against a **26 s** single-field lap, so one field alone sits at ratio **0.31**. Dormancy therefore *forces* the multi-field rotation the scroll navigation was built for — roughly **four fields** are needed to sustain continuous cutting (4 × 26 s = 104 s ≥ 85 s). Land is no longer merely nice to own; it is the only way to keep your hands busy.

### Mowers seek, they don't sweep (added)

Mowers were a serpentine line-by-line sweep that cut everything including stubble. They are now **agents that seek the nearest mature cell**, ignore anything below its tier's ready value, and claim targets so no two ever share one or stack on the same square. This makes **travel speed** a real upgrade axis (Geared Wheels), and it reads clearly on screen — mowers visibly park at the edge of a dormant patch waiting for it to come back.

### Wild is now near-worthless (added)

Wild dropped from `ready 1 / cap 5` to `ready 0.2 / cap 1` — a 5× cut. A fully mature wild cell pays **1 coin**.

**This overturns §4.5's "a player who never sows still has a complete, working game."** Wild is no longer a viable income source; it is the raw material you sow *onto*. Sowing moves from optional enrichment to the actual economy, and the pillar-3 promise that nothing is required now holds only in the weak sense that nothing punishes you. Worth deciding whether that's the intended shape before it hardens — the alternative is to keep Wild low but not negligible, so neglect is merely inefficient rather than pointless.

### Sowing only ever touches Wild ground (added)

Previously sowing re-charged whenever the brush passed back over land you'd already sown, and a newly armed tier would overwrite an older planting. Both are gone: **a cell that is not Wild cannot be sown at all.**

Consequences worth knowing:
- Dragging back over your own work costs nothing and changes nothing.
- You cannot upgrade a Meadow patch to Heritage directly. It has to run out its harvests and revert to Wild first, which makes tier choice a **commitment** rather than a repaintable layer — a meaningful strengthening of the §4.5 decision.
- The Sower's existing `tier === 0` check was already consistent with this.

### Sowing auto-buys (added)

Running out of seed mid-pass used to stop you dead and send you to the shop. Sowing now buys the armed tier automatically from coins as it goes, and only fails when you genuinely can't afford it. Removes a chore without removing the cost.

---

## 15. Revised loop — v0.4

This section supersedes the scattered notes in §14 and the parts of §4–6 it contradicts. It is the current design.

### 15.1 One cut, one sow

Harvesting a sown cell takes the crop and returns the ground to **Wild**. Re-sow to replant, or leave it.

The `cuts till wild` counter is gone. A cell is now just *what's growing on it* and *when it was last cut* — no hidden per-cell state the player has to track, and no amortisation to explain. Profit per cell is simply harvest value minus seed cost.

The two verbs now interleave: cut a swath, sow it behind you, move on. By the time you've sown, the first stretch is growing. That fills the gap that used to be dead time.

**Seed prices need dividing by roughly 5**, since they were priced to amortise across five harvests. At today's numbers Heritage would cost 50 to return 50 — exactly break-even.

### 15.2 Wild is a safety net, not an income source

Wild exists so that a player who runs out of money cannot soft-lock. It is deliberately a trickle, not a living.

This makes ground recovery long — **120–180s** — and that is fine, because of the following.

### 15.3 Recovery belongs to the ground, and never touches the main loop

Recovery is a property of the soil, so it is **flat across all tiers**. Sowing sets the cell's clock past it, so a sown cell never experiences recovery at all. The two paths separate completely:

| Path | Sequence |
|---|---|
| **Sowing** | cut → sow → grows at the tier's own speed. Recovery never enters it. |
| **Fallback** | cut → don't sow → wait out recovery → Wild trickles back. |

Three consequences, all good:

- **The tier spread is preserved in full.** A flat constant added to every tier would compress the 6.7× Wild→Heritage range down to 2.7×, which is what made tiers feel like they ripened at the same time. Because sown grass skips recovery entirely, the full spread survives however long recovery is.
- **Richer Soil stops being damped.** It was delivering a 21% improvement from a 3.64× multiplier because the unscaled dormancy constant dominated the cycle. With recovery off the main loop it scales the whole growing stage cleanly.
- **Rotation pressure comes from the seed you chose, not a global constant.** Plant Meadow and one field sustains you; plant Heritage and you'll want three or four. The player sets their own pace by what they sow.

### 15.4 Machines cut and re-sow, as one unit

The separate Sower is merged into the mower. Because one cut strips ground to Wild, a mower that couldn't re-sow would degrade a field to pennies after a single pass — automation would actively damage your land.

- **Global fleet.** You own N machines and assign them across fields freely, at no cost. Buying a field never means re-buying machinery.
- **Pause**, so a field you want to hand-tend stays untouched.
- **Player-set harvest threshold** — cut at X% maturity. Low for volume, high for value.

That threshold is load-bearing. Machines currently cut at *ready*, which on Heritage land means harvesting 11 where 50 was available — roughly half the achievable throughput, and near-zero margin after seed cost. **The active/idle dial cannot work while machines harvest at ready**, because it makes high tiers bad everywhere. Fixed, the dial works as designed: low tiers for the field in front of you, high tiers for the fields you've handed to machines.

### 15.5 Seed stays a choice, and the choice gets surfaced

Net of seed cost, over a cell's life, coins per second:

| Tier | Lapped at ready | Lapped at full maturity |
|---|---|---|
| Meadow | 0.0177 | 0.0102 |
| Heirloom | **0.0236** | 0.0123 |
| Heritage | 0.0044 | 0.0123 |

There is genuine depth here — Heritage is the *worst* option played actively, and the optimum is the middle tier played fast. But nothing in the game shows coins-per-second, so a player sees "bigger numbers, costs more" and reasonably concludes higher is better.

**Superseded in v0.6.** The coins/min figure was removed from player-facing UI in favour of the raw inputs — what a ripe patch **sells** for, how long it **grows**, and how much **seed** you hold. A derived score answers the question for the player; the inputs let them answer it themselves, and they don't go stale when a biome or fertilizer bonus applies that the formula didn't know about. Coins/min survives only in the dev panel, where it's a tuning instrument rather than advice.

Separately: tiers still differ on **one axis dressed as two** — speed and value are perfectly correlated, so it reads as a ladder. Giving tiers orthogonal traits (one self-sustains on seed drops, one drops none and must be bought, one tolerates neglect) would make the choice legible without arithmetic. Still open.

### 15.6 Land

- **Better on arrival.** Each field down is ~15–25% richer, with a larger jump every few fields as a new biome begins. Descending is progression, not repetition — and it fixes the "new land is an empty obligation" feeling that the Wild nerf created.
- **Snapped screens**, one field per viewport. The transition animates as a **cube rotating around one axis**, to sell fields as separate rooms rather than a continuous strip.

### 15.7 Fertilizer

A **consumable third brush mode**: spread it on ground you choose to raise the yield of whatever is sown there. Its original job — shortening recovery — is worthless now that recovery only affects the broke path, so it operates on the main loop instead. Sits alongside seed as a second, finer spatial investment.

### 15.8 Onboarding

Sowing must be taught **early and unmissably** — prompted the moment the player has cut a meaningful patch, well before they could strip the opening field. A new player who clears the field without knowing about seed faces three minutes of bare ground, which is a first-session quit risk. Fix it in onboarding, not by softening the recovery number.

---

## 16. Species — the roster (v0.5)

Supersedes the four-tier model in §4.5 and §15.5.

### 16.1 Rarity IS the bracket

Common · Uncommon · Rare · Epic · Legendary, replacing the bespoke Wild→Heritage ladder. The words are instantly readable in a way invented tier names are not, and that recognisability is worth real money in a genre players already know.

The earlier objection to rarity was that it would be a **second ladder running parallel** to the tiers. That objection dies once rarity simply *is* the bracket — there is only ever one ordering. Rarity owns the economic bracket; species inside a bracket are sidegrades carrying orthogonal traits.

| Bracket | Colour | Species |
|---|---|---|
| **Common** | green | Wild, Fescue, Timothy, Ryegrass, Bentgrass |
| **Rare** | blue | Barley, Foxtail, Reed |
| **Epic** | violet | Pampas, Bamboo |
| **Legendary** | gold | Fenglow, Nullgrass |

Four brackets, not five. Uncommon was folded into Common, and **Common is green rather than white** — white only ever made sense as an inherited MMO convention, and in a game about grass it reads as dead. Green is the honest colour for "ordinary grass," which leaves the ladder as green → blue → violet → gold.

### 16.2 The field encodes ripeness. Nothing else.

Neither rarity nor species colours the grass.

**Rarity can't**, because its palette fights the subject — white grass reads as dead, blue as water, gold as dying. **Species can't either**, because a field wearing twelve hues stops reading as a field. Both were tried on paper and both fail for the same underlying reason: the ground is a *place*, not a data channel.

So the field shows one plausible plant whose colour moves with ripeness — young growth yellower and paler, ripe growth deeper and more saturated — over bare earth. That is the entire world palette.

**Rarity lives in the UI**: a coloured dot and label on picker rows, shop cards, and the inspector. The seed picker groups by bracket and lists three columns — `sells · grows · seed` — with no pace-relative framing anywhere.

**Species lives in two places**: the UI, and an on-demand **planting overlay**. Switching to Sow tints the field by species so you can see your layout at the moment you're deciding where to plant; switching back to Cut restores the natural view. Diagnostic when wanted, invisible when not — which is why `mapHue` exists on each species and is used by nothing else.

### 16.3 No renderer makes twelve species glanceable

Don't design as though one will. The layers that do work:

- **Glanceable:** ripeness, and bare vs growing. That's it, by choice.
- **On demand:** the sow-mode planting overlay.
- **On inspection:** hover names the species, its bracket, and its character. In the real Three.js build, near-field blades additionally carry silhouette — height, width, curl, seed head — since a species there is a parameter set, not new art.

On the 3D question specifically: the prototype should **not** move to 3D. Its value is that the whole economy runs headlessly in Node and can be measured; a 3D rebuild costs that and buys nothing for tuning. `index.html` already is the 3D engine, and it can express the roster when the loop is settled.

### 16.4 The roster

Each species exists because it *plays* differently. There is a rough power gradient — later species have higher ceilings — but **ready time rises with value**, so the surfaced coins/min table still picks different winners at different lap lengths.

| Species | Role |
|---|---|
| Wild | Safety net. A trickle, not a living. |
| Fescue | Workhorse. Fast, cheap, low value. |
| Timothy | Seed engine — drops ×2.6 seed. Plant it to fund planting. |
| Ryegrass | The control. No gimmick; the baseline others are judged against. |
| Bentgrass | Front-loaded (`shape 0.18`) — 86% of value at 25% through its window. Machines love it. |
| Barley | Cash crop. High coin, ×0.1 seed — a money sink you keep buying. |
| Foxtail | Back-loaded (`shape 1.9`) — ×12 for waiting to full ripeness vs Ryegrass's ×4.1. Machines cut it far too early. |
| Reed | Wetland native. #4 in a Meadow field, #1 in its own. |
| Pampas | Fertilizer sponge — ×3.4 fed, where Ryegrass manages ×1.75. |
| Bamboo | Absence crop. Too slow to lap; plant before you leave. |
| Fenglow | Bioluminescent native. The first thing you grow that isn't quite a plant. |
| Nullgrass | Endgame. Ignores the soil — recovery time doesn't apply to it. |

**`shape` is the key new parameter.** Below 1 it front-loads the ripening climb (plateaus early, machine-friendly); above 1 it back-loads it (rewards cutting at exactly the right moment, wasted on machines). It turns the machine/hand split into a property of the plant rather than a slider.

### 16.5 Six species never top the flat table — and that's correct

Reed, Pampas, Fenglow, Timothy, Foxtail and Fescue never win the raw coins/min ranking. They are **conditional winners** the flat table can't see: Reed needs its biome, Pampas needs feeding, Foxtail needs patience, Timothy pays in seed rather than coins. Verified individually in context — each wins decisively in the situation it was designed for.

This is a **UI honesty problem, not a balance one**: a headline number that ignores the condition makes a good species look bad. Returned seed is now folded into the rate so self-seeders read correctly. Biome and fertilizer bonuses still are not, and want surfacing.

### 16.6 Acquisition

Staples are **bought** so a player is never stuck; specialists are **discovered** by meeting a condition that teaches the thing they're good at:

| Species | Unlocked by |
|---|---|
| Bentgrass | 400 harvests at 90%+ ripeness |
| Foxtail | 120 harvests at *full* ripeness |
| Pampas | Feeding 300 patches |
| Reed | 250 harvests in the Wetland |
| Fenglow | 200 harvests in the Bioluminescent fields |

Each condition is the behaviour the species rewards — you discover Foxtail by already having learned to wait.

---

## 17. Sowing rework — v0.7

Supersedes §15.1–15.3 (one cut / one sow, recovery, Wild-as-safety-net) and the fertilizer parts of §15.7.

### 17.1 The diagnosis

Sowing was **100% obligation and 0% decision**. Cut a swath, Tab, re-trace the identical path, Tab, repeat — same species, same place, always correct. The lap-time calculation literally read `passes × 2 — a lap is now cut + sow`: sowing doubled the labour of every lap and added no choice at all.

The root cause was that **cutting destroyed information**. A Fescue patch became Wild the moment you harvested it, and sowing existed only to repair the damage you'd just done.

The override confusion was the same bug wearing a different hat. Because sowing only worked on Wild ground, dragging over your own planting failed silently, you couldn't upgrade a patch without cutting it first, and there was no way to see what was planted where.

### 17.2 Cutting takes the crop, not the plant

**The plant stays in the ground.** Cut it, it regrows as itself on its own timer, for free. Seed is spent only to *change* what a patch grows.

| | Before | Now |
|---|---|---|
| Sowing is | required after every cut | done when you want something different |
| Decision content | none | all of it |
| Override rule | never allowed, silently | always allowed — its only purpose |
| Lap cost | ×2 | ×1 |
| Seed is | a running cost | a capital cost |

The override question dissolves rather than getting answered: you only sow deliberately, so sowing always replaces. All that's needed is *seeing what you're about to replace* — a held key shows the species overlay in any mode.

### 17.3 What this deletes

**Recovery (`recoverySec`) — gone entirely.** The bare stage existed so cut ground had somewhere to go before Wild crept back. Cut ground is never empty now. The anti-softlock reasoning goes with it: nothing can take your grass away, so there's no floor to catch you.

**Fertilizer — gone.** Feed mode, `fertBoost`, `fertCost`, the per-cell `fert` array. Back to two verbs: Cut and Sow.

**Machine re-sowing — gone.** Machines were merged with Sowers only because cutting stripped ground to Wild. Ground now replants itself, so machines simply cut.

### 17.4 Seed becomes the progression gate

Seed only buys **conversions**. A field is ~6,400 cells, so converting one costs `cells × seedCost` — roughly 42,000 for Bamboo, 96,000 for Nullgrass. Substantial and meaningful.

- **Common seed is buyable** so you can never stall.
- **Rare and above must be farmed** from harvests. This is what makes seed a genuine gate rather than a coin gate, and it gives drop rates, Timothy, and harvesting at full ripeness real weight.
- **Conversions are paid as you drag**, with a live running total in the HUD.

Two species roles sharpen as a result:

- **Timothy becomes infrastructure.** A patch kept purely to farm the seed that funds converting land elsewhere. Its ×2.6 yield stops being a curiosity.
- **Barley becomes pure coin.** At ×0.1 seed it gives almost nothing toward expansion — income that doesn't compound into estate growth.

**Bootstrapping:** acquiring a species grants a starter packet of its seed (~200–500), enough for a first patch you then grow out to farm more. Otherwise farmed-only seed is a chicken-and-egg trap.

**Pleasant accident worth preserving:** at `seedExp 1.6` a full-ripeness harvest drops roughly one seed per cell, so **harvesting a field at full ripeness funds converting one field of the same species.** Expansion is naturally paced by patient harvesting.

### 17.5 Two species lose their identity to the deletions

**Pampas** was defined entirely by fertilizer response. Proposed replacement: it **grows faster in large contiguous blocks** — "answers to space" rather than to feeding. That restores a spatial consideration the game otherwise loses with fertilizer, and it's an axis nothing else uses. *Needs confirming before build.*

**Nullgrass** was "ignores the soil — recovery doesn't apply to it," and recovery no longer exists. Proposed replacement: it **ignores biome, always counting as native** and taking the ×1.6 bonus wherever it's planted. Keeps the "grows without reference to the ground" line intact and makes it a genuine endgame universal.

The **`fertUsed` discovery condition** for Pampas also needs replacing.

### 17.6 Knock-ons to check when building

- Onboarding toast still says "cut ground goes bare for 150s" — rewrite.
- `recoveryFrac` and the brown bare-ground colour leave the renderer; the field is always grass.
- A freshly cut cell now renders as very dark green rather than earth, which should read as "just cut".
- New land starts Wild — a trickle until converted. That preserves the anti-softlock property without needing recovery.
- After conversion, income is **pure profit**. All economic pressure now sits on purchase prices; mid-game tension depends entirely on land, machine, upgrade, and seed costs.

---

## 18. Land, environment and the journey — v0.9

Replaces the `×1.15 per field` formula in §15.6 and the six-biome sketch in §6.3.

### 18.1 A plot is a problem with several defensible answers

Land was a multiplier, not a place. Now **every plot applies environmental penalties**, and progressing means solving them — which also gives fertilizer, deleted in §17 for being a meaningless +75%, a real job as the specific answer to poor soil.

The trap to avoid is one-species-per-plot: that's a lookup, not a decision. The fix is that **effects must not scale everything uniformly.** When an effect hits `ready` value, `cap` value, growth speed, and seed yield *differently*, each plot becomes a question about what *kind* of grass suits it — and there are usually two or three live answers.

| Environment | Punishes | So it favours |
|---|---|---|
| Cold / low light — growth ↓ | slow species; a 57-min Bamboo becomes two hours | **fast** species, or heavy heating |
| Waterlogged — ceiling ↓ | back-loaded species; Foxtail's payoff is at the cap | **front-loaded** grass |
| Poor soil — *ready* ↓↓, cap untouched | fast lapping; early value is gutted | **patient** species |
| Drought — growth ↓↓, value ↑ | anything lapped often | **high-cap** species |
| Wind — seed ↓ | your seed supply | **self-seeders**, or bought species |
| Heat — growth ↑, value ↓ | value per patch | **cheap fast** species, churning volume |
| Low gravity — ceiling ↑ | nothing | **back-loaded** grass |
| Radiation — seed ↓↓, mutation ↑ | propagation | whatever you'll sacrifice to farm mutations |

Poor soil wants patience; waterlogged punishes it. **Two plots, opposite answers, one roster.** Depth comes from effects being non-uniform, not from more plants.

Constraint from pillar 3: effects are **drags on efficiency, never destruction**. Target ~35–50% of solved output — clearly worth fixing, still workable meanwhile.

### 18.2 The nine plots

Each carries 2–3 deliberately interacting effects. Counters install per plot, in **tiers** (cloche → heated soil → greenhouse), so severity is a spending dial rather than a yes/no.

| # | Plot | Effects | Tension it creates |
|---|---|---|---|
| 1 | **Backyard** | none — physically smaller than the rest | Home. The tutorial. |
| 2 | **The Meadow** | rich soil | A gift. Teaches that plots differ, kindly. |
| 3 | **Riverbank** | waterlogged, abundant water | Fast growth but a low ceiling — front-loaded grass, or drainage |
| 4 | **Chalk Hill** | poor thin soil, good light | Early value gutted; wait for the cap, or compost |
| 5 | **The Moor** | cold, wind | Slow growth *and* a starved seed supply — two problems wanting different answers |
| 6 | **Dust Plain** | drought, mineral-rich | Barely grows, pays enormously. The patient player's plot. |
| 7 | **Exclusion Zone** | radiation, abandoned rich soil | Rich ground you can't propagate on. Shield it, or farm the mutations. |
| 8 | **Orbital Farm** | no soil, constant light, low gravity | Nothing grows without feed; if it does, the ceiling is the highest anywhere |
| 9 | **Mars** | cold, low light, thin air, iron-rich | The finale. See §18.4. |

### 18.3 Sixteen species, two traits each

Every species now carries a **timing trait** (how its value curve behaves) and an **environmental trait** (what ground it suits). That's what makes the roster interact with the plots rather than run alongside them — and it fixes the six species that previously never topped the flat table.

| Bracket | Species | Timing trait | Environmental trait |
|---|---|---|---|
| Common | **Wild** | free trickle | never fails anywhere |
| | **Fescue** | fast workhorse | mild cold |
| | **Timothy** | self-seeder ×2.6 | wind — sets seed regardless |
| | **Ryegrass** | no gimmick, the baseline | none, deliberately |
| | **Bentgrass** | front-loaded, plateaus early | wind — grows low |
| | **Clover** *(new)* | fast, low value | **enriches the ground it grows in** |
| Rare | **Barley** | high coin, ×0.1 seed | drought |
| | **Foxtail** | back-loaded, ×12 for waiting | poor soil |
| | **Reed** | steady | waterlogged, saline |
| | **Marram** *(new)* | low value, very cheap seed | poor soil + drought — the coloniser |
| Epic | **Pampas** | slow, high cap | poor soil, drought |
| | **Bamboo** | very slow, very high cap | heat |
| | **Switchgrass** *(new)* | mid value, self-seeding | drought + cold — the hostile-Earth all-rounder |
| Legendary | **Fenglow** | mid-slow | low light — makes its own |
| | **Nullgrass** | highest cap | vacuum, no soil, radiation |
| | **Caesia** *(new)* | value *rises* with radiation | **draws radiation out of the ground** |

This also re-homes the two species orphaned by §17 without inventing anything: **Pampas** becomes the hardy one now fertilizer is gone, **Nullgrass** the space plant now recovery is gone.

### 18.4 The thread that ties it together: grass changes the ground

Three species don't just tolerate their environment — they **alter it**:

- **Clover** enriches poor soil as it grows. The gentle, early version.
- **Caesia** draws radiation down over time, so farming the Exclusion Zone slowly heals it. This is real — phytoremediation, and sunflowers were genuinely planted at Chernobyl for exactly this.
- **Mars** is that mechanic at full scale.

That is the game's spine, and it arrived by accident while laying out the roster. **Greening Mars is the win condition**: it begins with every effect at maximum and ends needing *no counters at all* — grass growing unaided on a dead planet. §7 said the late game "has to resolve rather than loop" without saying how; this resolves it using the environment system as its own endgame rather than bolting on a new mechanic.

It also answers a question the game has never answered: **why grass?** Because grass terraforms. The Exclusion Zone foreshadows Mars, and Clover foreshadows both.

### 18.5 The Exclusion Zone

Named, and framed as what it actually became — an accidental wildlife haven where nature reclaimed the ground. That fits a game about grass taking land back, and Caesia's phytoremediation gives the player a way to participate in the healing rather than merely profit from the site.

This needs genuine care in the writing. It is a place where people died and cannot return, and the tone has to acknowledge that rather than treating radiation as a fun modifier. Restraint over spectacle; no jokes.

### 18.6 Tolerant vs dependent

Countering an effect must not **debuff** a specialist — it should erode its *edge*. If tolerance is "ignores this effect" rather than "gets a bonus here", the maths handles it:

| | Reed | Everything else |
|---|---|---|
| Riverbank, undrained | cap ×1.0 | cap ×0.5 |
| Riverbank, drained | cap ×1.0 | cap ×0.9 |

Reed is exactly as good as before; everyone else caught up, and the gap fell from 2× to 1.1×. That preserves §4.9's **no purchase is ever a mistake** — "I bought a thing and my farm got worse" is the precise feeling a cozy game must not produce.

**A small marked set are dependent instead**, feeding on their condition rather than merely surviving it. Countering genuinely reduces them, and that's the point: it makes *not* buying an upgrade a live strategy.

- **Caesia** — value rises with radiation, and it draws radiation down as it grows. It eats its own advantage.
- **Reed** — needs standing water rather than tolerating it. Taught early at the Riverbank, so the idea is cheap to learn before it matters at the Exclusion Zone.

Because counters install **per plot**, this is never something done to the player: shielding plot 7 is a deliberate decision about plot 7.

Second-order benefit: without dependency, the endgame trends toward everything countered and one best species everywhere. Dependent species make some plots worth deliberately leaving hostile.

### 18.7 Pioneer, and the greening of Mars

The win condition is a **species**, not a shopping list. Pioneer is a fictional grass whose roots liberate CO₂ locked in the regolith — thickening the atmosphere and warming the planet as it spreads.

*(Grounded loosely in the real proposal: Mars' atmosphere is 95% CO₂ but only ~0.6% of Earth's pressure, and terraforming schemes rely on releasing CO₂ frozen in the poles and adsorbed in soil. Jakosky & Edwards concluded in 2018 that there isn't enough accessible CO₂ to do it with current technology — which is exactly the gap a fictional biological method fills. "Pioneer" is also real ecology: the term for the first organisms to colonise barren ground and make it habitable for everything after.)*

**The loop:**

1. Mars begins at maximum hostility — cold, low light, thin air. Nothing grows without a pressure dome.
2. Under domes, you farm Pioneer.
3. The more Pioneer is growing, the more the atmosphere thickens: thin-air and cold effects **fall over time**.
4. Eventually Mars supports grass in the open, and the domes come down.
5. Win.

This needs **no new mechanic** — it is the existing sow/cut loop operating at planetary scale, driven by how much Pioneer is planted. Progress is not a number but the planet visibly changing: the field's palette shifting rust → green across the arc, which is a real payoff for the renderer and the clearest possible expression of "the reward is the field" (pillar 4).

**It also resolves §18.6's ending tension by itself.** As Pioneer greens Mars, Mars stops needing Pioneer — the species that makes the ending possible is the one the ending renders obsolete. Nothing is taken from the player; the loss is structural and quiet, and it means something.

And it completes the spine from §18.4: **Clover** enriches a patch, **Caesia** heals a site, **Pioneer** changes a world. Same idea at three scales, taught in order.

### 18.8 Open before build

- Nine authored plots plus sixteen species is a lot of hand-tuning. Sequence it: system first, then author Backyard→Moor, then the rest.
- Radiation → mutation needs a discovery ruleset of its own.
- Ground-altering species (Clover, Caesia) need per-plot mutable state, which nothing else currently requires.
- A story frame still needed. With no protagonist, the surviving version is *you're not conquering, you're following the grass* — told through plot descriptions and the order of the journey.

---

## 19. Bloom conditions and plot clocks — v1.0

### 19.1 A plant has two rules, not one

Terraria splits a herb into **suitable soil** (where it can exist) and **blooming condition** (when it's worth taking). Our species only ever had the first kind — everything was a growth timer.

Bloom adds a genuinely different axis: **presence at a moment**, rather than patience over a duration. Daybloom and Moonglow are economically identical; they're interesting because they ask you to be there at opposite times.

The loop it creates is the point: **you glance at the sky, see it's raining, and know which field to go cut.**

**Blooming grass is worth several times more and is the only time a species sheds seed.** That ties timing to the seed economy, so windows matter for expansion as well as income.

Guard against pillar 3: bloom is a **bonus on a workable base**, never the only way a species pays. Missing tonight's window costs an opportunity, not an evening.

### 19.2 The hard part is already built

`index.html` already simulates and renders day/night — a 2s eased TOD lerp across grass palette, sky, ground and sun direction, with fireflies at night — plus a full rain system with thunder, streaks, and audio. **Every condition this design gates on already exists and already looks good.** They are currently decorative toggles.

This settles a question open since §14: weather and time must become **autonomous cycles**, not buttons.

### 19.3 Soil is a hard gate

Specialists can only be sown on their plots; five plain grasses grow anywhere. Instantly legible, makes each plot's roster feel distinct, and stops one species blanketing the world.

| Species | Grows on | Blooms |
|---|---|---|
| Fescue, Ryegrass, Timothy, Bentgrass, Clover | anywhere | — always at value |
| **Sunwheat** | Meadow, Chalk Hill | daylight |
| **Moonfescue** | Meadow, Moor | night |
| **Duskthorn** | Chalk Hill, Dust Plain | dusk only — narrow, and pays for it |
| **Rainreed** | Riverbank | while raining |
| **Stormgrass** | Moor, Riverbank | thunderstorms only |
| **Rimegrass** | Moor | clear cold nights |
| **Dustbloom** | Dust Plain | clear daylight |
| **Caesia** | Exclusion Zone | radiation — so, always, there |
| **Pioneer** | Mars, Orbital | always — it has other work to do |

**Naming convention: plain name = plain grass, evocative name = has a condition.** The name itself signals that a species has a trick, before the player reads anything.

**Duskthorn** merges Foxtail's back-loaded curve with a narrow window — the same idea said twice, so say it once: worth little until the moment, then a great deal.

### 19.4 Every plot runs its own clock

Day length and the day:night ratio are **per plot**, which is both real and mechanically rich — high latitudes have long summer nights, low orbit gives sixteen sunrises a day, Mars runs a 24h39m sol.

| Plot | Cycle | Daylight | Why |
|---|---|---|---|
| Backyard | 16 min | 0.55 | Gentle and familiar |
| The Meadow | 20 min | 0.55 | The baseline |
| Riverbank | 20 min | 0.50 | Overcast, wet |
| Chalk Hill | 24 min | 0.65 | Open and sunny |
| The Moor | 30 min | **0.35** | Long nights — night-bloomers thrive here |
| Dust Plain | 30 min | **0.72** | Long blazing days — the inverse |
| Exclusion Zone | 20 min | 0.55 | Ordinary Earth, which is the point |
| Orbital Farm | **3 min** | 0.50 | Sixteen sunrises. Every condition fires constantly. |
| Mars | 40 min | 0.50 but dim | Long, and never truly bright |

Three things fall out of this:

- **The same species behaves differently per plot.** Moonfescue is excellent on the Moor and mediocre on the Dust Plain, without needing a variant.
- **Orbital Farm becomes the bloom farm.** Three-minute cycles mean day and night bloomers both fire constantly — a real identity, and a genuine reason to want that plot beyond its value multiplier.
- **Scrolling becomes spectacular.** Turning from a night Moor to a blazing Dust Plain, through the cube fold, is a real moment and costs nothing extra to build.

**No stored state required.** A plot's phase is derived from wall-clock time: `phase = (now / cycleLength) % 1`. It works offline for free, survives save/load trivially, and machines harvesting while you're away get the right blooms automatically.

**Weather is per plot too**, derived the same way from a seeded function of plot and time — so it rains on the Riverbank while the Dust Plain bakes, with no state to persist. *(My call rather than yours — flag it if you'd rather weather were global.)*

### 19.5 Cost of this change

- The renderer's TOD becomes a **per-plot parameter** rather than a global toggle. Not hard, but it touches the palette lerp, sky, and sun direction.
- Fireflies, rain and thunder become plot-local.
- Bloom state must be computable for any plot at any time — trivial given the derived-phase approach.

---

## 20. Open questions

- Is "Coins" the final name, or is there something more diegetic that doesn't read gamey?
- How many grass types per tier, and are they purely cosmetic or lightly differentiated?
- Are types unlocked by biome, by discovery, or purchased?
- Silhouette language: which channels encode tier (height? width? curvature? seed head?) and which are free for type identity?
- Is reversion counted in harvests or wall-clock time? (§4.5 — harvests is fairer to idle players.)
- Can you sow *over* standing grass, or only bare/cut ground?
- What does the third (sowing) cursor look like, and does it need a 64px variant like the existing pair?
- Do coin motes need their own audio, or does the existing snip carry it?
- Do mowers need positioning/pathing strategy, or is stationing them enough?
- What is the total world size at full completion — how many plots?
- How overgrown is *fully* overgrown? Stage-2 height needs a visual ceiling that still reads as grass, not as a different plant.
- Does overgrown grass change the cutting *feel* — slower drag, heavier snip, denser clips? A tactile difference would sell the value curve better than any number.
- Should some gear improve cut **width** vs **speed** as distinct axes? Width shortens laps geometrically, speed shortens them linearly — they stress the §4.3 ratio differently.
- Does weather stay a manual toggle, or become an autonomous cycle once it has mechanical weight?
- Is there a soundtrack beyond the existing ambient beds?
- Steam Deck / controller support?
- Accessibility: the entire game is currently a precision drag. What is the alternative input path?

---

## 21. Climate — v1.1

Supersedes §18.1's effect table, §18.6's tolerant/dependent split, and §19.3's per-plot soil whitelist. Built and measured in `proto/`.

### 21.0 The diagnosis

§18 treated a plot as **a problem with a correct answer**. Everything followed from that: effects were "drags" to be removed, counters "answered" them, and §18.1 set a target of *35–50% of solved output* for unsolved ground.

Measured, the frame did not hold up:

- **Counters bought almost nothing.** Natives `tolerate` their own plot's effects, so the species you would actually plant there was immune to the very problems you were paying to fix. Across all seven counterable plots, installing every counter changed the best achievable output by **1.00×**. The counter economy — roughly 890k of purchases across the game — was inert for anyone playing well.
- **Two plots got actively worse.** Draining the Riverbank cost 34% and shielding the Exclusion Zone 36%, because dependent species lost their bonus and nothing gained. Riverbank drainage cost 23,444 — 3.6× the plot's own land price — to reduce income.
- **The band and the design contradicted each other.** §18.1 wanted effects *non-uniform and dodgeable by playstyle*, and also wanted unsolved plots at 35–50%. An effect you can dodge by lapping slower is by construction not costing you 60%. Poor soil measured at 70% and could not be pushed lower without ceasing to be dodgeable.

### 21.1 A prime is a strength, not a switch

`BLOOMS[x].test` now returns **0…1** rather than a boolean, and the multiplier is `1 + (BLOOM_MULT − 1) × strength`.

Time-of-day and weather conditions stay binary — the player cannot buy their way out of night. The two conditions that read an *environmental severity* ramp instead, because that severity is a spending dial:

> Rimegrass blooms on clear cold nights, tested as `severity > 0.2`. The Moor's cold is 0.65; heating tier 2 takes it to 0.182. Its bloom window went **7% → 0%** and on its only plot it fell below a buyable Common. An upgrade silently deleted a species — the exact outcome §4.9 forbids.

Seed shedding scales with the same strength, so a half-bloom sheds half as readily. Mars' cold crossed the identical threshold at tier 3; Caesia cleared its 0.05 line by 0.03.

### 21.2 A plot is a climate, not a problem

**There is no unsolved plot, so there is nothing to fix.**

Eight signed axes, each running −1 … +1 through a temperate 0: temperature, water, fertility, light, exposure, radiation, gravity, atmosphere. A plot sits somewhere on each. **A counter does not remove anything — it slides the plot along an axis.** Heating the Moor does not undo cold; it makes the Moor warm, so the frost grass that thrived stops thriving and heat-lovers move in. Both are valid ways to farm the Moor.

A species declares the climate it *wants*, and **every penalty is measured relative to that preference** — `plotPosition − speciesPreference`. This one rule replaced three hand-authored ones:

| Was | Now |
|---|---|
| `tolerates: ['cold']` | prefers cold, so cold ground reads as offset zero |
| `needs: ['radiation']` + `dependency: 1.6` | prefers irradiated, so shielding moves the ground away from it |
| per-plot `soil` whitelist | climate distance (§21.5) |

§18.6's dependent species now **falls out of the model** rather than being marked by hand. Shielding the Exclusion Zone reduces Caesia because it moves the ground away from what Caesia wants — no special case, no `dependency` field.

Each axis direction still bends **different stats** — growth ↓ punishes slow species, cap ↓ punishes back-loaded ones, ready ↓ punishes fast lapping, seed ↓ punishes expansion. That non-uniformity was §18.1's load-bearing idea and it survives intact.

### 21.3 Thriving, and why Ryegrass is the control

Preferring an extreme **and standing in it** pays a premium on top of avoiding the penalty. Adaptation is upside, not merely the absence of harm.

A species that prefers temperate earns this nowhere — which is precisely what makes **Ryegrass the control** §16.4 always claimed it was, now as a property of the model rather than an assertion.

**`hardiness` rises with rarity**, and this is load-bearing. It was backwards: Pioneer sat at 0.70 (hardy), so with the soil gate gone it was the best species on seven of nine plots including the Backyard. A Legendary tuned for Mars must be *dreadful* off it — that fussiness is what earns its ceiling. Wild 0.15 barely notices where it is; Pioneer 1.75.

### 21.4 What stops every plot converging on one climate

The obvious failure of a terraforming model: neutralise every plot, grow one common everywhere, collect the ×20. Three things prevent it.

1. **Overshoot is capped.** Kit reaches temperate cheaply and only a limited distance past. A fully heated Moor is a decent warm plot and never as warm as the Dust Plain is natively.
2. **A plot's multiplier is partly earned by its climate.** Mars pays ×20 *because it is Mars*. Flatten it and you keep only `BASE_FLOOR` of that. Without this, terraforming is strictly dominant.
3. **Only the counter that moves an axis toward temperate is ever on sale.** You cannot buy a heater to make the Moor colder. This removes an entire class of mistake purchase without limiting terraforming — overshoot still carries you past neutral, and the opposite kit unlocks once it does.

**The purchase must announce the trade.** Buying heating *is* a loss if you keep growing Rimegrass. That is the point, but it means the shop has to say so before you spend — implemented as a standing line on the plot tab: *"Kit does not fix this ground — it moves it. Whatever thrives here now will stop, and something else will start."*

### 21.5 The soil gate is gone

§19.3 hard-whitelisted which species could be sown where. That directly fought the climate model: heat the Moor and the heat-lovers you are meant to plant *were not admitted*, because the whitelist was fixed to the plot's identity rather than its climate.

**Anything may now be sown anywhere.** What stops you planting Rainreed on Mars is that badly-mismatched grass **creeps** — total climate misfit stretches maturity and thins the crop. The wrong plant in the wrong place takes forever and pays little, without ever being forbidden.

This is strictly better than the whitelist on three counts: terraformed ground genuinely opens up, the picker shows a gradient (*thrives · suits · struggles · barely grows*) instead of a lock, and a species' identity lives in one field instead of two that could disagree.

### 21.6 "No purchase is a mistake" cannot survive terraforming literally

§4.9 says no upgrade may ever leave the player worse off. Under the climate model that rule **cannot hold as written**, and it is worth saying so plainly rather than tuning toward an impossible target.

Terraforming is *directional*. Shading the Dust Plain and netting its sun is a legal purchase — both counters move real extremes toward temperate — and it leaves you with cold, arid, dim ground that nothing in the roster wants. No amount of tuning fixes that, because the player asked for a climate that has no crop.

So the rule is restated for kit specifically:

> **A good path always exists, and the trade is always legible.** Every plot has at least one terraforming direction that pays. The shop states before you spend that kit *moves* the ground rather than fixing it, and the seed picker shows what thrives in the climate you would be creating.

Upgrades in §4.9's original sense — hands, grass, machines — keep the absolute guarantee. It is only *climate* purchases that became a choice with a wrong answer, and that is the price of them being a choice at all.

### 21.7 Every kit installs on every plot

Kit was briefly restricted to the direction that moved a plot toward temperate — you could heat the Moor but not cool it. That was a mistake, and it smuggled the old frame back in: it treated each plot as having a *correct* adjustment.

**All eleven pieces of climate kit install on all nine plots**, including ones already sitting at the extreme you would be pushing toward, and including the temperate Backyard. A plot is a starting climate, not a puzzle with a matching key. You can make your Backyard hot because you want to grow Bamboo in it.

Two properties keep this from collapsing:

- **The two kits on an axis net out.** Heating and shade cancel rather than stacking or depending on install order, so opposing purchases are wasteful but never surprising.
- **Kit reaches roughly ±0.45; native extremes run 0.65–0.9.** A heated Backyard is a mild warm plot and never a Dust Plain. Terraforming lets you *choose* a climate; it does not let you manufacture the good ones, so the nine authored plots stay distinct.

*Superseded: the kit was removed entirely in §24, so this no longer applies.*

### 21.8 "Prime", and a window is priced by how rarely it opens

Blooms all paid a flat ×3.2 regardless of how hard they were to catch. That made the easy ones strictly better and produced the permanent-multiplier bug twice over — Caesia blooming on radiation on the only permanently irradiated plot, and Rainreed blooming on rain while *also* preferring wet ground.

**Renamed from "bloom" to "prime."** Grasses do flower, but the word carries wildflowers with it and this is a game about grass. A species is now *in its prime* — readable without botany, no floral association, and it leaves Dustbloom's name intact. `bloom: 'storm'` became `prime: 'storm'`, `BLOOMS` became `PRIMES`, and the UI reads *"Primes at dusk"*.

**Every condition must be missable.** `always` and `radiation` are deleted outright. One was not a window at all; the other was permanently open wherever it applied, which is exactly what made Caesia a hidden ×3.2. A *common* window is fine — rain comes and goes — but a window that never closes is a multiplier wearing a costume. Pioneer, which held `always`, now has no window; its value lives in its own numbers.

**Each surviving condition carries its own price, derived from how much of the time its window is open:**

| Condition | Window | Pays |
|---|---|---|
| Daylight | 55% | ×2.09 |
| Night · Clear daylight | 45% | ×2.33 |
| Rain | 28% | ×3.14 |
| Clear cold nights | 15% | ×5.00 |
| Dusk · Dawn | 12% | ×6.00 |
| Thunderstorms | 11% | ×6.45 |

Average income across conditions comes out roughly flat, so no bloom is a trap — but **the player who actually shows up for a rare window is paid enormously for it**, which is the active-play reward §19.1 wanted and never had.

**Priced off the condition, not the plot.** This matters: if the multiplier adjusted to each plot's local uptime it would cancel out the best property in §19.4 — that Moonfescue is superb on the Moor *because the Moor's nights run long*. The price is global; the uptime is local; the difference between them is the design.

Two consequences worth noting:

- **Storms and dusk became genuinely valuable**, where both were previously also-rans against a flat ×3.2 that any easy condition could collect.
- **Pioneer had its own values raised** to replace the permanent multiplier it lost, so its worth lives in the plant rather than in a window it could never miss.

### 21.9 The weather was broken, and it was hiding inside the balance

Priced windows only work if the weather actually varies. Testing for permanently-open conditions caught a real bug in `vhash`, the derived-weather hash:

> `h = x * 374761393 + y * 668265263` overflows past 2^53 for any present-day timestamp, and its output clustered low rather than spanning 0…1. So `r > wet` almost never fired. **The Riverbank rained permanently and the Moor sat in permanent thunderstorm.**

Rewritten with `Math.imul` so it stays in int32 throughout, measured rain and storm frequencies now match their authored values to within 0.005 on every plot.

This had been silently inflating every weather-primed species for the whole tuning pass — Rainreed and Stormgrass most of all — and several plot `base` values were compensating for it. With the bug fixed and bases re-solved against honest weather, **the journey is a clean 1.87× per plot from the Backyard to Mars**. It is worth noting how this was found: not by playing, but by asserting a design invariant ("no condition may be permanently open") and testing it headlessly across all nine plots.

### 21.10 A plot wants two crops, not one — and the second is for absence

Every extreme plot had collapsed to a single correct crop. The cause was not climate fit: on the Orbital Farm, **Nullgrass and Fescue score identical fit (0.67) and Nullgrass still earns eight times more.** A specialist standing on its home ground collects full bracket power *and* full fit at once, and nothing from a lower bracket can catch it.

But the measurement was also wrong, and that mattered more. Ranking by best coins/sec always crowns a fast, front-loaded species — §4.2 established that active lapping out-rates patient harvesting roughly 3× — so **every back-loaded crop reads as dead when it is actually the machine and overnight answer.** Tussock scored 25% on the flat table with *better* fit than the Rimegrass beating it. §16.5 warned about exactly this: some species never top the flat table, and that is correct.

The honest test is per play style:

> **A plot has a real decision when active play and absence want different grass.**

Four species were added so each hostile plot has a patient half to go with its active one, and Barley was re-cut as the Dust Plain's absence crop — §18.3 always called it the cash crop, and back-loading it gave that plot the half it lacked.

| Plot | Intended active | Intended absence |
|---|---|---|
| Riverbank | **Sedge** — front-loaded, no window | Rainreed — primes in rain |
| The Moor | Rimegrass — primes on cold nights | **Tussock** — back-loaded, no window |
| Dust Plain | Dustbloom — primes in clear sun | Barley — back-loaded, near-zero seed |
| Exclusion Zone | Caesia — feeds on radiation | **Ashgrass** — merely tolerates it, back-loaded |

**These pairs do not yet deliver the fork, and the reason is §21.8's pricing.** Measured on both metrics — coins/sec at ready for active, coins per patch at full ripeness for absence — the incumbent wins *both* on every plot:

| Plot | Active (coins/s) | Absence (coins/patch) |
|---|---|---|
| The Moor | Rimegrass 0.575 · Tussock 0.209 | Rimegrass 573 · Tussock 413 |
| Dust Plain | Dustbloom 0.808 · Barley 0.298 | Dustbloom 989 · Barley 477 |
| Exclusion Zone | Caesia 0.776 · Ashgrass 0.418 | Caesia 1073 · Ashgrass 759 |

The cause is that **a window priced on its global rarity is worth far more on the plot the species was built for**, because that plot's own climate supplies the condition:

| Species | Window | Priced for | Actually open here | Averages | Should average |
|---|---|---|---|---|---|
| Stormgrass | Thunderstorms | 11% | **32%** (Moor) | ×2.72 | ×1.60 |
| Rimegrass | Clear cold nights | 15% | **32%** (Moor) | ×2.29 | ×1.60 |
| Rainreed | Rain | 28% | **57%** (Riverbank) | ×2.22 | ×1.60 |
| Dustbloom | Clear daylight | 45% | **69%** (Dust Plain) | ×1.92 | ×1.60 |
| Duskthorn · Sunwheat · Hushgrass | dusk · day · dawn | — | as priced | ×1.33–1.67 | ×1.60 |

The species whose windows are *clock*-based land on their price. The ones whose windows are *weather or temperature* based — the same axes their climate preference sits on — collect up to ×2.72 where ×1.60 was intended. That is a permanent multiplier wearing a costume, one layer down from the `always` and `radiation` conditions deleted in §21.8.

Until it is fixed, no back-loaded crop can compete on its home plot, and the active/absence fork stays theoretical.

**Ashgrass earns its place twice over.** Caesia *feeds* on radiation, so shielding the plot costs you it (§18.6). Ashgrass merely tolerates radiation, so shielding never hurts it — the Exclusion Zone now has an answer whether you leave it hot or clean it up.

#### Orbital and Mars are single-crop on purpose

Their second answer is unlocked by terraforming rather than by the roster, which is the climate model paying off:

| | As found | Terraformed |
|---|---|---|
| Orbital Farm | Nullgrass alone | **Ironroot** with ballast — the entire reason that kit exists |
| Mars | Pioneer alone | Rimegrass under a dome; Sunwheat and Barley once heated and lit |

That last row is §18.7 arriving on its own. Mars begins growing nothing but Pioneer and ends growing ordinary Earth grass — **the species that makes the ending possible is the one the ending renders obsolete**, falling out of the numbers rather than being scripted.

### 21.11 Grass out of its prime still sets seed

A hard zero outside the window made every off-prime harvest feel wasted, which punishes exactly the casual player pillar 2 protects. Off-prime harvests now shed at `OFF_PRIME_SEED = 0.12` of the primed rate — measured at 13% of harvests dropping seed against 100% at full prime.

The window stays a strong reason to show up; the rest of the day stops being worthless.

### 21.13 Windows are priced per plot, not globally

§21.8 priced each window on how rare its condition is *across the game*. That was not enough, because **a window is supplied by the very plot its species was built for.** Stormgrass primes on thunderstorms and lives on the Moor, which storms 32% of the time against the 11% its price assumed — so it collected ×2.72 where ×1.60 was intended.

The pattern was sharp. Clock-gated species landed on their price; weather- and temperature-gated ones all drifted up:

| Species | Window | Priced for | Open on its plot | Was | Now |
|---|---|---|---|---|---|
| Stormgrass | Thunderstorms | 11% | 32% | ×2.72 | ×1.62 |
| Rimegrass | Clear cold nights | 15% | 36% | ×2.29 | ×1.61 |
| Rainreed | Rain | 28% | 57% | ×2.22 | ×1.62 |
| Dustbloom | Clear daylight | 45% | 67% | ×1.92 | ×1.60 |
| Duskthorn · Sunwheat · Hushgrass | dusk · day · dawn | — | as priced | ✓ | ×1.60 |

Each condition now declares `open(plot)` — an analytic expression of how much of the time it holds there, not a sampled one — and is priced from that. **Every window averages ×1.60 wherever it is planted, while its peak still ranges ×1.89 to ×6.00.** Catching Duskthorn's 12% dusk window pays six times over; nothing can outgrow its price by living where its own weather comes from. This closes the class of bug for good, including for species added later.

**What it costs.** §19.4's "Moonfescue is superb on the Moor because its nights run long" no longer shows up as more income. It shows up as more *opportunity*: on the Moor you can cut Moonfescue through most of a session, on the Dust Plain you get a narrow scramble for the same total. That is the better version of the idea anyway — it changes how a plot plays rather than how much it pays.

### 21.14 One growth stage, not two

Supersedes §4.2's two-stage growth and the `ready` / `fully ripe` split throughout.

Grass had **three** layers of timing: a ready value, a fully-ripe value with a curve between them, and a prime window on top. That is one more than the game can explain. Collapsed to **grown + prime**:

| Was | Now |
|---|---|
| `readyT` + `capT` | `growT` — one timer |
| `ready` + `cap` values | `value` — one number |
| `shape` bending stage 2 | `shape` bending the *only* stage |

`value(t) = value × (elapsed / growT)^shape`, holding flat once grown.

**`shape` survives, repointed and now ≥ 1** — it is what stops the collapse flattening the roster. Value used to climb linearly to ready, which meant coins/sec was *flat* for any lap shorter than ready: cutting a slow crop early cost nothing. Remove stage 2 with that intact and every species reduces to `value ÷ growT`, and §4.5's central decision — plant a slow crop on a field you lap fast and you arrive at unripe grass — disappears. Applying `shape` to the single stage keeps it:

| shape | Reads as | Measured (Backyard) |
|---|---|---|
| 1.0 — Bentgrass, Sedge, Marram | the same rate whenever you cut it | flat 0.0395/s at 25%, 50%, 75%, 100% grown |
| 1.4 — most of the roster | loses a little if cut early | — |
| 2.6 — Duskthorn | worth almost nothing until nearly grown | 0.0013/s at 25% → 0.0118/s at 100% |

Below 1.0 would make cutting *immediately* optimal, so the axis is deliberately one-sided: species range from forgiving to demanding, never from demanding to degenerate. **Peak rate is `value / growT` at every shape**, so shape is purely what you lose by arriving early — which is why the collapse preserved plot balance exactly (`growT = readyT × 2.5`, `value = ready × 2.5`, ratio untouched).

**Deeper Roots** lost its old job of raising a ceiling that no longer exists. It now softens the curve — young grass is worth more, cutting early costs less — and can never push a species below 1.0.

**Absence stops accruing at grown.** Returning after a weekend earns the same as returning after ten minutes, which is pillar 3 exactly: nothing decays, and there is no optimal check-in schedule to solve. Real idle income comes from machines banking into silos, which already exists. §4.6's "come back to a visibly overgrown field" becomes "come back to a fully grown one".

**Grow time stayed where §4.3 put it.** The collapse initially set `growT = readyT × 2.5` for readable numbers, which quietly broke the primary tuning constant: against a ~26s field lap, Fescue's lap:grow ratio fell to **0.29** — outrunning the grass 3.4× — where the old 35s ready time sat at a healthy 0.73. Grow times are back at the old ready times and values kept, which is a uniform rate scalar rather than a balance change. Measured at base gear:

| Crop | Grows in | 1 field | 4 fields | 9 fields |
|---|---|---|---|---|
| Wild | 25s | **1.03** | 4.10 | 9.23 |
| Fescue | 35s | 0.73 | 2.93 | 6.59 |
| Marram | 90s | 0.28 | **1.14** | 2.56 |
| Sedge | 130s | 0.20 | 0.79 | **1.78** |
| Pioneer | 300s | 0.09 | 0.34 | **0.77** |

That is §6's revised lap model working — `one-screen lap × fields you rotate through` — and §4.10's counterweight with it: Wider Swath lv8 drops the lap to 7.3s and pushes every crop toward wanting more land. **This ratio needs re-checking after any change to grow times or brush size**; it is the one number that decides whether active play has dead air in it.

**What this deletes from the design:** the front-loaded/back-loaded framing of §16.4 and the active/absence species pairs of §21.10 are gone as *value-curve* ideas. They return as *forgiveness* ideas — a shape-1.0 crop is what you hand to machines, a shape-2.6 crop is what you cut yourself — which is the same decision with one less mechanism behind it.

### 21.15 Two things playtesting caught

Both from the first real session, and neither was visible to any headless test.

**A prime now requires the grass to be fully grown.** The multiplier applied at any maturity, so half-grown grass in an open window collected the whole bonus — which made the window worth catching *early* and quietly undercut the reason to wait. Prime and maturity now have to land together. Measured on Moonfescue: 7.53 coins at 99.9% grown, 17.57 the moment it finishes.

A pleasant consequence: machines cut at 70% maturity by default, so **they never collect a prime bonus at all.** Pillar 1 — the hand beats the machine — gets stronger for free.

**Every seed is purchasable.** §17.4 made Rare and above farm-only, reasoning that it kept seed "a genuine gate rather than a coin gate". Measured, that gate cost **14–30 minutes of continuous cutting to convert one field to one species**, with no way to pay past it. Duskthorn was worst at 30 minutes, because its dusk window is open 13% of the time and off-window harvests shed at 12%.

This restores §4.5's original bargain, which §17.4 had overridden without saying so: *"Patient players farm their own supply; impatient players buy it. Time or money, same input."* Farming remains much the cheaper route; coins are the impatient one. Buying a full field outright:

| Bracket | Cost to convert one plot |
|---|---|
| Common | 3,000 – 12,000 |
| Rare | 8,000 – 24,000 |
| Epic | 30,000 – 55,000 |
| Legendary | 70,000 – 161,000 |

Those land where §17.4 estimated them (~42k for Bamboo, ~96k for Nullgrass), so the intended cost of conversion was right all along — only the *unavailability* was wrong.

**Still unresolved: seed surplus.** Once ground is converted, cutting consumes no seed (§17.2), so every later harvest produces seed with nowhere to go. Seed is a bottleneck before conversion and dead weight after, because it has exactly one job. Candidate answers — a seed exchange, selling surplus, or seed as a research currency — are open; see §21.16.

### 21.16 Measured, and what is still open

Verified headlessly across **23 species × 9 plots**: all values finite and positive, growth curves monotonic, sowing unrestricted, wrong-direction kit refused, save/load round-trip clean.

**The journey is monotonic on all nine plots** (1.06×–3.13× per step) after retuning plot `base` values — Riverbank 2.4→1.0, Chalk Hill 3.4→5.8, Orbital 13→26.8 and so on. Those numbers are now solved against measured throughput rather than authored by feel.

**Every axis has adapted species on both sides.** The roster filled out to 23: Barley (arid), Hushgrass (sheltered), Cleargrass (shielded, self-seeding), Ironroot (high gravity), Bamboo (heat), Pampas (sheltered/arid), Aftergrass (dense atmosphere). Discovery conditions tie each to the plot that teaches its trait.

Still open, in priority order:

1. **Seed has nothing to do after conversion.** The bottleneck half is fixed (§21.15); the surplus half is not. Under consideration: a per-species **research** track using seed as its currency, which would give surplus a permanent sink and could also carry the kit gating in item 2. The risk to design against is §4.9 — research sunk into a species you later abandon is exactly the regret a cozy game must not produce.
2. ~~Climate kit needs a progression gate.~~ **Moot — the kit was removed entirely in §24.**
2. **Five plots still have one dominant crop** — Riverbank, Dust Plain, Exclusion Zone, Orbital, Mars. The Backyard, Meadow, Chalk Hill and Moor each carry 2–4 live answers, so the shape is reachable; those five want a pass.
4. **A species whose climate preference correlates with its own bloom still double-dips**, just far less now that windows are priced. Rainreed prefers wet ground and blooms on rain, so on the wettest plot its window sits open far more than the 28% its price assumes. Worth a rule: prefer bloom conditions a species' own climate does not make likelier.
5. Discovery conditions still reference `biomeHarvests` by plot index, which assumes species belong to plots — worth revisiting now that they do not.

---

## 22. Mastery — the species skill tree *(superseded by §23)*

Answers the open half of §21.16: seed is a bottleneck before you convert ground and dead weight after, because it has exactly one job. This gives it a second one. **Superseded by §23; what shipped is recorded in §30.**

### 22.1 What it is for

Three jobs, in order of importance:

1. **A permanent sink for surplus seed.** The problem it exists to solve.
2. **A reason to keep growing one thing.** The game currently rewards moving on — each plot pays more than the last. Nothing rewards depth.
3. **Keeping early species relevant late.** Fescue is outclassed by plot 5 and never comes back. A fully mastered Fescue should still be worth planting on Mars. That is a better answer to §7's "the late game has to resolve rather than loop" than more content is.

### 22.2 Two currencies, and why both

| Resource | Spent on | Can it be bought? |
|---|---|---|
| **Seed of that species** | individual nodes | Yes — §21.15 made all seed purchasable |
| **Harvests of that species** | unlocking each tier | **No** |

This pairing is the whole structure. Seed alone would let a rich player coin-rush a tree they had never grown, which is the opposite of mastery. Harvest count cannot be bought at any price.

> **Money buys breadth. Time buys depth.**

*Per-species harvest counts are not currently tracked — `meta` has `ripeHarvests`, `primeHarvests`, `biomeHarvests` and friends, but nothing per species. That is the one new piece of state this needs.*

### 22.3 The tiers

| Tier | Name | Gate | Nodes |
|---|---|---|---|
| 1 | **Husbandry** | none | growth speed · value · seed yield. Small, repeatable. |
| 2 | **Adaptation** | harvests | climate tolerance — lowers `hardiness`, so it suffers less off its preferred climate |
| 3 | **Timing** | more harvests | prime window width and strength (see §22.5) |
| 4 | **Signature** | many harvests, plus every node below | one bespoke capstone per species |

Tier 2 has a clean mechanical hook: `hardiness` already exists and already does exactly this, running 0.15 (Wild, barely notices where it is) to 1.75 (Pioneer, dreadful anywhere but Mars). Research walks it down.

### 22.4 No node is ever a mistake

**There are no mutually exclusive branches.** Every node is eventually purchasable; the tree gates *order and pace*, never forcing a choice between two things you cannot both have. Which node you take first is a pacing decision, not a permanent commitment.

This is what keeps §4.9 intact under a system that would normally break it. A skill tree with real branches produces "I built wrong", which is the precise feeling a cozy game must not create.

The second regret risk — investing in a species you later abandon — is answered by the resource itself: **surplus seed has no other use, so spending it costs no opportunity.** There is nothing else you could have done with it. That is why this mechanism is safe *and* why it had to be seed rather than coins.

### 22.5 Prime research collides with §21.13, and the fix must be deliberate

§21.13 prices a prime window off how open it is, so that no species can outgrow its price. Which means **widening a window automatically lowers what it pays, and average income does not move at all**:

| Duskthorn's dusk window | Open | Pays | Average |
|---|---|---|---|
| as authored | 12% | ×6.00 | ×1.60 |
| +50% wider | 18% | ×4.33 | ×1.60 |
| +100% wider | 24% | ×3.50 | ×1.60 |
| +200% wider | 36% | ×2.67 | ×1.60 |

Flat by construction. A naive "longer prime" node would be a purchase that does nothing — the worst possible outcome for a capstone tier.

The fix is to **freeze the price at the unresearched width**: research widens the window while it keeps paying what the narrow window paid. Then a wider prime is pure gain, and it reads correctly — you have not made dusk longer, you have made your grass able to use more of it. Tier 3 must be built this way or not at all.

### 22.6 Shared shape, bespoke capstone

27 species × a full authored tree is unshippable, and §18.8 already flags hand-tuning as the scaling risk. So **tiers 1–3 are the same node types for every species**, with costs scaled by rarity, and only the tier-4 Signature is authored individually. Three shared tiers plus 27 capstones — and the UI is learnable once rather than 27 times.

The capstones are where character lives. Sketches, to show the intended range:

| Species | Signature |
|---|---|
| **Marram** — the coloniser | spreads into adjacent unsown cells on its own |
| **Timothy · Cleargrass** — the seed engines | sheds seed for *every* species growing on that plot |
| **Bentgrass · Sedge** — the machine crops | machines cut them at full value regardless of threshold |
| **Duskthorn** — all-or-nothing | pays more the closer to the exact moment you cut |
| **Clover · Caesia · Pioneer** — the ground-alterers | alter faster; for Pioneer that means the Mars ending arrives sooner |
| **Wild** | becomes genuinely worth planting — the joke that is also a real reward |

Marram's is worth noting: self-spreading grass is auto-sowing, which §17.3 deleted as a machine feature. As a hard-won capstone on one species it is fine, and it is the most *characterful* thing in the list.

### 22.7 Risks

| Risk | Severity | Note |
|---|---|---|
| Optimisation pressure — §7 is blunt that this is what degrades coziness | **High** | Mitigated by §22.4: with no exclusive branches there is no build to solve, only an order to pick |
| A mastered species flattens the plot design | **High** | Tolerance research directly attacks the climate model's main lever. `hardiness` needs a floor, and this wants instrumenting the moment it exists |
| Surface area — a fourth spending system alongside upgrades, kit and land | Medium | §4.5's test applies: an interesting decision, or homework? Shared shape is the mitigation |
| Finite — complete all 27 and surplus is dead again | Low | Accepted. That is the endgame, and §7 wants the arc to resolve rather than loop |

### 22.8 Save schema

Research is **`meta`** under §7.1 — principle 2 (discovery persists) and principle 3 (meta-multipliers persist). Per-species harvest counts likewise. If prestige ever arrives, mastery is exactly the kind of thing that should survive it.

### 22.9 Open before build

- **Tier 3 pricing** — freeze the multiplier at the unresearched width (§22.5), or raise a floor under it? Freezing is simpler and reads better; flag if you would rather it scaled.
- **Should mastering a species also grant a small bracket-wide bonus?** It would mean investment never fully strands — mastering Fescue makes all Common grass slightly better. Cheap insurance against the abandonment regret, at the cost of muddying "this is *my* Fescue".
- **Should research gate climate kit?** All eleven pieces are currently buyable on the Backyard in minute one (§21.16 item 2). A research track could carry that gate, but kit is per-*plot* while mastery is per-*species*, so they may not want to share a system.
- **How many nodes per tier**, and the seed cost curve. Wants measuring against how fast an actively farmed species accumulates surplus.

---

## 23. Mastery, redesigned — v1.2

Supersedes §22 entirely, and removes the climate kit of §21.4, §21.6 and §21.7. Spec only; not built.

Two decisions drive it. **The climate kit is removed** — in play it went barely used, and its removal makes the game more itself: ground-altering species become the *only* way to change ground, which is §18.4's stated spine rather than a flavour subsystem. And **mastery takes over the kit's job**: you no longer change the ground to suit your grass, you master grass to suit the ground.

### 23.1 What the research says, and where §22 was wrong

Skill-tree literature is direct that §22's central choice was the safe one that also drains the point:

- **Exclusivity is the mechanism.** Trees exist for "impacting, committing, long-lasting choices"; *"if every skill can be unlocked eventually, the tree is not living up to its full potential."* §22.4's no-exclusive-branches design removed the reason to have a tree.
- **The resolution is sequencing, not softness:** specialise for the duration of play, then open the tree to completion afterwards. Commitment where it matters, completion once it does not.
- **A node quality ladder.** *Bad*: no gameplay change. *OK*: lifts a restriction on an existing mechanic. *Good*: adds a new tool. Measured densities of meaningful nodes range from 17% (*Control*) to 76% (*AC: Origins*). The named failure is "bloated menus of +5% damage upgrades players click through without thinking" — **which is exactly what §22.3's tier 1 was.**
- **Start smaller than instinct suggests** — three branches, five meaningful nodes each is called plenty.
- **Never gate core mechanics** behind the tree.

And the finding that matters most here: cozy-idle design should let heterogeneous players optimise toward their **preferred reengagement frequency** rather than converging on one optimum. That is the key to an exclusive tree that stays cozy — **the branches sort by how you play, not by how strong you are.** You are not picking a better build, you are picking your own rhythm.

**Prime is dropped from the tree**, per §22.5: window width is worth literally nothing under §21.13's pricing, and freezing the price to make it work was a hack.

### 23.2 Structure: three branches, five nodes, shallow shared and deep exclusive

Each species has the same three branches, sorted by reengagement frequency:

| Branch | For the crop you… | Serves |
|---|---|---|
| **Hand** | cut yourself, often | active play |
| **Field** | leave standing, to machines or absence | idle play |
| **Root** | grow to propagate and to change ground | the seed economy and terraforming |

**Nodes 1–2 of every branch are open. Nodes 3–5 lock to one chosen branch.** So a species' first steps are free exploration, and its depth is a commitment. Full completion opens in the late game, per §23.1.

That split does real work: it means the tree teaches itself with no risk, then asks for a decision once you understand what you are deciding.

### 23.3 The shared nodes

Deliberately weighted toward *lifting restrictions* rather than adding percentages. Only the entry node of each branch is a flat bump, and it is there as the cheap first taste.

**Hand** — for a crop you lap yourself
1. *Quicken* — grows faster
2. **Forgiving** — walks `shape` toward 1.0, so cutting early costs less. Lifts the early-cut penalty §21.14 introduced
3. **Second Cut** — a harvested patch regrows from part-grown rather than bare, shortening every subsequent lap
4–5. species-unique (§23.4)

**Field** — for a crop you leave standing
1. *Hardy* — lowers `hardiness`, so it suffers less off its preferred climate
2. **Standing** — value continues to creep past grown, to a small cap. Reintroduces §4.2's overgrowth as an *earned* reward rather than a default, which is the right home for an idea we deleted for being unconditional
3. **Full Cut** — machines harvest this species only when fully grown, ignoring the global threshold. Lifts the restriction found in §21.15: machines cut at 70% and so never collect a prime at all
4–5. species-unique

**Root** — for a crop you grow to spread
1. *Prolific* — sheds more seed
2. **Sets Anywhere** — sheds seed at full rate outside its prime, lifting the `OFF_PRIME_SEED` penalty
3. **Broadcast** — one seed sows several cells, cutting conversion cost outright
4–5. species-unique

That is 6 shared nodes of which **4 lift a restriction and 2 are flat bumps** — a meaningful density around 67%, in the band the research points at rather than the "+5% menu" it warns against.

### 23.4 The deep nodes are about native environment

Nodes 4–5 are authored per species, and the strongest class of them **inverts an axis modifier**: the very thing that punishes everything else on that ground becomes this species' advantage. That is the mechanical form of "truly mastering a species", and it is only legible because §21.2 made every penalty relative to a species' own climate preference.

| Species | Deep node | What it inverts |
|---|---|---|
| **Rimegrass** | value scales with how cold the ground is | cold normally slows growth |
| **Dustbloom** | drought speeds its growth instead of slowing it | drought is the harshest growth penalty in the game |
| **Rainreed** | ignores the waterlogged ceiling entirely | waterlogged is a pure ceiling penalty |
| **Bamboo** | heat raises its value instead of scorching it | heat trades growth for value |
| **Nullgrass** | full growth rate in vacuum | thin air is a near-total growth stop |
| **Barley** | sheds no seed at all, but doubles its value | leans all the way into what it already is |
| **Marram** | spreads into adjacent unsown cells unaided | self-sowing, deleted in §17.3 as a machine feature — fine as one species' capstone |
| **Timothy · Cleargrass** | sheds seed for *every* species on that plot | makes them infrastructure, as §17.4 always claimed |
| **Clover · Caesia · Pioneer** | alter their axis across a radius, and faster | for Pioneer this directly accelerates the Mars ending |
| **Wild** | becomes genuinely worth planting | the joke that is also a real reward |

27 species × 2 authored nodes is 54 pieces of authoring against 6 shared ones — tractable, and it is where all the character lives.

### 23.5 How this replaces the kit

The kit was the per-plot money sink: coins in, plot output up. Mastery takes that role with a different shape:

| | Climate kit (removed) | Mastery |
|---|---|---|
| Bought with | coins | seed, gated by harvests |
| Changes | the ground | the grass |
| Scope | one plot | one species, everywhere |
| Fixes a hostile plot by | making it less hostile | making your grass suited to it |

Two consequences worth stating. **Coins lose a sink**, so land, machines and the axis A–D upgrades now carry all coin spending; that wants checking against §4.8's pacing target. And **`hardiness` reduction is now the only way to soften a plot at all**, which makes it the single most dangerous number in the design — it needs a hard floor, or plots stop mattering and §21's whole climate model flattens.

### 23.6 What removing the kit costs

Worth being honest about what is lost, not just simplified:

- **§18.6's "leave this plot hostile" strategy goes.** It depended on being *able* to shield the Exclusion Zone and choosing not to. With no shielding, Caesia simply always thrives there — the fork disappears.
- **§18.7's Mars framing needs rewriting.** "Nothing grows without a pressure dome" has no dome any more. The arc still works and is arguably cleaner: only Nullgrass and Pioneer tolerate Mars at all, Pioneer thickens the air as it grows, and eventually ordinary grass follows. The domes were scaffolding the species already made unnecessary.
- **§21.4's anti-convergence machinery becomes dead** — `REACH`, `BASE_FLOOR`, the toward-neutral purchase rule, the netting-out of opposing kit. All of it existed to stop terraforming flattening the plots, and without kit there is nothing to flatten.
- 28 references across `proto/src` come out, plus the shop's climate tab.

### 23.7 Before building: `proto/` is not in version control

**Zero files under `proto/` are tracked by git**, and there is no `.gitignore` at the repo root — §11's housekeeping list flagged the missing ignore file and it is still missing. A deletion of this size with no commit behind it has no undo.

Commit the working prototype first. That is a two-minute job and it is the difference between "try removing the kit and see" and "remove the kit and hope".

### 23.8 Open before build

- **Node counts and the seed cost curve.** Wants measuring against how fast an actively farmed species accumulates surplus — the whole point is that surplus has somewhere to go.
- **What unlocks full completion?** A plot count, a total-harvest milestone, or finishing the Mars arc. It should read as the game relaxing its grip, not as another gate.
- **Does mastery grant anything bracket-wide?** Still open from §22.9. Cheap insurance against abandonment regret, at the cost of muddying "this is *my* Fescue".
- **`hardiness` floor.** The number §23.5 identifies as most dangerous. Needs a value and a test before tolerance nodes exist.

---

## 24. The kit and the altering are gone — v1.3

Removes the climate kit (§21.4, §21.6, §21.7) and the ground-altering system (§18.4). Both are out of the prototype; §23's tree is still spec-only and needs the revision in §24.4.

### 24.1 Why the kit went

It went barely used in play. That is the whole reason, and it is a good enough one — a system nobody reaches for is not paying for its complexity.

What it leaves behind is cleaner. **A plot is now a fixed place.** Nothing installs on it, nothing growing in it changes it. You bring grass that suits the ground, or you bring grass that does not and accept less. That is a sharper reading of §18.8's "you're not conquering, you're following the grass" than a shop full of greenhouses ever was.

`axisPos` collapsed from a counter-netting calculation to a lookup. Gone with it: `REACH`, `BASE_FLOOR`, `COUNTER_TIERS`, `COUNTERS`, `counterCost`, `buyCounter`, the toward-neutral purchase rule, the opposing-kit netting, and the whole climate shop tab — 28 references. The climate readout survives as a **read-only portrait of the ground**, which is still the most useful thing on that screen.

### 24.2 Why the altering went, and what it cost

Measured, the ground-altering system was not underdeveloped so much as inverted:

| Species | Plot | Harvests to neutralise the axis | In field laps |
|---|---|---|---|
| Clover | Chalk Hill | 2,800 | **0.28** |
| Caesia | Exclusion Zone | 3,200 | 0.32 |
| Pioneer | Mars | 2,600 | 0.26 |

A field is ~10,000 cells. **Greening Mars — the win condition of the entire game — completed in about a third of one lap, in roughly a minute, with no UI, no milestone and no feedback.** It also capped at neutral, so it could only ever make ground *un*-hostile, never good.

It is worth being plain that removing it costs real things:

- **§18.4's spine is gone.** "Clover enriches a patch, Caesia heals a site, Pioneer changes a world" — the same idea at three scales, taught in order — was described in this document as the game's spine *and* its ending. It is no longer in the design.
- **§18.7's win condition has no mechanism.** Pioneer thickening the atmosphere was how Mars greened. That needs replacing; see §24.3.
- **"Why grass?"** §18.6 answered that question with "because grass terraforms". That answer is withdrawn and not yet replaced.

Three species were defined by it and have been re-homed onto climate preference, which is the thing that survives:

| Species | Was | Now |
|---|---|---|
| **Clover** | enriches the soil it grows in | *prefers* barren soil — content with ground nothing else wants |
| **Caesia** | draws radiation out of the ground | feeds on radiation and always did; it simply no longer removes it |
| **Pioneer** | frees CO₂ locked in the regolith | the only thing that will take root on a dead planet |

Caesia loses least — feeding on radiation was always the interesting half. Clover keeps its character (it is still the grass for bad ground) by inverting how: it thrives there rather than fixing it. Pioneer loses the most, and is now defined by being the only viable Mars crop rather than by transforming it.

### 24.3 The ending needs a new mechanism

§18.7's arc was: Mars starts hostile → you farm Pioneer → the atmosphere thickens → ordinary grass follows → win. Steps 3 and 4 no longer exist.

The version that survives without altering is a **milestone**: Mars is the hardest ground in the game, Pioneer is the only thing that grows there, and harvesting enough of it ends the arc. That still resolves — §7 asks the late game to conclude rather than loop, and a milestone concludes — but it resolves as an achievement rather than as a transformation, and the palette shift from rust to green that §18.7 wanted as its payoff has nothing driving it.

**This is the largest hole in the design right now.** Flagged rather than solved.

### 24.4 What this does to §23's tree

The tree was going to take over the kit's job — "you no longer change the ground to suit your grass, you master grass to suit the ground". That still holds, and matters more now that nothing else touches a plot.

Two changes to the §23 spec:

- **The *Deeproot* archetype is cut.** It was the ground-altering branch and there is nothing left for it to alter.
- **`hardiness` reduction is now the only way to soften a plot, by any means at all.** §23.5 called it the most dangerous number in the design; with the kit gone it is the *only* such number. It needs a hard floor before any tolerance node is built, or plots stop mattering and §21's climate model flattens into nothing.

Also confirmed from playtesting: the tree's base should be the generic `+x%` nodes and its upper branches should be species-specific — which is the shape §23.2 already had, but weighted differently. Base cheap and shared, top authored and characterful.

### 24.5 Measured after both removals

Journey monotonic across all nine plots (1.07×–2.55×). 27 species, no permanent prime windows, climate provably immutable under 5,000 harvests, save/load clean.

**Six of nine plots still have exactly one live answer** — Chalk Hill, the Moor, Dust Plain, Exclusion Zone, Orbital and Mars. Only the Backyard (3), Meadow (2) and Riverbank (2) offer a real choice. With the kit gone there is no longer a terraforming route to a second answer either, so this is now the single clearest gap between the design and §18.1's stated target of "two or three live answers per plot".

---

## 25. Every plot has a real choice — v1.4

Closes §24.5's open item. Nine plots, two or more live answers each, and a flat 2.0×–2.3× step across the journey. Built and measured.

### 25.1 One root cause, not two

§24.5 listed two problems: six plots had a single live answer, and §24.2 had orphaned some species. They turned out to be the same problem read from two ends.

Removing the kit **orphaned exactly the species that had been designed for terraformed climates** — states that no longer exist:

| Species | Wanted | Which plot had it |
|---|---|---|
| **Ironroot** | high gravity | none — built for a ballasted Orbital |
| **Aftergrass** | dense atmosphere | none — the post-terraforming Mars crop |
| **Cleargrass** | shielded ground | none — built for a shielded Exclusion Zone |
| **Hushgrass · Pampas** | sheltered | none |
| **Bamboo** | real heat | none — the Dust Plain only reached +0.3 |

Six species wanting climates nowhere in the game, and six plots wanting a second species. **The fix was to make those wants meet**, not to invent more content.

### 25.2 Three plots gained a climate

Each is something the place should plausibly have had all along:

- **Backyard** — `wind: −0.30`. A garden is sheltered by definition; fences and houses. It also gives the opening plot some character of its own rather than being defined by having none.
- **Riverbank** — `temp: +0.35`. Warm as well as wet, which is what a river valley is, and what Bamboo wanted.
- **Exclusion Zone** — `wind: −0.40`. Decades of unchecked growth have grown up enough to break the wind. Thematically the strongest of the three: the shelter *is* the abandonment.

### 25.3 Species that had to move

Two could not be saved by a plot change, because the climates they wanted cannot exist in this set — no plot will ever be high-gravity or have dense air.

- **Ironroot** was the answer to a ballasted Orbital. Low gravity suits "grows short and holds on hard" equally well, so it became a squat vacuum grass — and Orbital's second answer. Note it needed `light: +0.40` too: Orbital's glare was hitting it full in the face, and its first re-homing attempt still measured 46%.
- **Aftergrass** was the crop of a thickened Mars. It is now the *patient* half of Mars — same dead ground, far slower about it, `shape 2.2`. Pioneer leads by hand, Aftergrass is what you leave running.
- **Cleargrass** wanted shielded ground; it now wants *good* ground — rich and sheltered. As the roster's best seed engine (×3.2 yield) that reads better anyway: it will only do its work somewhere pleasant.

### 25.4 Fit problems and rate problems are different repairs

A useful distinction that fell out of the tuning. A runner-up sitting at 45–65% of its plot's winner is failing for one of two reasons, and they need opposite fixes:

- **Poor climate fit** → fix the *climate vector*. Marram was at 48% on the Dust Plain with a fit of 0.80, fighting a glare it had no preference for; adding `light: +0.45` took it to 86%.
- **Good fit, low rate** → fix the *value*. Tussock had a fit of **0.97** on the Moor — better than the Rimegrass beating it — and still sat at 56%. That is not a fit problem and no climate change would have touched it. Raising its value took it to 79%.

Checking fit *before* reaching for a number saved several wrong repairs.

### 25.5 Bases re-solved, and Caesia was underpowered

Value changes moved the journey, so plot bases were re-solved against measured throughput. The Exclusion Zone came out wanting a base of **43** — higher than Orbital's — which was the solver reporting a species problem as a plot problem: Caesia, a Legendary, was simply too weak. Raising its value let the Exclusion Zone settle at 19.9, in order between Dust Plain and Orbital.

Final bases: 1.0 · 1.03 · 1.5 · 5.05 · 6.35 · 7.7 · 19.9 · 29.5 · 20. Mars is nominally lower than Orbital because it is 1.25 fields to Orbital's 0.8.

### 25.6 Measured

| | |
|---|---|
| Live answers per plot | Backyard 3 · Meadow 4 · Riverbank 2 · Chalk 2 · Moor 2 · Dust 2 · Exclusion 2 · Orbital 2 · Mars 2 |
| Journey | 2.13 · 2.02 · 2.26 · 2.00 · 2.18 · 2.11 · 2.15 · 2.13 × |
| Species with no home | none — lowest best-fit is 0.69 |
| §4.3 lap:grow | unchanged; Wild 1.03 on one field, Marram 1.14 on four, Sedge 1.78 on nine |

All headless checks pass: no duplicate keys, no permanent prime windows, value curves monotonic to grown then flat, ground immutable under 3,000 harvests, save/load clean.

**§18.1's target is met for the first time.** It has been open since the plots were authored.

### 25.7 Still open

- **§18.7's ending still has no mechanism** (§24.3). Unchanged and unaddressed; it remains the largest hole in the design.
- **"Why grass?" is still unanswered** since §24.2 withdrew "because grass terraforms".
- ~~§23's mastery tree is unbuilt~~ — **built** (§30). Nodes cost that species' own seed, tiers gate on its harvests.
- ~~Seed surplus still has no sink~~ — **the tree is that sink** (§30). A full Common tree is ~31 field-laps of seed.
- **`shape` is still a mechanical remap** rather than an authored choice — 17 of 27 species sit at 1.4 because that is where the old two-stage value landed.

---

## 26. Grass that travels — v1.5

§19.4 promised that "the same species behaves differently per plot… without needing a variant." Measured, that promise was gone: **the roster averaged 0.88 live plots per species**, and almost every specialist was a spike — Rainreed read 100% on the Riverbank and 15, 14, 4, 2, 0 everywhere else.

### 26.1 What makes a species broad or narrow

Two things, and neither is a dedicated parameter:

> **Breadth = a mild want, on an axis several plots share.**
> **Spike = a strong want, on an axis only one plot has.**

Fescue wants `temp −0.25` — one mild want — and reads 65/51/25/52/41 across the journey. Rainreed wants `water +0.75`, an axis unique to the Riverbank, and reads 100 then nothing. Low `hardiness` flattens the profile further, since it scales how much being off-target stings.

The plot set already contained clusters nobody was exploiting:

| Shared axis | Plots |
|---|---|
| rich soil | Meadow · Riverbank · Dust · Exclusion · Mars |
| bright | Chalk · Dust · Orbital |
| cold + dim | Moor · Mars |
| thin air + low gravity | Orbital · Mars |
| sheltered | Backyard · Exclusion |
| arid | Chalk · Dust |

Timothy was the clearest waste: it wanted `wind +0.5`, and windswept exists on exactly one plot. Retuned to a mild `fert +0.35` it becomes the seed engine you plant across five — the identity §17.4 always claimed for it.

### 26.2 Breadth costs peak

**A broad species is live on several plots and wins none of them** (from the Meadow onward — see below). Otherwise a portable crop dominates the local one and specialists become pointless.

That gives a real decision with a cozy shape: *one crop that works on three fields, or three crops each optimal on one.* Convenience against optimisation, rather than a right answer and a wrong one.

Nine species were retuned for breadth — Fescue, Timothy, Ryegrass, Bentgrass, Clover, Barley, Pampas, Stormgrass and (briefly) Cleargrass. Result: **Bentgrass is live on three plots** (Backyard, Meadow, Chalk Hill) and wins none; Clover and Barley on two each.

**The Backyard is exempt.** It is the tutorial plot at ×1 base, and letting ordinary grass win your own garden is the right read — nothing you plant while learning is wrong. It now carries nine live answers, which is undifferentiated *by design* rather than by accident.

### 26.3 Breadth is bracket-local, and that is a hard structural cap

Making a Common broad does not let it travel the whole journey. **A Common's raw value cannot compete on a ×20 plot however well it fits** — Fescue's value is ~4 against Pioneer's 85, and normalising within a plot cancels the base but not the species' own numbers.

So breadth means 2–3 plots *within your own bracket's range*, never nine. That is worth stating plainly because it caps what any amount of climate tuning can achieve.

**The arithmetic also caps the average.** With 9 plots and 26 sowable species, if each plot carries ~3 live answers there are 27 live slots in total, so the average is ~1.04 live plots per species — which is exactly what it now measures. Raising that average meaningfully means accepting more live answers per plot, not more travel per species. §18.1's "two or three per plot" and a high travel average are the same number pulling in opposite directions.

### 26.4 A measurement trap worth remembering

Two species read as dead that were not:

- **Bamboo** measured 48% on active rate at the Riverbank and **100% on idle** — it is the crop you leave standing, and an active-rate metric cannot see it.
- **Stormgrass** measured 49% active and **84% idle** on the Moor.

This is §16.5's warning arriving for the third time: a flat table cannot see a conditional winner. Any species that looks dead should be checked on **active, idle and seed** before it is touched.

Also caught: the openness sampler was striding 288s across a 172s dusk window, so **Duskthorn reported "0% open"** on Chalk Hill when it is exactly 12%. Sample narrow windows at a stride well under their width; several earlier figures in this document were quietly wrong because of it.

### 26.5 Measured

| | |
|---|---|
| Live plots per species | 1.04 average (was 0.88) · Bentgrass 3, Clover 2, Barley 2 |
| Live answers per plot | Backyard 9 (deliberate) · Meadow 2 · Riverbank 3 · rest 2 |
| Journey | 1.23×–3.40×, monotonic |
| Species with no home | none |

Still genuinely thin: **Timothy, Sunwheat and Bamboo** are live on no plot by active rate. Bamboo is fine on idle; Timothy should be judged on seed and is at 70% there; Sunwheat is the one that wants another look.

---

## 27. Rhythm, not rank — v1.6

Withdraws §26.2's rule that a broad species must never win a plot.

### 27.1 The thing §26 got wrong

§26 assumed each plot needs one peak species, so anything usable on several plots had to be capped below the local specialist. That is a hierarchy dressed up as a choice — the player still has a right answer, they are just allowed a convenient wrong one.

The better model:

> **Climate says WHERE a species works, and it may work on several plots at full strength.**
> **Within a plot, the choice is CYCLE — a fast cheap crop or a slow valuable one, both genuinely good.**

Nothing needs to be second-best. Two crops on the same ground can be equally strong and still a real decision, because they ask for different rhythms.

### 27.2 Why equal-rate pairs are a genuine choice

Peak rate is `value / growT` (§21.14), so **scaling both together holds the rate exactly** and changes only the cadence. A 55-second crop worth 16 and a 350-second crop worth 98 earn identically per second — and are completely different to play:

| | fast, cheap | slow, valuable |
|---|---|---|
| Suits | a tight lap on few fields | many fields, or coming back later |
| Idle value | low per patch | high per patch — this is the whole difference when you are away |
| Arriving early | costs little | costs a lot, so it wants a matched lap |
| §4.3 field count | 1–2 fields | 9+ fields |

So the decision is *how do you want to play this field*, with no power gradient attached to the answer. That is the cozy shape: no correct choice, only a rhythm.

### 27.3 Forgiving goes fast, demanding goes slow

Assigning the pairs turned out to have a rule sitting in the data already:

**A crop that punishes early cutting (`shape` 2.2+) is wasted on a tight lap and perfectly happy on a long one.** A forgiving crop (`shape` 1.0–1.4) pays the same whenever you arrive, which is exactly what a fast lap needs.

So `shape` and `growT` want to move together — and where they did not, the plot had no rhythm choice at all.

### 27.4 What changed

Four plots measured as having no cycle spread: Riverbank 1.2×, the Moor 1.1×, the Exclusion Zone 1.3×, Mars 1.0× — every good crop finishing within seconds of every other.

Eight species were rescaled, rate held constant to three decimal places:

| | was | now | rate |
|---|---|---|---|
| Sedge | 130s | **55s** | 0.173 |
| Stormgrass | 140s | **322s** | 0.143 |
| Rimegrass | 150s | **70s** | 0.108 |
| Tussock | 145s | **334s** | 0.110 |
| Caesia | 200s | **90s** | 0.300 |
| Ashgrass | 165s | **379s** | 0.279 |
| Pioneer | 300s | **141s** | 0.283 |
| Aftergrass | 220s | **484s** | 0.364 |

Every plot now has a real fast/slow choice — spreads of 2.0× to 6.1×. The Riverbank runs Sedge at 57s, Rainreed at 125s and Stormgrass at 350s, all within 1% of each other on rate.

### 27.5 Measured

| | |
|---|---|
| Cycle spread per plot | 2.0× – 6.1×, all nine |
| Live answers per plot | 2+, all nine |
| Journey | 1.35× – 3.40×, monotonic |
| §4.3 lap:grow | every crop has a field count that suits it — Wild at 1, Nullgrass at 9, Aftergrass beyond 9 |

Aftergrass at 484s now sits past what nine fields can lap, which is correct: it is the crop you plant on Mars and come back to tomorrow.

---

## 28. The economy was never calibrated — v1.7

Every balance pass from §25 to §27 measured **ratios**: within-plot rankings, journey step multiples, live-answer percentages. All of those are scale-invariant. So while the species table was retuned repeatedly, **every fixed constant in the game stayed exactly where it was**, and nothing was checking absolute scale at all.

### 28.1 What that cost

| | design target | measured | off by |
|---|---|---|---|
| Purchase pacing (§4.8) | one every 45–90s in hour one | every ~1s | ~50× |
| Hand vs two machines (§5, §14) | 2.5–4.6× | **452×** | ~100× |
| Mastery as a seed sink (§23) | absorbs surplus | a whole Common tree = **2 field laps** | ~15× |

A correction worth recording, because it nearly sent the fix the wrong way: the first measurement of "814 coins/sec on the opening plot" was taken on a **fully converted field of grown Fescue**. A real new player has Wild at mixed maturity, which measures **80 coins/sec** — almost exactly §14's original 95. **The opening never drifted.** What drifted was everything the opening is measured against.

### 28.2 Costs re-derived from the opening rate

At 80 coins/sec, a 45-second purchase is ~3,600 coins. The first upgrade was 350.

| | was | now | in opening seconds |
|---|---|---|---|
| Wider Swath | 350 | 3,600 | 45s |
| Keen Blade | 700 | 7,000 | 88s |
| Richer Soil | 870 | 8,700 | 109s |
| First plot | 3,200 | 30,000 | 375s (§10 wants ~5 min) |
| First machine | 5,200 | 48,000 | 601s (§10 wants ~8 min) |
| Land ladder | 3k → 487k | 30k → 4.9M | |

Mastery costs rose ~15×, so a full Common tree is now **31 field-laps** of that species rather than two.

### 28.3 Mowers needed a cutting deck

Machines could not be fixed by speed alone — the ratio stayed above 200× at *any* speed, because **the hand cuts a brush area (~21 cells a step) and a machine cut one cell at a time.** No travel speed closes a gap that is structural.

So a mower now has a **deck**: it takes a swathe of radius `machineDeck` per work action, which is what a mower actually is. With `speed 4.0 · work 0.30 · deck 2.4`:

- one machine earns **42 coins/sec** on a grown Fescue field
- it pays back its 48,000 in **19 minutes**
- the hand stays **19× ahead**

That is more than §14's 4.6×, and the old figure should not be restored: it was measured when a hand sweep paid 2,400, not 20,880. §5's actual guard is *"if playtesting shows players stationing mowers everywhere and never cutting, the ratio is wrong"* — at 19× that cannot happen, while machines still pay for themselves and still work while the game is closed, which is their real job.

**The silo turned out to be correctly sized already.** 60,000 fills in ~7 hours on the Wild grass a new player actually has — §5.2's "roughly a normal night's absence". It only looks small once a field is converted, which is exactly when Bigger Silos should start to tempt you.

### 28.4 The lesson

Relative tuning cannot detect absolute drift. Any pass that only compares species to each other needs an absolute check alongside it — **opening coins/sec, seconds-per-purchase, and hand-versus-machine** are the three that catch it.

---

## 29. Climate is flags, not decimals — v1.8

Supersedes the continuous −1…+1 axes of §21.2.

### 29.1 Why decimals stopped earning their place

Once §24 fixed every plot's climate permanently, the decimals were expressing a gradient nothing could move. The player never saw them — the UI shows "Cold" and a meter — so they were a designer-facing tuning surface only, and one that was actively hiding errors.

Every value is now **−1, 0 or +1**. A plot is cold or it is not; a species wants cold or it does not. The immediate win is that a plot reads as a list, and hostility reads as a **count**:

| Plot | Conditions | |
|---|---|---|
| Backyard | sheltered | 1 |
| The Meadow | rich · blazing | 2 |
| Riverbank | heat · waterlogged | 2 |
| Chalk Hill | barren · blazing · windswept | 3 |
| The Moor | cold · windswept | 2 |
| Dust Plain | heat · arid · rich · blazing | 4 |
| Exclusion Zone | rich · sheltered · irradiated | 3 |
| Orbital Farm | barren · blazing · low · thin | 4 |
| Mars | cold · rich · dim · low · thin | **5** |

Mars being the hardest ground is now legible without reading a single number.

### 29.2 Degree moved entirely into `hardiness`

With magnitudes gone, **`hardiness` is the only thing left expressing degree**, and the division is clean:

> **The axis says WHICH conditions a plant wants. `hardiness` says how much it minds being wrong.**

Wild at 0.15 barely notices where it is; Pioneer at 1.75 is dreadful anywhere but Mars. That fussiness is what earns a Legendary its ceiling — when Pioneer was briefly 0.70 it became the best species on seven of nine plots.

**And it finally has its floor.** §23.5 said `hardiness` needed a hard floor *before* any tolerance node was built; §23 then shipped three that stack — Weathered ×0.6, Rooted ×0.7, Settled ×0.5 — compounding to **×0.21 with no clamp**. A fully mastered Legendary would have grown well everywhere and collapsed nine plots into one. Clamped at **×0.5**, verified with every node bought at once.

### 29.3 A new dial: how hard a missing flag bites

Flags need a severity that decimals used to carry implicitly. `MISMATCH` is how much "wanting a condition the ground lacks" hurts:

| MISMATCH | plots with only one live answer |
|---|---|
| 1.00 | 5 — a species missing one flag craters |
| 0.75 | 3 |
| **0.55** | **0** |

It is now the single number deciding how many crops are live per plot. Too high and only exact matches survive; too low and vacuum grasses drift onto Earth plots.

### 29.4 It caught a content bug decimals were hiding

At first pass **Ironroot — a vacuum grass — won Chalk Hill**, because Chalk was `barren · blazing` and Ironroot wants exactly those two plus `low · thin`. It matched the plot completely and merely wanted more.

The fix was not a number. Chalk Hill's own blurb reads *"under an open sky"*, so it gained `windswept` — a condition Orbital does not have. That is the kind of error a decimal fudge conceals and a flag makes obvious.

### 29.5 Measured

All nine plots carry 2+ live answers; journey monotonic; every climate value is a flag; the hardiness floor holds under every tolerance node; save/load clean; no console errors.

Nine species pairs now share identical flag profiles — Rimegrass/Tussock, Caesia/Ashgrass, Pioneer/Aftergrass, Ironroot/Nullgrass, Marram/Dustbloom, Hushgrass/Pampas and others. **That is the design, not a collapse:** those are §27's fast/slow twins, which were always meant to share ground and differ on rhythm. Climate says where; cycle and value say how you play it.

### 29.6 Flags exposed six homeless species, and the rule that fixes them

The boolean conversion made a failure visible that decimals had been smearing over. **Sunwheat wanted exactly one flag — `blazing` — and no plot was *about* light.** Every bright plot (Chalk, Dust, Orbital) carries three or four conditions, so Sunwheat matched one and missed the rest; the gentle plots had no light at all, so it was penalised there too. It topped out at 46% and lived nowhere. Its `Daylight` prime made it worse: the most common window in the game, so §21.13 prices it lowest.

Checking all three axes turned up five more in the same state — including **Rainreed and Sedge, the Riverbank's own signatures**, displaced because Bamboo wanted `heat · waterlogged` exactly and they wanted only `waterlogged`.

> **Under flags, a species must match its home plot's WHOLE set, or something that does will take the plot off it.** A partial match is no longer a partial score; it is an invitation.

The repairs were nearly all thematic, and each plot's own blurb named the fix:

| | was | now | why |
|---|---|---|---|
| **The Meadow** | `rich` | `rich · blazing` | "Good open ground under a wide sky." One flag made it both crowded — six live answers, everything half-matching — and homeless for the game's sun grass. Sunwheat now wins it and the plot drops to a real choice of two. |
| **Chalk Hill** | `barren · blazing` | `+ windswept` | "Under an open sky." Orbital's Ironroot was winning Chalk on an exact two-flag match; Orbital is not windy. |
| **Rainreed · Sedge** | `waterlogged` | `heat · waterlogged` | A warm river is what they live in. |
| **Duskthorn** | `arid · barren` | `barren · blazing` | Chalk lost `arid` in quantisation. |
| **Moonfescue** | `cold · dim` | `cold · windswept` | No plot was cold-and-dim but not also Martian. |
| **Cleargrass** | `rich · sheltered` | `sheltered` | The only rich-and-sheltered plot is the Exclusion Zone, which is *also* irradiated — and radiation guts seed. The roster's best seed engine had no ground that would let it work. "Given good ground and still air" is a sheltered garden. |

Afterwards only **Ryegrass** sits under the line, at 74%, and that is correct: §16.4 defines it as "no gimmick at all — the baseline everything else is judged against". A control that is always decent and never optimal is doing its job.

Every plot now carries 2–4 live answers, the Riverbank has its own signatures back, and the journey stays monotonic.

---

## 30. Reconciliation — what shipped vs what was written

The document and the code had drifted. This section records the differences rather than rewriting history, since §1's rule is that sections are append-only. **Where an earlier section conflicts with this one, this one is what the code does.**

Status trackers were corrected in place — an open-items list is meant to describe now, not then.

### 30.1 The mastery tree shipped in a different shape than §23 specced

§23 was written before the design settled and describes four named tiers. What was built is three layers with different names, and one of §23's tiers does not exist at all.

| §23 specced | What shipped |
|---|---|
| Tier 1 **Husbandry** | **Trunk** — Vigour · Body · Setting, five levels each |
| Tier 2 **Adaptation** | folded into the **Hardy** branch (Rooted · Thrifty · Settled) |
| Tier 3 **Timing** — prime window width | **does not exist** |
| Tier 4 **Signature** | **Crown** — one authored per species |
| "shared shape, bespoke capstone" | **four branch archetypes**, two per species, plus six crown kinds |

**Tier 3 was dropped deliberately.** §22.5 measured that widening a prime window is worth *literally nothing* under §21.13's pricing — the price is derived from the width, so average income is flat across a 3× widening. A "longer prime" node would have been a capstone-tier purchase that did nothing, and freezing the price to rescue it was a hack. Prime is not in the tree.

What is actually in it:

- **Branches:** Quick Hand (for grass you lap yourself) · Standing (for grass you leave standing) · Seedsmith (for grass you grow to spread) · Hardy (for grass you want to travel). Sorted by how you play, not by power.
- **Crowns:** Volunteer · Openhanded · Steadfast · Native · Windfall · Endless.
- **Gates:** branch nodes at 0 / 250 / 900 harvests, crown at 2,500, and at 6,000 the other branch opens — specialise while it matters, complete afterwards.
- **Costs:** trunk `1800 × rarity × 1.75^level`, branch `6000 × rarity × 2.4^depth`, crown `90000 × rarity`. A full Common tree is ~31 field-laps of that species' seed.

### 30.2 §26's travel figure no longer holds

§26 measured **1.04 live plots per species** under continuous climate. Under flags it is **0.81**, because a partial match is no longer a partial score (§29.6) — species cluster harder onto the plot whose whole flag set they match.

§26's *mechanism* still stands (breadth is a mild want on a shared axis; spike is a strong want on a unique one), but flags make breadth harder to express, since there are no mild wants any more. **This is an unresolved tension between §26 and §29** and is the most likely thing to want revisiting.

### 30.3 Numbers that moved after their section was written

- **§25.2's plot climates** were decimals — `wind: −0.30`, `temp: +0.35`, `wind: −0.40`. All are flags now (§29).
- **§27's rescale table** recorded rates held constant to three decimals. Three have since moved deliberately: **Tussock** 0.110 → 0.132, **Ashgrass** and **Caesia** likewise, all raised in §25/§29.6 to keep their plots' second answers live. The *principle* — scale `growT` and `value` together and the rate is untouched — still holds; those specific rows no longer read as constant.
- **§29.1's plot table** listed the Meadow at one condition. It gained `blazing` in §29.6 and now has two. Corrected in place.
- **Costs throughout §4.8 and §10** predate §28's calibration by roughly 10×.

### 30.4 Open items that are now moot

- **"Climate kit needs a progression gate"** — the kit was removed entirely in §24.
- **"Gating kit behind research is not yet built"** (§21.7) — same.
- **"Seed surplus has no sink"** (§21.16) — the tree is the sink (§30.1).
- **"`hardiness` needs a floor before any tolerance node exists"** (§23.5) — three tolerance nodes shipped without it, compounding to ×0.21; now clamped at ×0.5 (§29.2).

### 30.5 Still genuinely open

1. **§18.7's ending has no mechanism.** Removing ground-altering (§24) left the Mars win condition with nothing driving it, and withdrew §18.6's answer to "why grass?" without replacing it. Largest remaining design hole, and the only one needing a decision rather than work.
2. **The simulation is driven by `requestAnimationFrame`**, so it stops in a hidden tab — §14 flagged this and §8's companion mode depends on it. `App.jsx` already passes `dt` into a core that does not care where time comes from, so the fix is contained.
3. **`shape` is still a mechanical remap** — 17 of 27 species sit at 1.4 because that is where the old two-stage value landed. Which crops are genuinely forgiving and which demanding is unauthored.
4. **§26 vs §29** — see §30.2.
5. **Nothing has been playtested since §28's calibration**, which changed every cost in the game.

---

## §31 — Research gets its own door

### 31.1 Why it left the shop

Mastery (§23) shipped as a sixth tab inside the shop, which was wrong on two
counts and only became obvious once the tree had real content in it.

The shop is where **coins** go. Mastery is where **seed** goes, and the depth
gates are paid in **harvests**, which cannot be bought at all. Filing all three
behind one button implies one economy with one currency; there are two, and the
whole point of §23 is that money buys breadth while time buys depth. A tab is
the weakest possible signal of that.

The second count is simple space. Five tabs of shopping and one tab that is a
tree does not read as a menu — the tree is the deepest screen in the game and
was the one you were least likely to open, because it sat behind a button
labelled with the other thing.

So: **Research** is its own button in the top bar, keyed to **R** beside the
shop's **E**. Same content, same actions, same gating. No mechanical change.

### 31.2 The legend and the dev panel are gone

The legend was a standing panel explaining the field's colours. It earned its
place when the render was the product; it does not now that a cell's story is
told by the inspector on hover and the seed list on demand. It was permanent
screen furniture answering a question you stop asking in the first minute.

The dev panel went with the Dev button that opened it. Every dial it exposed
(`DEV_ROWS`) was a render or feel tunable, and tuning has moved into measurement
against the core (§28) rather than sliders over a live field. `Legend.jsx`,
`DevPanel.jsx` and `DEV_ROWS` are deleted rather than hidden — a dev affordance
kept "just in case" is how a prototype accumulates two of everything.

The top bar is now three buttons: **Shop**, **Research**, **Reset**.

---

## §32 — Rarity stops selling income

Playtest report: *"Fescue gives around $3 where Cleargrass gives me $50, and I
have access to both pretty much right at the beginning."* Both halves were true,
and the second half of the investigation found something worse than the first.

### 32.1 The acute bug: the tutorial plot was the easiest to specialise on

The Backyard was `wind: -1`. Under boolean flags (§29) a plot's hostility is a
COUNT — but a count of ONE is not a mild climate. It is a narrow lock with a
cheap key: any species wanting exactly shelter and nothing else scored a perfect
fit and collected the full thriving premium, on turn one, for free.

Three species wanted exactly that — Hushgrass (R), Cleargrass (E), Pampas (E).
All three were orphans of §24: their roles were written when an environment kit
existed and shelter was something you BUILT. With the kit gone, the only
sheltered ground left was the plot you are given.

Measured on the Backyard, the swing was worse than the base gap:

    Cleargrass   value ×1.55   (thriving, perfect fit)
    Fescue       value ×0.73   (wanted `temp: -1`; the Backyard is temperate)

A 2.1× swing on top of a 6.9× base-value gap, on the starting plot, against the
starting grass. The starting grass was mismatched on the starting ground.

**Fixed:** the Backyard has NO flags — it is the only plot like that, and zero,
not one, is what "mild" means here. Fescue wants nothing either; "shrugs off a
chill" is TOLERANCE, which is what low hardiness already said, and `temp: -1`
said something different and stronger. The shelter species moved to the
Exclusion Zone, whose blurb already described ground grown up enough to break
the wind.

### 32.2 The real bug: rarity was a second income ladder

The acute fix was not the answer to the actual question, which was *"should there
really be a base value gap?"* Measuring the roster:

    per-cut value spread    37×   (4.8 → 176)
    growth-time spread      14×   (35s → 484s)
    coins/SECOND spread    4.8×

Most of the gap was already just growth time — honestly earned by waiting, and
exactly the rhythm trade §27 asked for. The remainder was rarity, and base
coins/sec by bracket read **C 0.143 · R 0.131 · E 0.174 · L 0.275**: Rare was
already paying LESS than Common. Rarity was selling income badly and
inconsistently, while the plot base multiplier (1.0 → 29.5) sold it properly.
Two exponential ladders multiplied into one thousandfold curve, and every
species was obsolete the moment the next one landed.

**Value is now derived, not authored.** There is no field to type a bigger
number into:

    value = BASE_RATE(0.15) × growT × shapeComp(shape) × pay / (prime ? 1.6 : 1)

Every species earns the same coins per second at full growth. A hard curve is
compensated because you cannot bank it early. A prime window divides the base by
exactly what the window averages (×1.6 anywhere, by §21.13's pricing) — so a
primed species pays the common rate if you ignore its window and beats it only
if you show up. `pay` is the only licence to sit off the line and must be bought
back visibly: Cleargrass pays 0.55 and returns it four times over in seed.

Verified: unprimed species now sit within **1.18×** of each other.

**What rarity buys instead is a WINDOW or a SEED HABIT.** Capability, not
magnitude. Commons are plain grass with no condition; everything above names one.

### 32.3 The bloat was measurable, not a matter of taste

27 species resolved to **15 distinct climate vectors. 20 of 27 wanted literally
the same ground as something else**, and within each group the only difference
was the number — so the lower-rarity member existed purely to be obsoleted. That
is why the roster read as bloat: it was not 27 choices, it was 15 with a
discarded draft attached to most of them.

**Cut seven** — Rimegrass, Tussock, Marram, Sedge, Hushgrass, Pampas, Caesia.
Twenty remain. At most two species per climate, and where there are two they are
a RHYTHM PAIR: same ground, same coins per second, opposite lap.

    Riverbank   Rainreed 110s  ·  Bamboo 260s
    The Moor    Moonfescue 85s ·  Stormgrass 300s
    Dust Plain  Barley 95s     ·  Dustbloom 175s
    Exclusion   Cleargrass 150s·  Ashgrass 380s
    Orbital     Ironroot 120s  ·  Nullgrass 280s
    Mars        Pioneer 140s   ·  Aftergrass 480s

You pick the one that matches how often you intend to come back, not the one
that pays more. Cleargrass was also re-gated from `totalSeed 3000` — a generic
stat completable entirely in the Backyard, which is why it arrived at the start —
to 200 harvests in the Exclusion Zone, matching its siblings.

### 32.4 Travellers vs specialists

A species naming ONE flag is a subset of several plots at once and stays live
across the whole game; a five-flag species is pinned to one address. That is now
the explicit split. Timothy (`fert+`), Clover (`fert-`), Bent (`wind+`) and
Sunwheat (`light+`) are the travellers, and they are why plots without a
dedicated pair still have options.

Hardiness follows from it: **fussiness now tracks specialisation, not rank**
(`[0.35, 0.60, 0.90, 1.10, 1.25, 1.40]` by flag count). It used to rise with
rarity, which made "Legendary" promise both *valuable* and *fussy* from one word.

### 32.5 Thriving was the same ladder, hidden

`THRIVE` multiplied once PER MATCHED AXIS, so being home paid **1.55^n**:

    1 flag  ×1.55      3 flags ×3.72      5 flags ×8.95

Flag count rises with how late a species is, so this was the rarity income ladder
rebuilt inside the fit system — invisibly, and it would have survived §32.2
untouched. Being home is a FLAT premium now (the mean across matched axes).
Naming more conditions is already rewarded by the mismatches you dodge and
already punished everywhere else by hardiness; it does not also need a bonus.

### 32.6 The plot bases had to be re-solved

With both hidden ladders gone, the nine base multipliers are the ONLY income
ladder left — and they had never had to carry it alone. Mars was paying LESS per
second than the Orbital Farm, because it had been leaning on Aftergrass'
hand-written 176 rather than on its own base of 20.

Re-solved so each plot's best crop earns ~1.75× the last:

    1.0 · 1.27 · 1.87 · 2.96 · 6.05 · 10.57 · 16.66 · 32.46 · 56.8

### 32.7 What it measures out at

    income ramp          exactly 1.75× per plot, monotonic through Mars
    every species        reaches #1 or #2 on some plot (Bent #3; Wild is the
                         deliberate fallback and tops nothing)
    Common viability     a Common is within 1.0–2.3× of the best crop on EVERY
                         plot — Fescue is #1 on the Backyard outright
    unprimed rate spread 1.18×

The last line is the one that answers the report. There is no longer a plot
anywhere in the game where the grass you start with is not worth planting.

### 32.8 Still open

- `landCost` still grows 2.05× per plot against a 1.75× income ramp, so each
  plot takes ~17% longer to afford than the last, compounding. That may be the
  correct idle-game shape — upgrades and mastery are meant to absorb it — but it
  has not been measured against real playtime.
- The mastery trees were pruned to the surviving 20 but their branch/crown
  assignments were not revisited against the new flat-rate economy.
- Nothing here has been playtested; it is measured.

---

## §33 — Land instead of a multiplier, and real places

### 33.1 The base multiplier is gone

Each plot carried a flat income multiplier climbing 1.0 → 56.8. After §32 pulled
the ladders out of species values and out of thriving, it was the only income
ladder left in the game — and it was the least motivated thing in it. Nothing in
the fiction explains why the same work pays fifty-seven times more on Mars, and
it drove per-cut values to 13,656 coins, which is not a number a game about
mowing a lawn should print.

Removed entirely. `plot.base` no longer exists.

**What replaces it is the ground.** `cells` scales a plot's AREA, spread now from
0.45 to 8.5 — 4,500 cells in the Backyard against 85,629 on Mars.

### 33.2 Sinai: Rich → Barren

A dust plain that is fertile is a contradiction the blurb had to argue its way
around. Sand and scoured rock are barren; saying so costs nothing and reads
instantly. Dustbloom follows it (`temp+ water− fert− light+`) and still matches
its home on all four flags.

### 33.3 Svalbard replaces the Moor

The Moor and Chalk Hill were both WINDSWEPT — the same headline condition on two
plots one step apart, which is why they read as the same place twice. Svalbard
trades wind for DIM: at 78°N the sun barely clears the horizon, so the light is
the hostile thing, not the exposure. Daylight drops to 0.25 and a third of the
year is blizzard, which suits Moonfescue's night window and Stormgrass's storm
window better than the Moor ever did. Both move to `temp− light−`.

Windswept now belongs to the Badlands alone.

### 33.4 Ground buys SLOTS, because it does not buy income

Measured first, which is the only reason this section exists. A machine is work-
and travel-limited, not land-limited: on a field twice the size, one mower earns
exactly the same. At twelve machines each, **Mars (85,629 cells) earned 2,869/s
against Chernobyl's (45,156 cells) 8,803/s.** More ground was not a reason to buy
anything, so "more land to plant grass on" was not yet true in the engine.

A plot now supports **one machine per 6,000 cells of area** — 1 in the Backyard,
14 on Mars, 49 across the whole map. Land raises the ceiling; machines fill it;
the machine price ladder decides how fast. At full build-out:

    Backyard    1 slot        35/s          Chernobyl   8 slots    5,703/s
    Meadow      1 slot        58/s          Orbital    10 slots    3,482/s
    Mekong      2 slots      829/s          Mars       14 slots    8,166/s
    Badlands    3 slots      334/s
    Svalbard    4 slots    1,211/s          total              21,334/s

Machines are now the main sink and were repriced to suit: at the old 1.22 growth
the 49th machine cost 960M. **12,000 × 1.12ⁿ** puts all 49 at ~27M, about 24
minutes of endgame income. Land is deliberately the MINORITY sink — pricing it as
the main purchase would double-charge for the same income — at **20,000 × 1.95ⁿ**,
~4.4M for all eight, with paybacks between 47s and 345s.

### 33.5 Two performance bugs the bigger fields exposed

Both were pre-existing and both would have stalled the browser at the new sizes.

- **`speciesValues` was recomputed per cell.** The machine targeting scan calls
  it once for every cell in the field, and it rebuilds an eight-axis climate solve
  and the whole mastery table each time. Now memoised behind an epoch bumped on
  any upgrade or mastery purchase — the only things that can change it.
- **`retarget` was O(cells) per machine per retarget**, several times a second.
  At 85,000 cells that is millions of maturity solves a second. Replaced with an
  expanding ring search that stops once no further ring can beat the best distance
  found. Identical answer; reads a handful of rings when grass is standing.

### 33.6 Finding: machines prefer the SLOW half of every rhythm pair

Measured at twelve machines, the long-lap species wins every pair:

    Mekong    Bamboo    3.95×      Chernobyl  Ashgrass   5.11×
    Svalbard  Stormgrass 1.95×     Orbital    Nullgrass  1.69×
    Sinai     Dustbloom 3.78×      Mars       Aftergrass 2.14×

This **contradicts §32.3 and §21.14**, which hold that shape 1.0 and a short lap
are what machines want. The cause is that a machine's rate is limited per CUT,
not per second of growth, so per-cut value — which is just growth time — decides
its income. The rhythm pair is therefore not a real choice for idle play: slow
always wins.

Not fixed here. It predates this section; the measurement only exposed it. The
fix is mechanical rather than numeric — machine throughput needs to read the
value actually standing rather than the value of whatever cell it lands on.

### 33.7 Real places

Names now draw on real ground, chosen so the real climate matches the flags:

    Riverbank       → Mekong Delta     hot, flooded, rains over half the time
    Chalk Hill      → The Badlands     eroded rock, thin soil, wide open sky
    The Moor        → Svalbard         78°N, snow, a third of the year weather
    Dust Plain      → Sinai Desert     sand, 72% daylight, rain 6 days in 100
    Exclusion Zone  → Chernobyl        forty years alone, forest grown back

Backyard, The Meadow, Orbital Farm and Mars keep their names — the first two
because being ordinary and yours is the point, the last two because they already
are what they are.

### 33.8 Still open

- **Plot income is not quite monotonic**: Chernobyl (5,703/s) out-earns the
  Orbital Farm (3,482/s) despite costing half as much. One inversion, one step
  wide, and Mars is correctly the best.
- §33.6 above, which is the largest of these.
- Land and machine prices are calibrated against measured machine income only.
  Hand income at each stage has not been measured since §28.
- Nothing here has been playtested.

---

## §34 — Fertility is a quality, and a prime is a condition

### 34.1 No grass may prefer rich soil

Playtest note, and it is correct: *all* grass would rather have good soil. A
plant that copes on thin ground is exhibiting a TOLERANCE, not a preference.

The old model claimed otherwise. Fertility sat in the two-sided preference table
beside temperature and water, so a species marked `fert: -1` was read as WANTING
barren ground — and was therefore **penalised for being moved somewhere better**.
Timothy, meanwhile, existed almost entirely to prefer `fert: +1`, which is to say
its whole identity was preferring the thing everything prefers.

Fertility now leaves `AXIS_MODS` and works one way only:

    rich ground     +35% value to EVERYONE, no exceptions, no way to want otherwise
    barren ground   −45% ready for everyone, −10% for the species that tolerate it

`fert: -1` on a species is a declaration of tolerance. It is never punished on
good soil for holding it, it collects the rich bonus there like anything else,
and it earns no thriving premium and no misfit either way.

This is also the one honest "this ground is better" dial left after §33.1 deleted
the base multiplier — and unlike that multiplier it is motivated. Fertile places
pay more because they are fertile.

**`fit()` had to follow.** It still counted fertility, so it printed 0.82 for
Ashgrass in Chernobyl while `plotMods` applied no penalty at all — the number on
screen disagreeing with the simulation beneath it. Both skip fert now.

### 34.2 Svalbard's pair, corrected

Stormgrass takes **wet**, as asked — and the cold, which Moonfescue was wrongly
holding. Svalbard is `cold + wet + dim`, all three true of the real place, and
Stormgrass names all three: the only species that matches it whole.

Moonfescue keeps only **dim**. "Comes up silver after dark" was never a claim
about temperature, and one mark makes it a TRAVELLER (§32.4) — respectable on
Svalbard, respectable on Mars, and a tight lap anywhere you are watching a clock.
It ranks #2 on both.

### 34.3 A prime is a CONDITION, not a window

Primes were eight fixed windows, so a species could ask for exactly one thing —
day, or rain, or a storm. They are now composed from ATOMS that must all hold at
once, which makes "cold nights" and "storms after dark" expressible without
authoring a bespoke entry for each:

    day · night · dusk · dawn · clear · rain · storm      clock and weather
    cold · heat · dim · blazing · still · rads            ground

The two kinds price differently, and the distinction is the interesting part.
Clock and weather atoms turn on and off as a plot runs, so they narrow the
window. **Ground atoms are constants** — they do not narrow anything on the plot
that has them; they decide WHICH PLOTS the species can prime on at all. Somewhere
the ground atom fails, the species never primes and pays the plain rate forever.

`open` multiplies across atoms, which §21.13's per-plot pricing then converts to
a payout, so a two-atom condition is automatically rarer and automatically pays
more. Nothing about the pricing needed changing.

    Sunwheat    daylight and clear skies          Duskthorn   dusk and clear skies
    Rainreed    rain and warm ground              Dustbloom   daylight, clear skies, warm ground
    Moonfescue  darkness                          Ashgrass    darkness and radiation
    Stormgrass  a storm and darkness              Aftergrass  darkness and cold ground

Stormgrass now holds the narrowest condition in the game: a blizzard, after dark,
on the one plot that is cold and wet.

### 34.4 Timothy is cut — nineteen species

With `fert: +1` gone as a preference, Timothy became climate-neutral and joined
Wild, Fescue and Ryegrass as a fourth grass wanting nothing. Its job — the cheap
early buy that funds sowing a whole plot — went to **Clover**, which now costs
1,200, sheds seed at 1.7× and pays 0.85 of the line to balance it. Clover's
barren mark reads correctly under §34.1: a tolerance that costs it nothing on
good ground.

### 34.5 Measured after

    every plot        its authored specialist is #1, at fit 1.00
    Backyard          Fescue and Ryegrass tie at #1; Clover now reads fit 1.00
    Svalbard          Stormgrass #1 (1.00), Moonfescue #2 (0.84)
    Chernobyl         Ashgrass #1, Cleargrass #2, both fit 1.00
    Mars              Aftergrass and Pioneer tied, both fit 1.00
    per-cell rates    0.16 – 0.37 across all nine plots

That last line is not a ramp and is not supposed to be one — §33.1 moved
progression to area and machine slots, so per-cell rate should be flat. The
spread that remains is the rich-soil bonus doing its work.

### 34.6 Still open

- §33.6 stands: machines still prefer the slow half of every rhythm pair.
- Radiation is arguably the same shape of mistake fertility was — nobody *wants*
  to be irradiated. It is left alone because the fiction actively wants two
  species that love it, but if that ever reads wrong, `rad` should become a
  tolerance on the same pattern.
- Nothing playtested; measured only.

---

## §35 — Light becomes a rhythm, wind becomes a tolerance

### 35.1 Dim and Blazing are gone; a species grows by day or by night

Asked directly what Dim and Blazing did, and the honest answer exposed the
problem: **there were two light numbers and they were unconnected.**

    light flag (Dim / Blazing)     how INTENSE the light is    bent growth and value
    daylight fraction (0.25–0.72)  how much of the cycle is DAY drove prime windows only

So "Blazing" told you nothing about day length. The Orbital Farm read Blazing on
a 50% day; Svalbard read Dim on a 25% day. They correlated by authoring accident.
Worse, the flag's effect was invisible — nothing on screen said it was happening.

**The flag is deleted from every plot.** A species may now prefer to grow BY DAY
or BY NIGHT: it banks full seconds in its own phase and `OFF_PHASE` (0.3) of a
second in the other. The plot's daylight fraction is therefore the whole of what
light means, and it is a number the player can already see.

`phaseElapsed` integrates this analytically over the plot's cycle rather than
sampling — exact, and free. Verified: over whole cycles it matches
`n·T·(d·r₁ + (1−d)·r₂)` on all nine plots, and a species with no preference is
untouched.

**Normalisation was required and nearly missed.** Unnormalised, a day-grower and
a night-grower both banked 0.65 on a 50/50 plot while a species with no
preference banked 1.00 — so having a light preference was a *pure penalty* and
Sunwheat was strictly worse than Ryegrass everywhere. `PHASE_NORM` makes a
preference exactly neutral at daylight 0.5:

    Sinai (72% day)     day-grower 1.24×   night-grower 0.76×
    Backyard (55%)      day-grower 1.05×   night-grower 0.95×
    Svalbard (25%)      day-grower 0.73×   night-grower 1.27×

**It does not force the prime.** Nullgrass grows by day and primes after dark, so
it must be left standing through the light and cut in the darkness. That is the
point of keeping the two systems separate.

### 35.2 Wind joins fertility as a quality

Nothing enjoys being blown about. As a preference wind was measurably INVERTED:
a wind-loving grass collected **1.12× seed on ordinary ground and only 1.00× on
the windy plot**, so preferring a condition meant being punished everywhere else
rather than rewarded where it held.

Wind only ever touched seed, and now it only ever costs it — a windy plot is
−55% seed for everyone, −15% for a species that tolerates it. **Sheltered is
deleted**: a plot that is not windy is simply normal. `wind: 1` on a species now
reads as "tolerates wind", exactly parallel to `fert: -1` under §34.1.

### 35.3 Bentgrass is cut; Ryegrass takes the machine job

With wind gone, Bentgrass had nothing left — the same shape of hole that killed
Timothy in §34.4. Its real identity was never the wind but **shape 1.0**: the one
grass worth the same rate whenever it is cut, which is what a mower wants. That
job moved to Ryegrass, which was otherwise just "a slower Fescue". Eighteen
species, and the Backyard pair is now a genuine fork — Fescue for hands, Ryegrass
for machines.

### 35.4 The Badlands needed a real preference back

Converting fert and wind to qualities left the Badlands with NO climate at all,
and its own specialist Duskthorn with no marks — therefore no penalty anywhere.
It went straight to #1 on the Backyard, the Meadow *and* the Badlands, which is
§32.1's bug returning by a new route.

Both gain `temp: +1`. Sun-baked eroded rock at 65% daylight was always hot; the
flag simply says so. Duskthorn now tops the Badlands alone, and is off the early
plots entirely.

**Watch this pattern.** Every axis converted from preference to quality removes a
place something could belong. Three plots — Backyard, Meadow, Chernobyl — now
have one preference flag or none, and are contested by travellers rather than
owned by a specialist. That is acceptable, and it is also the budget spent.

### 35.5 Where the roster stands

Eighteen species, twelve distinct identities (preferences plus growth phase).
Every plot's authored specialist tops it. The four remaining shared identities:

    (no preference)      Wild · Fescue · Ryegrass · Clover   the plain commons
    heat + wet           Rainreed 110s · Bamboo 260s          rhythm pair
    barren, low-g, thin  Ironroot 120s · Nullgrass 280s       rhythm pair
    cold, low-g, thin    Pioneer 140s · Aftergrass 480s       rhythm pair

The three pairs are the §27 design. The four commons look redundant to the
ranking metric — Ryegrass reaches only #4 and Clover #5 — but that metric
measures perfect hand-cutting only, and **cannot see either of their jobs**:
Ryegrass is the shape-1.0 machine grass and Clover is the 1.7× seed engine.
Cutting on a number that cannot measure the thing being cut would be a mistake.
So: no further condensation, and the roster stops at eighteen.

### 35.6 Still open

- §33.6 stands, and §35.3 sharpens it: machines prefer the slow half of every
  rhythm pair, so Ryegrass being "the machine common" is a claim the current
  machine model does not really support.
- Radiation is now the last axis that is arguably a quality wearing a
  preference's clothes. Left alone deliberately — Cleargrass and Ashgrass have
  nothing else, and converting it would strip them exactly as §35.3 stripped
  Bentgrass.
- Nothing playtested; measured only.

---

## §36 — A prime pays the same everywhere

### 36.1 Window width becomes the income, not the multiplier

Challenged directly: *"why does pay per timed cut differ. it should be the same
across the plots, if a window is shorter it should still pay the same, that's
just the decision making steps that is needed."* Correct, and it dissolves a
tension §35 had been working around.

§21.13 priced narrow windows HIGHER so that every window averaged ×1.6 wherever
it was planted. That killed a real bug — a plot quietly supplying its own
species' window — but it over-corrected: with income held constant across plots,
**day length could only ever affect rhythm, never suitability.** Which is exactly
why §35.1 then had to invent a growth-phase mechanic to make daylight mean
anything. Two systems pulling in opposite directions, one of them only there to
undo the other.

**`PRIME_PAY` is now a constant ×2.2.** A narrow window does not pay more per
cut; it comes round less often. The WIDTH is the income effect, so nothing else
has to supply one, and the number on screen is the same number everywhere — which
the old formula could never say.

    Sunwheat  Meadow (43% open)    ×2.2 per cut   1.52 average   1.00× (its home)
    Sunwheat  Sinai  (68% open)    ×2.2 per cut   1.81 average   1.20×
    Sunwheat  Svalbard (13% open)  ×2.2 per cut   1.15 average   0.76×

### 36.2 Calibrating against the home plot, and the softer phase

A flat multiplier has one sharp edge: a species whose condition opens 10% of the
time earns far less than one open 68%, on every plot, forever. Duskthorn's clear
dusk is 10.2% at home; Dustbloom's hot clear day is 67.7%. Unpriced, Duskthorn
would be structurally poor everywhere.

So each primed species is calibrated against the openness on **its own home
plot** (`WINDOW_HOME`), read off the live plot data rather than authored, so it
tracks if a plot's weather or day length is ever retuned. It earns the going rate
at home and less away from it, which is the shape we wanted all along.

`OFF_PHASE` also softens from 0.3 to **0.55**, narrowing the growth-phase spread
from 1.69× to 1.32×:

    Svalbard (25% day)   day-grower 0.855   night-grower 1.145
    Backyard (55% day)   day-grower 1.029   night-grower 0.971
    Sinai    (72% day)   day-grower 1.128   night-grower 0.872

### 36.3 Note: the two now compound, deliberately

For a species whose growth phase and prime agree, location hits twice — Sunwheat
in the Sinai is 1.20× on window width and 1.13× on growth, about 1.35× in all;
on Svalbard 0.76 × 0.855 ≈ 0.65×. A ~2× swing across the map.

That is the intended reading — a sun grass strongly belongs in sunny places — and
it is now delivered mostly as OPPORTUNITY (the window comes round more) rather
than as a penalty on the grass itself. Worth watching in play; if it bites too
hard, `OFF_PHASE` is the dial, because the window half is the half that is
carrying the meaning.

### 36.4 Measured after

    every plot        its authored specialist is still #1
    per-cell rates    0.159 – 0.370 across the nine plots
    never top-3       Wild (the fallback), Ryegrass #4, Clover #4 — both by a
                      metric that measures perfect hand-cutting only and cannot
                      see the machine job or the seed job (§35.5)

`PRIME_MAX`, `MIN_OPEN` and the `primePrice` formula are deleted.

### 36.5 Still open

- §33.6 stands: machines prefer the slow half of every rhythm pair.
- `growsBy` remains invisible in the UI — no inspector line, no picker hint.
  That is the real reason it reads as a penalty rather than as information, and
  it is now the most valuable small change left.
- Nothing playtested; measured only.

---

## §37 — The growth phase becomes visible

`growsBy` shipped in §35 with **zero UI references**. A hidden growth penalty is a
tax; the same penalty labelled is information, and that gap was the real reason it
read as a punishment rather than as a preference.

### 37.1 What it shows now

- **Seed list** — a sun or moon sits beside the grow time, lit amber when that
  phase is currently running on the plot you are looking at and dimmed when it is
  not. It updates live as the plot's clock turns, so the list itself tells you
  what is worth sowing right now.
- **Hover panel** — states it outright: *"Growing fast — this is its daylight"*
  or *"Growing slowly — waits for dark"*.
- **Species detail** — carries the wordy version, so the icon is explained the
  first time it is met rather than being a glyph you have to decode.

Both read `growsBy` and a new `inPhase` on the species rows, computed from the
viewed plot's own clock.

### 37.2 A bug this exposed

`inspect()` was still measuring raw wall time — `(now - cutAt) / 1000` — while
`maturity()` had moved to phase-weighted time in §35.1. So the hover panel could
call a patch grown while the simulation disagreed, and its countdown was wrong for
every one of the eleven species with a phase. Both now go through `grownSecs`.

The countdown needed more than a swap. **Growing time left is not real time left**
once a species only counts half the clock, and the relationship is not linear —
it depends where in the cycle you are standing. `timeToGrown` bisects the
(monotonic) phase integral to invert it exactly. It runs for one hovered cell, so
forty iterations cost nothing.

### 37.3 Still open

- §33.6 stands: machines prefer the slow half of every rhythm pair.
- The field render does not yet distinguish a patch that is growing fast from one
  that is idling — only the panels say so. Colour-shifting grass by phase would
  make it readable without hovering, and is the obvious next step.
- Nothing playtested; measured only.

---

## §38 — Every plot is the same size

Asked for flatly, and it turned out to fix a rendering bug rather than only a
consistency one.

### 38.1 Oversized plots were never visible

`cells` scaled a plot's area from 0.45 to 8.5 (§33.4). But `paintField` draws the
field at NATURAL size and centres it — `drawW = f.w * cellPx` — so a field larger
than the canvas is **cropped, not scaled down**:

    Backyard       90×50    →  1080×600px    100% visible
    Mekong Delta   147×82   →  1764×984px     83%
    Svalbard       208×116  →  2496×1392px    41%
    Chernobyl      284×159  →  3408×1908px    22%
    Mars           391×219  →  4692×2628px    12%

**About an eighth of Mars was ever on screen.** The later the plot, the less of
your own ground you could see, which is the exact opposite of what buying it
should feel like. Every plot is 1.0 now — 134×75, 10,050 cells, 1608×900px — so
the field fills the viewport almost exactly and is fully visible everywhere.

### 38.2 Land still buys income, linearly

§33.4's ladder was area: a bigger plot supports more machines. With equal plots
that becomes equal slots — four each, thirty-six across the map — so the ladder
is now PLOT COUNT rather than plot size. Nine equal fields regrow at once, so
owning N of them is N times the ceiling. The `machineSlots` formula is unchanged
and still reads the real grid, so it stays correct if plots are ever given
different sizes again.

Two numbers were re-derived to match the flatter curve:

- `slotCells` 6000 → **2500**, or every plot would land on the same one or two
  slots and the machine ladder would have nowhere to go.
- `landCost` growth 1.95 → **1.45**. Under area-scaling each plot was bigger than
  the last and could carry a steep price; equal plots each add the SAME income, so
  a steep curve means every plot paying back worse than the one before, forever.
  Eight plots now total ~824k against ~5.8M of machines — land stays the minority
  sink, as §33.4 intended.

### 38.3 Measured

    Backyard    Fescue      166/s      Chernobyl   Ashgrass   5,544/s
    Meadow      Fescue      224/s      Orbital     Ironroot     723/s
    Mekong      Bamboo    1,877/s      Mars        Pioneer    1,293/s
    Badlands    Duskthorn   670/s
    Svalbard    Stormgrass 1,633/s     all nine, 36 machines: 13,380/s

Paybacks run 15s–257s on land.

**Plot order no longer tracks income.** Mekong (plot 3) pays 1,877 where the
Orbital Farm (plot 8) pays 723. With size equalised, a plot's income is entirely
its best crop's value under a machine — and per §33.6 machines reward per-cut
value, which is just growth time. Chernobyl wins because Ashgrass is 380 seconds.

This is §33.6 surfacing rather than a new fault; equal size removed the area
term that had been masking it. It is now the largest open problem in the economy,
because it decides whether the plot order means anything at all.

### 38.4 Still open

- §33.6, now load-bearing: machines reward slow high-value crops, so plot income
  tracks the local crop's growth time rather than progression. Fixing it means
  changing what a machine's throughput reads, not retuning a number.
- The Backyard is no longer physically smaller, so §19.4's "small yard sells the
  journey" is gone. Cheap to restore by exempting plot 0 if it is missed.
- Nothing playtested; measured only.

---

## §39 — Two plots renamed

Neither the Mekong Delta nor the Badlands was landing, for opposite reasons.

**The Badlands was a common noun wearing a place name.** Every other plot is a
specific location — Svalbard, Chernobyl, Sinai, Mars — while "the badlands" is a
Borderlands region, a Team Fortress map and a Fallout descriptor. It also blurred
with the Sinai: both hot and barren, separated only by wind against aridity.

**The Mekong Delta had the opposite problem** — it was arguably the aptest name in
the set, since the Mekong is the rice bowl of Vietnam and rice is a grass grown in
warm flooded fields, which is exactly this plot. But it is war-coded, and it
shared a *Region + Landform* construction with "Sinai Desert" so the two rhymed.

Both are now DESCRIPTIVE rather than real:

    Mekong Delta  →  Monsoon Flats
    The Badlands  →  Stonefields

Monsoon Flats leads with the weather rather than the water, which is what actually
governs play there — 55% rain and 18% storms, and Rainreed primes on warm rain.
Stonefields matches "The Meadow" in shape and says thin soil over rock without
needing the agricultural vocabulary "hardpan" would have.

### 39.1 The set now has an arc

    Backyard · The Meadow · Monsoon Flats · Stonefields   ordinary ground, described
    Svalbard · Sinai Desert · Chernobyl                   Earth's named places
    Orbital Farm · Mars                                   off-world

Plain description first, real landmarks as you get further out, then space. The
named places arriving late reads as escalation rather than inconsistency, which
is what the earlier mixed ordering did not.

Keys changed too (`mekong` → `monsoon`, `badlands` → `stonefields`), so
`WINDOW_HOME` was updated with them — verified that every primed species' home
still resolves, since an unresolved key silently falls back to a middling window
and would have mispriced Rainreed and Duskthorn without erroring.

---

## §40 — Nine real places, and a country each

The set had four separate inconsistencies, and only three were worth fixing:

    article      only "The Meadow" carried one
    suffix       only "Sinai Desert" carried a landform
    function     only "Orbital Farm" named what you DO there, not what it is
    register     descriptive names early, real places late  ← deliberate, kept

The fix went further than tidying: **every plot is now a real place**, and each
carries a `country`.

    1  Backyard          England                 no conditions
    2  Normandy          France                  rich
    3  Everglades        United States           hot · waterlogged
    4  Nullarbor         Australia               hot · barren · windswept
    5  Svalbard          Norway                  cold · waterlogged
    6  Sinai             Egypt                   hot · arid · barren
    7  Chernobyl         Ukraine                 rich · irradiated
    8  Low Earth Orbit   400 km up               barren · low-g · thin
    9  Mars              225 million km away     cold · rich · low-g · thin

Each name was chosen against the plot's actual flags rather than its vibe:

- **Normandy** — deep pasture and hedgerow, mild and damp, farmed a thousand
  years. Rich soil is the whole of what this plot is.
- **Everglades** — its own nickname is *the River of Grass*, a sawgrass prairie
  standing in water, and Florida has the highest thunderstorm frequency in North
  America, which is the 18% storms justified rather than asserted.
- **Nullarbor** — Latin for *no trees*. The etymology is the blurb: limestone to
  the horizon, a finger of soil over rock, nothing anywhere to break the wind.
  No other candidate stated its own mechanics in its name.

**The Backyard keeps its name** — it is the one plot you do not acquire, and
"yours already" is the point of it. It takes a country like the rest, so nothing
is inconsistent about it.

**The last two swap country for distance** — *400 km up* and *225 million km
away*. Once countries run out, the subtitle keeps escalating on a different unit,
which reads as the journey continuing rather than the pattern breaking.

### 40.1 The country is shown, not just stored

A field nothing displays is a comment with extra steps. `country` is in the
snapshot and rendered in two places: under the plot name in the shop's *This
plot* tab, and beside it in the HUD. The Maps tab of the reference workbook has a
Country column.

### 40.2 Keys moved with the names

`meadow → normandy`, `monsoon → everglades`, `stonefields → nullarbor`,
`orbital → orbit`. `WINDOW_HOME` indexes plots by key to price each primed
species against its home window, and an unresolved key there **falls back
silently** to a middling 0.45 openness rather than throwing — so a missed rename
would have quietly mispriced Sunwheat, Rainreed, Duskthorn and Nullgrass with no
error to notice. Verified all nine resolve.

---

## §41 — Tiangong, and Mars is cut from the first version

### 41.1 Low Earth Orbit → Tiangong, China

Asked for a Chinese plot. Three slots could have taken one:

- **Nullarbor → Loess Plateau** was the best climate match — hot summers, chronic
  erosion, wind-scoured, thin poor soil — and the most resonant place on earth for
  this game, since the Loess regreening is the largest ecological restoration ever
  attempted. It would have needed a new blurb: loess is deep dust cut by gullies,
  not the Nullarbor's finger of soil over limestone.
- **Everglades → Poyang Lake**, whose exposed bed becomes seasonal grassland as
  the monsoon recedes. Arguably a better grass story, but "River of Grass" and
  Florida's storm frequency are hard to give up.
- **Low Earth Orbit → Tiangong**, which displaces nothing.

Tiangong was chosen. It orbits at ~390 km so *400 km up* stays true, and it is a
real occupied place rather than a generic region. Country reads
**China · 400 km up** — the only entry carrying both, which is right, because it
is the only plot that is somewhere AND nowhere in particular.

The cost, worth stating: low orbit stops being nobody's ground and becomes
somebody's. The plot is now a facility rather than a landscape.

### 41.2 Mars is cut, and Pioneer and Aftergrass with it

Both wanted `cold + low-g + thin` — Mars's exact preference set minus its rich
soil — and both unlocked from Mars harvests. With Mars gone they have no home and
no gate, and they cannot move to Tiangong: orbit is not cold, and it already has
its rhythm pair in Ironroot and Nullgrass.

**Eight plots, sixteen species.** Mars was the last index, so no other plot's
biome index shifted and no discovery gate broke — verified rather than assumed,
along with `WINDOW_HOME`, where `aftergrass: 'mars'` would have fallen back
silently rather than erroring.

Everything Mars was is still in §18.2, §32 and §33 if it comes back.

### 41.3 The Legendary bracket is down to one

    Common 4 · Rare 5 · Epic 6 · Legendary 1

Nullgrass alone. That is defensible — it is the last crop on the last plot, so
one Legendary reads as the summit — but a rarity bracket with a single member
makes its colour nearly decorative, and §16.1's claim that "rarity IS the
bracket" gets thin at n=1.

The obvious fix is promoting **Ashgrass** (Chernobyl's long lap, the biggest
per-cut in the game at 140.8, prime on darkness and radiation). That would give
each of the last two plots an Epic and a Legendary, which reads as a deliberate
shape rather than an accident of the cut. Not done — it is a call about what
Legendary should mean now, not a repair.

### 41.4 Measured after

Every plot's authored specialist still tops it; per-cell rates 0.159 – 0.370.
32 machine slots across eight plots. Never top-3: Wild (the deliberate fallback),
Ryegrass #4 and Clover #4 — both by a metric that measures perfect hand-cutting
and cannot see the machine job or the seed job (§35.5).

---

## §42 — Bamboo gets its speed back, and the prime palette is mapped

### 42.1 Bamboo and Rainreed swap laps

Bamboo is the **fastest-growing plant on earth** — the record is about 91cm in a
single day — and the game had it as the slowest crop in the roster. That is the
one fact everybody knows about bamboo, inverted.

They swap. **Bamboo 110s, Rainreed 260s**, and Rainreed keeps its rain.

I nearly talked us out of this on a bad measurement. Comparing BASE values, the
swap looked like it collapsed the pair's per-cut contrast from 4.15× to 1.35× —
but a primed species' base is *deliberately* discounted by its home window
(§36.2), so base is not what the player collects. Measured on what actually lands
in the silo:

    now    Rainreed  110s   timed 23.18      Bamboo 260s   43.68     1.88×
    swap   Bamboo    110s         18.48      Rainreed 260s 54.78     2.96×

The swap **improves** the contrast, and puts the big number on the slow crop,
which is the right way round — today Bamboo is slow AND pays most, leaving
Rainreed with no compensating peak. Rarity and gates swap with the laps: Bamboo
is the Rare you meet at 220 harvests, Rainreed the Epic at 400.

### 42.2 Every atom is now spoken for

Audit found a third of the system idle: **dawn used by nothing**, `cold`
orphaned when Mars was cut, and Moonfescue and Nullgrass sharing plain `night`.

    Nullgrass   night      →  clearDawn        first light and clear skies
    Stormgrass  nightStorm →  coldNightStorm   a storm, darkness and cold ground
    Barley      (none)     →  warmDawn         first light and warm ground

Nullgrass on **sunrise** is the best of these: Tiangong runs a 180-second cycle,
so its window opens every ninety seconds and shuts twenty later — a Legendary
whose trick is frequency rather than size. Barley reads as real practice: grain
in hot country is cut at first light, while dew still holds the ear together and
before the day cracks it open. Stormgrass gains `cold`, which does not change its
Svalbard window (still 26%) but makes it genuinely zero anywhere else.

All ten atoms are used, no two species share a condition, 9 of 16 have one.

### 42.3 The full palette, for grass added later

**175 combinations of one to three atoms. 115 can actually happen. Ten are
spoken for**, so almost the whole space is open. Sampled against the real plots
rather than multiplied out, because the atoms overlap in ways a table gets wrong
— dusk straddles the day/night boundary, and `rain` already includes storms.

    CLOCK — narrows the window, works everywhere
      day 25–72%   night 28–75%   dusk 12%   dawn 12%
      day+dusk · night+dusk · day+dawn · night+dawn — 6% each, the narrowest
      windows available without tying a species to one place

    WEATHER — narrows it further
      clear 45–100%   rain 0–59%   storm 0–39%

    GROUND — narrows nothing; decides WHICH PLOTS can prime at all
      heat  Everglades · Nullarbor · Sinai
      cold  Svalbard only
      rads  Chernobyl only

    IMPOSSIBLE  day+night · dusk+dawn · clear+rain · clear+storm · cold+heat
    REDUNDANT   rain+storm — `rain` tests weather !== clear, so storm implies it

**Day and night are exactly complementary** (`night = 1 − day`), and Svalbard
supplies both extremes: its 25% day is the same fact as its 75% night. An earlier
draft of this table said "day 55–72%", which was hand-written rather than read
off the data and simply wrong.

**Width is character, not power.** A species is priced against its home window,
so a wide window means low value per cut collected constantly, and a narrow one
means high value per cut you only get by being present. Choosing `dawn` (12%)
over `clear` (up to 100%) picks a different game for that crop, not a flavour.

**The rarest shape, and the game has one example.** A ground atom on top of a
wide clock window: `storm+night+cold` is 30% **on Svalbard** and zero everywhere
else. Not a narrow window — a wide one you can only ever have in one place. That
is Stormgrass now, and it is the archetype to reach for when a plot needs a crop
that is superb at home and inert the moment it is carried anywhere else.

The palette is duplicated as a comment above `PRIMES` in `species.js`, which is
where someone adding grass will actually be looking.

### 42.4 Measured after

Every plot's specialist still tops it. Home windows now span 10% (Duskthorn on
the Nullarbor) to 68% (Dustbloom in the Sinai) — the full useful range, where
before they clustered.

---

## §43 — Atmosphere deleted, gravity converted

Once Mars was cut, `grav` and `atm` existed to describe **one plot** — Tiangong —
and were held by **two species with identical vectors**. Two whole climate axes
for one place.

### 43.1 Thin air cannot be preferred

`atm` is deleted outright, not converted. Thin air is CO₂ partial pressure, and
less of it is worse for every plant that has ever lived. Alpine species tolerate
altitude through adaptation; none of them thrive on it and sulk in thick air. As
a preference it claimed something impossible — the §34.1 test that moved
fertility — and as a quality it would only ever have described Tiangong, so it
earned nothing either way.

### 43.2 Gravity converts, and had to be two-sided

`grav` survives as a quality because, unlike thin air, it does something a plant
can genuinely be built around.

**The first pass got the direction wrong.** I made low gravity a flat penalty on
the reasoning that microgravity harms plants — which is true (gravitropism fails,
roots lose their sense of down, water pools instead of draining). But it left
Tiangong as barren-plus-low-g with **no preference remaining to thrive on**: a
pure-penalty plot. Measured, its best crop fell to **0.129/cell against the
Backyard's 0.159 — the endgame plot paying worse than the tutorial one.**

The physics cuts both ways, and so does the rule now:

    less load to fight           →  grows TALLER, so a patch is worth more (+40%, everyone)
    no convection, no settling   →  seed does not fall where it should (−60%, −15% if built for it)

`grav: -1` on a species reads as **built for microgravity** — it keeps its seed up
there. Everyone gets the height. Measured in orbit: **×0.85 seed for Ironroot and
Nullgrass against ×0.40 for anything that is not.** Tiangong returns to **0.200**,
above the Backyard, Normandy and the Sinai.

### 43.3 The axis table, after

    PREFERENCES (two-sided, a species can want either end)
      temp   ·  water  ·  rad
    QUALITIES (one-way, a species can only tolerate)
      fert   rich pays everyone; barren slows everyone            (§34.1)
      wind   windy costs everyone seed                            (§35.2)
      grav   low-g pays everyone height, costs everyone seed      (§43.2)
    DELETED
      light  became the day/night growth phase                    (§35.1)
      atm    nothing can prefer it and it described one plot       (§43.1)

`light` was still sitting in `AXES` with no modifier and no user — a leftover
from §35.1. Removed, along with the `dimness`, `glare` and `stillness` flags in
`conditions()` that no prime atom has read since the same section.

**Three preference axes left, and that is now the real constraint.** Every plot's
identity has to come from `temp`, `water` and `rad`, plus its qualities, its
daylight fraction and its weather. It is a smaller space than it looks and the
next axis conversion would make it noticeably smaller — worth remembering before
converting a fourth.

### 43.4 Measured after

    Backyard 0.159 · Normandy 0.219 · Everglades 0.260 · Nullarbor 0.259
    Svalbard 0.245 · Sinai 0.222 · Chernobyl 0.370 · Tiangong 0.200

Ironroot and Nullgrass no longer hold any preference at all — only two tolerances
— but they did NOT leak onto the early plots, because a preference-less species
still takes an offset on every axis the PLOT names. Their fit reads 1.00 on the
Backyard and Normandy (which name nothing) and 0.61 on the five plots that do.
Worth knowing: **that is the only thing keeping them home**, and it would stop
working if a plot were ever added with no climate at all.

---

## §44 — Tiangong is a laboratory, and low gravity trades height for time

### 44.1 A lab is the richest ground in the game

Tiangong was `barren`, inherited from when the slot was a generic Orbital Farm
and the fiction was "nothing to root in." A station is not a rock — every root
up there sits in engineered nutrient solution, mixed to order. That is the
richest medium anyone will ever farm.

    Tiangong   barren → RICH

Its two crops drop their barren tolerance with it. Ironroot and Nullgrass are
microgravity specialists working in a lab, not poor-soil survivors, so `grav: -1`
is now the whole of what they are.

### 44.2 The downside for low gravity belongs on GROWTH

Third pass at this, and the previous two were wrong for different reasons — §43.2
records the first (flat penalty, which made the endgame plot the worst in the
game). The second put the cost on SEED, and that was wrong because **wind already
costs seed.** Two qualities bending the same stat is exactly the duplication that
got the light axis deleted in §35.1.

What each quality touches, which is the whole argument:

    fert   rich → VALUE          barren → READY
    wind   —                     windy  → SEED
    grav   low-g → VALUE         low-g  → GROWTH   ← the only stat left free

It is also the best-documented real problem up there. Roots without gravity
cannot tell which way is down, and the water around them will not drain, so the
root zone goes hypoxic and uptake crawls. The plant meanwhile spends energy on
height it has no structural need for — which is the upside and the downside
being the same fact.

    low gravity   +40% value to everyone   ·   −45% growth, −12% if built for it

Because rate is `value × growth / growT`, that lands as **×1.66 for a species
built for it and ×1.04 for one that is not** — the mark is worth two-thirds more
throughput, and everything else merely breaks even on the trade.

### 44.3 Measured after

    Backyard 0.159 · Normandy 0.219 · Everglades 0.260 · Nullarbor 0.259
    Svalbard 0.245 · Sinai 0.222 · Chernobyl 0.370 · Tiangong 0.264

Tiangong goes from **0.129 (worst in the game) to 0.264 (second only to
Chernobyl)** — an endgame plot that finally reads like one. Every plot's authored
specialist still tops it, and Tiangong now has a genuine pair rather than a
runaway: **Nullgrass 0.264 · Ironroot 0.249.**

The lab crops still do not leak: Ironroot ranks **#6** on both the Backyard and
Normandy despite holding no preference at all, for the reason recorded in §43.4 —
a preference-less species still takes an offset on every axis the PLOT names, and
its fit only reaches 1.00 where the plot names nothing.

---

## §45 — Names that explain themselves, and a Legendary worth unlocking

Started as a naming pass and turned into an economy fix, because the question
"why does the Legendary feel weak?" had an answer in the derivation code rather
than in the balance numbers.

### 45.1 Five renames

    Cleargrass  →  Caesia       Duskthorn   →  Duskbloom
    Ironroot    →  Apogee       Dustbloom   →  Sandthorn
    Nullgrass   →  Reveille

**Caesia** revives one of the seven names cut in §32.3, for a redundancy that no
longer exists. *Caesius* is Latin for blue-grey, which is the colour, and the
species' old role in that draft was healing ground — which is what Chernobyl's
seed engine actually does. Its blurb also claimed "still air", a reference to
the `sheltered` flag deleted in §35.2.

**Apogee** and **Reveille** were orphans of §44.1. Both were named when Tiangong
was `barren` and the fiction was "nothing to root in" — *"Roots in nothing at
all"*, *"Grows without reference to the ground"* — and §44.1 made that plot the
richest medium in the game. `Iron` and `Null` both named a hostility that had
been deleted underneath them. USU-Apogee is the real dwarf wheat bred for
spaceflight and flown on Mir; Reveille is the dawn call, which is the trick.
Tiangong is the one plot that is a facility rather than a landscape (§41.1), so
it gets the two names that sound like facility vocabulary instead of weather.

**Duskbloom and Sandthorn swapped suffixes and then one prefix.** The swap alone
was the improvement: dusk-blooming is a real botanical habit, so *Duskbloom*
explains its PRIME, and thorns are the real arid adaptation, so *Sandthorn*
explains its CLIMATE. Each name now does a different job. `Dust → Sand` then
killed the one-letter collision that survived the swap untouched, and the Sinai
blurb already opened "Sand, scoured rock."

### 45.2 The Legendary was not underpowered — it was taxed twice

Measured before changing anything: Reveille ran **96–97% of the best crop** on
the Backyard and Normandy and 100% on Tiangong. It was never weak on rate.
§32.2 makes every species the same coins/sec deliberately, so rate was never
where the complaint lived. Two derivation bugs were.

**Fussiness was counting tolerances as demands.** `hardiness` read every key in
`climate`, including the QUALITY marks — `fert: -1`, `wind: 1`, `grav: -1`. But
§34.1 defines a tolerance as costing nothing and earning nothing on ground that
lacks the condition, so holding one cannot make a species fussier. Apogee and
Reveille paid 0.60 for a single tolerance and landed at fit **0.779** on every
conditioned plot, where Fescue — which names nothing at all — reads **0.912**.
They were strictly fussier than plain grass in exchange for a mark that pays on
one plot. Hardiness now counts only the three preference axes, which drops both
to 0.35 and fixes Clover by the same stroke.

**Seed price was charging the endgame crops for being slow.** `seedCost` was
`value / 16`, and `value` is derived from `growT` — so the slow crops, which are
the late crops, paid a second time for their lap. Ashgrass cost **3.3×** Caesia
to convert the same field, both Epic, both on Chernobyl, differing only in
growth time. Reveille cost 6.9× Fescue to plant the same ground while shedding
30% less seed, for identical income — strictly dominated. A conversion is a
one-time capital cost (§17.2), so it now prices the progression step and nothing
else: **0.35 · 0.70 · 1.10 · 1.50 by rarity.** Both Legendaries also move to
seedYield 1.0, which removes a penalty rather than adding a bonus.

Together these are why a Legendary arrived able to plant 2% of one field and
then performed like a Common. Neither is a buff; both are corrections.

### 45.3 Two atoms were decoration

An atom that is >90% open at home is not a condition. `clear` was on four
species and did real work on one — 78% for Sunwheat on Normandy, but 94% for
Sandthorn in the Sinai and a flat **100%** for Reveille on Tiangong, which has no
weather at all. Reveille's `clear` narrowed literally nothing; it only meant
something on plots Reveille is contained away from. Both stripped.
`hotClearDay → hotDay`, and `clearDawn` is gone entirely (see below).

### 45.4 The one OR, and what it buys

`condition()` ANDs its atoms, so `dusk+dawn` was listed as IMPOSSIBLE. `either()`
composes the same atoms with ANY, which turns it into the most useful shape in
the palette: **`dusk or dawn` is 23% open on every plot in the game**, because
both twilights turn wherever you carry it.

That is the answer to "make the Legendary more viable elsewhere" that does not
re-open §32.2. It was asked for as extra climate preferences — `cold`, `wet` —
and that would have done the opposite: by §32.4 a species naming more conditions
gets NARROWER, matching the plots that have them and taking a misfit on every
plot that does not. Giving Reveille `cold` would have helped it on Svalbard and
hurt it on the other seven **including Tiangong**, which is warm — worse on the
plot it is gated behind. Naming nothing is exactly what lets a traveller travel.

So the two Legendaries are now §32.4's split one tier up: **Apogee the
specialist**, unbeatable at home and ordinary away, and **Reveille the
traveller**, the only crop whose trick survives being carried. An OR is the only
composition that gets wider as you move, and nothing else should hold one
without a reason.

**The low-gravity split was proposed and rejected.** Apogee taking the time and
Reveille the height reads well and measures badly: Apogee 0.2495 → 0.2025 and
Reveille 0.2645 → 0.1653, undoing §44's whole fix for flavour. The two are
already differentiated by shape 1.0 against the OR-window.

### 45.5 Dawnbrome — dawn had two readers and no name

Day, night and dusk each had a species named for them; dawn was read by Barley
and Reveille and named by neither. Plain `dawn` was unused.

It cannot be a gentle teacher. Twilight is **12% of the cycle** against day and
night's 25–75%, so a dawn window lands next to Duskbloom's 10.2%, not next to
Sunwheat's 43%. That makes it the Backyard's DEMANDING crop instead — and the
Backyard has the shortest cycle in the game at 960s, so it is the most frequent
dawn on Earth. Plot 1 now teaches the whole mechanic by itself:

    Fescue      no window     just cut it
    Moonfescue  45% window    teaches that windows exist
    Dawnbrome   12% window    tests whether you learned it

It also hands the Backyard a late-game job back, which §38.4 recorded losing when
equal plot sizes retired §19.4's "small yard sells the journey."

**Shipped at shape 1.4, not the 2.0 first written.** At 2.0 it took #1 on both
starting plots — §32.1's bug returning by a new route — because `shapeComp`
rewards a hard curve on top of the narrow window's own reward, stacking two
demands where Moonfescue has one. At 1.4 the two Backyard windows differ only in
width, which is the honest reading of §42.3's "width is character."

### 45.6 Rimegrass — cold had one plot and one species

§41.2 cut Mars and took Pioneer and Aftergrass with it, both `cold`-preferring.
That left the thinnest axis in the game:

    heat  3 plots / 4 species      arid  1 / 2      cold  1 / 1
    wet   2 plots / 3 species      rad   1 / 2

Svalbard was the only plot whose rhythm pair was a traveller passing through —
Stormgrass at 300s partnered by Moonfescue, which names nothing. Rimegrass is
the short lap at 110s, `cold + wet`, growing by day where Stormgrass grows by
night, which on a 25%-daylight plot is a real cost paid for the speed. It
restores the Bamboo/Rainreed shape every other paired plot has, and takes the
roster to **18** — exactly §35.5's ceiling.

### 45.7 The workbook speaks in atoms

The reference workbook carried prime conditions as the player-facing prose —
"first light and warm ground" — because it read each atom's `label`. The
structured `atoms` array was on the data the whole time. Prose cannot be sorted,
filtered, or scanned for which species share an atom, which meant §42.2's "no two
species share a condition" was unverifiable by eye in the one artefact built for
checking things like that. Climate already had one column per condition; primes
now do too, ground atoms labelled "gnd" to distinguish `heat`-the-atom from
Heat-the-preference.

It was also maintained **by hand**, which is why it drifted. It is now generated:

    python3 proto/scripts/reference.py

Numbers come from the core, so the workbook cannot disagree with the game.

### 45.8 Measured after

    every plot        its authored specialist is #1
    Backyard          Sunwheat · Fescue · Moonfescue   within 1.8% across five
    Svalbard          Rimegrass 0.246 · Stormgrass 0.246 — an exact pair
    Tiangong          Reveille 0.264 · Apogee 0.249
    Reveille          #4 on both starting plots at parity, #1 at home — it travels
    Apogee            #7 early, #2 home — it does not
    Dawnbrome         never #1 anywhere; tied inside the Backyard cluster
    atom usage        clear 4 → 2 · dusk 1 → 2 · dawn 2 → 3, all ten in use

The hardiness change was checked for drift specifically: Duskbloom drops 0.9 →
0.6 and still tops only the Nullarbor, travelling among the hot plots as a heat
species should.

### 45.9 Corrections to earlier sections

- **§34.3** — "a two-atom condition is automatically rarer and automatically pays
  more" was true when written and false since §36.1 flattened `PRIME_PAY`. Width
  is frequency now, not rate.
- **§42.2** — "Nothing else in the game reads dawn" was already false when
  written; Barley reads dawn in the same section.
- **§42.2** — Reveille's window "opens every ninety seconds" on a 180s cycle.
  One dawn per cycle: ~22s every 180s.
- **§43.4** — "that is the only thing keeping them home" overstates it. Measured,
  the lab crops sit within 3–7% of optimal on the two plots that name no
  conditions. What keeps them home is the UNLOCK GATE, not the climate system.

### 45.10 Still open

1. **§33.6 stands and is still the largest problem in the economy** — machines
   reward per-cut value, which is just growth time, so they prefer the slow half
   of every rhythm pair and plot income tracks the local crop's lap rather than
   progression.
2. **§30.5's ending still has no mechanism.**
3. Mastery branch and crown assignments were extended to the two new species but
   still have not been revisited against the flat-rate economy (§32.8).
4. The ranking metric measures perfect hand-cutting and omits the growth phase
   (§35.1 applies it in maturity timing, not in `speciesValues`), so it is worth
   ±3% on the early plots — enough to shuffle the Backyard cluster, not enough to
   move any specialist.
5. **Nothing here has been playtested; it is measured.**

---

## §46 — Orbit gets a weather, and the summit gets its names

### 46.1 Where this started

Asked whether Tiangong or Chernobyl should be cold, since `cold` had one plot to
`heat`'s three. **Both were wrong, and the measurement on Chernobyl was brutal:**
adding `temp: -1` there drops EVERY species on the plot to fit 0.61 — including
Ashgrass and Caesia, its own authored specialists, which name only `rad` and so
suddenly want temperate ground on an axis the plot has an opinion about. Its best
rate falls **0.370 → 0.222**, from the best plot in the game to mid-table.

That is §35.4's warning running backwards. §35.4 recorded that every axis
CONVERTED from preference to quality removes a place something could belong;
every axis ADDED to a plot strands whoever already lived there. It also cost
Stormgrass its uniqueness — it would gain a 4.5% window at Chernobyl, degrading
§42.3's "superb at home and completely inert the moment it is carried anywhere
else," which that section names as the archetype worth protecting.

Tiangong was wrong for a different reason: **"space is cold" is not true.** Vacuum
has no temperature, because there is no medium to conduct heat into. A crewed
station's real thermal problem is SHEDDING heat — bodies, electronics and
unfiltered sunlight all dump it with nowhere to go but radiation, which is what
the ammonia radiator panels are for. Interiors are held near 22°C on purpose. And
it would contradict §44.1, which made the plot rich precisely because it is
engineered: a laboratory that cannot hold its own temperature is not one.

The correct observation underneath the question was already fixed. After
Rimegrass (§45.6) the three single-plot axes sit at exact parity — `arid`, `rad`
and `cold` each have one plot and two species.

### 46.2 The true thermal fact about orbit is that it SWINGS

In low orbit the sunlit face runs to about **+120°C and the shadowed one to
−100°C**, and Tiangong crosses that line every ninety minutes. That is the one
genuinely distinctive thermal fact about the place, and the game was not using
it. A farm module is also the one place you would let it swing, since active
thermal control is a power cost and passive is free.

So Tiangong's temperature now follows its own light — **the first and only
non-constant climate in the game.**

### 46.3 It touches the prime layer and nothing else

This is the whole of why it is cheap, and getting it wrong was the risk:

    conditions()      warmth / coldness       ← recomputed every tick already
    ─────────────────────────────────────────
    axisPos → fit, plotMods                   ← memoised per cell (§33.5)

`tempCycles` is read **only** by `conditions()`. Putting it in `climate.temp`
instead would have done exactly what the Chernobyl experiment did — stranded
Stalwart and Halflight at home, since they name only `grav` just as Ashgrass and
Caesia name only `rad` — and it would have invalidated the epoch cache that
§33.5 introduced to stop the browser stalling at 85k cells.

The consequence is that on a cycling plot `heat` and `cold` **stop being ground
atoms and behave like clock atoms**, open for exactly the share of the cycle
their phase runs. Tiangong never counts as hot or cold ground for fit; it simply
has warm windows and cold ones.

Two live consumers, so this is not §43.1's dead axis:

- **Barley's `warmDawn` opens 6% in orbit**, where it was flatly impossible
  before. Dawn straddles the boundary, so only its sunlit half qualifies. Barley
  still ranks #10 there against #3 at home — a real niche, not a relocation.
- **`coldNight` stops being an orphan.** It was one of three defined-but-unused
  compositions found in §45's audit.

**Stormgrass is untouched**, which was the thing to protect: `coldNightStorm`
needs a storm and Tiangong has `storm: 0`, so it remains exactly as inert there
as everywhere that is not Svalbard.

### 46.4 Two arithmetic bugs the cycle exposed

Both were introduced by the features that exposed them, and both were caught by
sampling `open()` against `test()` over a full cycle rather than by reasoning.

**`open` multiplies, which assumes the atoms are independent — and on a cycling
plot they are not.** `heat` IS `day` there, the same fact stated twice, so
`day + heat` priced at 0.5 × 0.5 = **25% where it truly opens 50%**. Fixed by
collapsing `heat → day` and `cold → night` before multiplying, and returning zero
if the collapse lands on both day and night, which is a contradiction the product
would never have produced.

**§45.4's OR used the independent-union form**, `1 − ∏(1−p)`, giving 22.6% for
`dusk or dawn`. But the twilights are **mutually exclusive** — they sit at
opposite ends of the cycle and can never both hold — so the union is their sum,
**24.0%**. The old formula underpriced Halflight's home window and quietly made
it stronger than the going rate. `either` now sums, and carries a constraint
comment: its atoms must be disjoint. `day` and `dusk` are not, since dusk
straddles the boundary.

All ten primed species now price within 0.1% of simulation on their home plots.

### 46.5 Stalwart and Halflight

Apogee and Reveille were both wrong, and Reveille was wrong in a way §45 created.

**"Reveille" is the morning call**, and §45.4 had just given it *dusk or dawn* —
so the name went half-wrong the moment the OR shipped. **"Apogee"** named the far
point of an orbit, which has nothing to do with the crop being even-tempered, and
its USU-Apogee reference was invisible to anyone actually playing. Penumbra was
considered and rejected for the right reason: accurate, but not a word you can
say or spell on first hearing.

    Apogee    →  Stalwart     dependable, unwavering — which is shape 1.0
    Reveille  →  Halflight    the plain-English penumbra, and it covers BOTH ends

Neither takes a grass word. That is deliberate: the Legendaries are the one place
a register break reads as the summit rather than as inconsistency, and **Wild**
already sets the precedent for an adjective standing alone as a name.

Stalwart's blurb is now the joke the plot makes possible — *"Bakes, freezes, and
does not mind either."* On the one plot whose temperature swings, holding no
window at all IS the trick.

**Halflight also flips to `growsBy: 'night'`.** Both lab crops were day-growers,
which made Tiangong the only plot whose pair shared a growth phase — a redundancy
missed in §45. On a 50%-daylight plot the phase penalty is symmetric, so neither
is disadvantaged, and the pair now splits the cycle: one farms the sunlit half of
every orbit, one the shadowed half.

### 46.6 Measured after

    every plot        its authored specialist is still #1
    Tiangong          Halflight 0.264 · Stalwart 0.249  — unchanged
    Stalwart          ranks [7 7 9 9 7 10 9 2]   the specialist
    Halflight         ranks [4 4 6 6 5 7 5 1]    the traveller
    home windows      all ten within 0.1% of simulation

Halflight's rate is **identical** despite its window widening from 22.6% to 24.0%,
because §36.2 calibrates value against the home window — a wider window means
proportionally less per cut. That is the pricing system absorbing a correction
exactly as designed, and it is the clearest evidence so far that §36.1's flat
`PRIME_PAY` was the right call.

### 46.7 Still open

1. **§33.6 remains the largest problem in the economy** — machines reward per-cut
   value, so plot income tracks the local crop's lap rather than progression.
2. **§30.5's ending still has no mechanism.**
3. `either` is safe only for disjoint atoms and the guard is a comment, not code.
   A second OR written against overlapping atoms would overprice silently.
4. **The thermal cycle has no UI.** The HUD already shows Day/Night, so the
   information is present but the *link* is not stated anywhere — which is
   exactly the §37 mistake `growsBy` made. A line on the Tiangong plot card, or
   a warm/cold tint on the phase indicator, would close it cheaply.
5. **Nothing here has been playtested; it is measured.**

---

## §47 — Machines get a battery, and §33.6 finally closes

§33.6 has been the largest open problem in the economy since it was found, and
every section since has restated it without fixing it. It is fixed here, by a
mechanism the player suggested, and the route to it discarded two plausible ideas
that measurement showed were wrong.

### 47.1 The bug, stated precisely

`updateAutomation` runs a fixed loop: find the nearest cell at or above the
harvest threshold, travel to it, dwell for `machWork()` seconds, cut a swathe.

    income = (cells per stop × value per cell) / (travel time + dwell time)

**Nothing on the denominator depends on the crop.** Travel is a distance problem
and dwell is a constant, so income is decided entirely by value-per-cell — and
value is derived as `0.15 × growT × …`, which is **linear in growth time**. The
slow half of every rhythm pair therefore wins under automation, always.

Measured at four machines, with the silo drained so its cap could not mask it:

    Everglades   Bamboo 110s 1043/s   Rainreed 260s 1935/s    slow by 1.86x
    Svalbard     Rimegrass    964/s   Stormgrass    1814/s    slow by 1.88x
    Chernobyl    Caesia       968/s   Ashgrass      2350/s    slow by 2.43x
    Tiangong     Stalwart    1202/s   Halflight     2114/s    slow by 1.76x

The smoking gun was the cut RATE: on the Everglades the machine made 56.0 cuts/s
on Bamboo and 56.4 on Rainreed — **identical** — while earning 1.86x more from
one of them. Only the value per cut had changed.

**Why hand play was never affected.** For a hand, growth time cancels: a 110s
crop is lapped 2.7x more often than a 300s one, so both earn the same per second,
which is exactly §32.2's guarantee. The player's cycle IS the regrowth cycle. A
machine's is not — it is bounded by travel and dwell, so on a 10,050-cell field
there is always something ripe within a few rings and it never waits on grass.

### 47.2 Two fixes that measurement rejected

**"Machines cut only fully grown grass" alone made it WORSE.** The theory is
sound — a field of N cells with growth time T ripens N/T cells per second, each
worth k·T, so its value output is k·N, independent of T. But the cancellation
only happens if the machine is REGROWTH-limited, and at four machines it is not:
restricting which cells qualify does not slow a travel-limited machine at all, it
only raises the value of each cut, which helps the slow crop more.

    threshold 0.7 → 1.0    Everglades 1.86x → 2.27x    Chernobyl 2.43x → 2.83x

It does converge if you buy enough machines — 4 → 2.24x, 8 → 1.53x, 16 → 1.30x —
but "correct once you own sixteen machines" is not a fix, and the slot ladder
caps at four per plot anyway.

**A time-based recharge fixes nothing.** Work W seconds, rest R, and you have a
duty cycle `W/(W+R)` — a flat multiplier applied equally to both halves of every
pair. It makes machines worse without touching the slope. The same is true of a
recharge every N cells, since `N × value` is proportional to growth time again.

### 47.3 The battery, and the one detail it turns on

A battery drains PER UNIT OF GRASS CUT, not per second. Heavy grass empties it
sooner and therefore buys fewer cells per charge, which is the cancellation:

    drain  = drainBase + drainWork × (value cut)
    income → cap / (drainWork × (travel + recharge))

The ceiling is finite and does not care how valuable the crop is. Note where
`cap` sits: **in the numerator**, so a bigger battery raises the ceiling by
amortising the dock trip over more cutting, and never removes it. Unlike the
threshold route this does not depend on machine count at all.

It is also physically honest — a deck in heavy growth draws far more current than
one trundling over stubble — which matters, because a bound the player can feel
the reason for is one they will not resent.

### 47.4 Docks take field, so automation is a trade

A machine's dock occupies ground that grows nothing. Choosing automation now
costs you growing area, which is the first real price automation has ever paid
beyond coins, and it is what §5's design guard has wanted since it was written:
*"the target feeling is I let the machines handle the far fields so I can tend
the good grass myself."*

It does NOT fix §33.6 — it is a flat tax scaling with machine count exactly as
machine income does, so it moves the level and not the slope. It earns its place
on its own merits, and it gives plot layout meaning again after §38 made every
plot the same size.

**§4.9's rule bounds it**: no purchase may ever be a mistake, so a dock must
always displace less value than its machine produces. At `dockR: 2` a dock is 25
cells against a 10,050-cell plot, which is felt without ever being regrettable.

### 47.5 The upgrade rule that keeps the fix alive

Every obvious machine upgrade erodes the mechanism that does the fixing, and
solar is the dangerous one — if panels fully offset drain there is no cycle left
and the endgame reverts to exactly the behaviour being removed, in the one place
it matters most.

    Bigger Battery   cap ↑     raises the ceiling      fine, still finite
    efficiency       k ↓       raises the ceiling      fine while k is floored
    Solar Deck       R → 0     REMOVES the ceiling     not fine

**So solar offsets `drainBase` only, never `drainWork`.** A panel is a trickle:
it covers driving and idling but cannot keep a cutting deck fed in heavy growth.
That is true, it leaves the term doing all the work untouched, and it has a
pleasant side effect — because solar only pays where the base term dominates, it
helps CHEAP fast crops most, which is the correction the machine economy wants.

The general rule, worth keeping for anything added later: **an upgrade may raise
the ceiling, never remove it.**

### 47.6 Measured after

Four machines, threshold 1.0, battery and docks in:

    Everglades   1.86x → 1.12x      Chernobyl    2.43x → 1.68x
    Svalbard     1.88x → 1.65x      Tiangong     1.76x → 1.36x

And the mechanism is visible in the cut counts, which is the part that matters:
**Ashgrass takes 14.2 cuts/s against Caesia's 39.8** — a 2.8x gap tracking their
2.5x growth-time ratio almost exactly. The battery is buying fewer cells for the
heavier crop, as designed.

### 47.7 Machines do NOT prime for free — this section was wrong

**Corrected.** The first version of this section claimed the residual spread was
machines banking prime windows without paying the presence cost, and proposed
gating the prime on `byHand`. That was a measurement error, and the proposed fix
would have introduced a real bug.

The error: the residual was computed by DIVIDING each primed species' income by
`1 + (PRIME_PAY−1) × open`, which removes the uplift **without restoring the
discount that pays for it**. §36.2 divides a primed species' base value by exactly
what its window averages at home, so that division modelled a species carrying the
discount and never collecting — strictly worse than either real option, and not a
comparison that means anything.

The correct control is to remove the window AND hand back the discount. Measured
that way, at four machines:

    Rainreed   @Everglades  window 55%    with prime 664/s   without 813/s   0.82x
    Ashgrass   @Chernobyl   window 45%    with prime 1009/s  without 1033/s  0.98x
    Halflight  @Tiangong    window 24%    with prime  869/s  without  895/s  0.97x
    Sandthorn  @Sinai       window 72%    with prime  695/s  without  672/s  1.03x

**The discount and the uplift cancel**, which is exactly what §36.2 was built to
do — it simply never occurred to that section that the entity collecting the
window might be a machine. A machine that is always present collects at rate
`open`, and `open` at home is what the value was divided by. Nothing is free.

**So a partial prime for machines would be a bug, not a fix.** It would apply the
discount without the compensation, making a primed species earn *less* than the
going rate under automation purely for having a window — which is §35.1's
"holding a preference is a pure penalty" failure returning by a new route.

**A pleasant emergent finding.** Rainreed at 0.82x is the interesting row: the
battery ANTI-CORRELATES with the prime. A window is when grass is worth most, and
`drainWork` scales with value cut, so a machine drains its charge fastest exactly
when each cut is worth most and gets fewer of them. Machines are therefore already
slightly worse on primed crops than on plain ones, through a mechanism the player
can see and reason about, with no special rule written for it.

What the residual pair spread actually is remains undiagnosed. `drainWork` at
0.020 is the first lever to try, and Chernobyl's is partly Caesia's deliberate
`pay: 0.55`.

### 47.8 The harvest threshold slider is gone

It was never a real choice. Under a travel-bounded machine "low for volume"
simply meant harvesting the same cells for less, so high always won and the dial
was solved on sight — §15.4 called it load-bearing, and it was, but only because
the machine model beneath it was wrong. `CFG.threshold` is fixed at 1.0.

This is also what makes the battery legible: what varies between crops now is how
MANY cuts a charge buys, not what each one was worth.

### 47.9 Still open

1. **Machine and land pricing are now mis-calibrated.** Machine income roughly
   halved — Everglades Bamboo 1043 → 565/s — and `MACHINE_BASE`, `MACHINE_GROWTH`
   and the land ladder were all solved in §33.4 and §38.2 against the old
   throughput. They need re-deriving. This is the largest follow-on.
2. **The residual pair spread is undiagnosed** now that §47.7's explanation has
   been withdrawn. It is not primes.
3. `drainWork` is 0.020 and untuned; raising it flattens the pairs further at the
   cost of machine income. The two knobs interact with (1).
4. **The shop reads "0 cells of ground" and machine slots as undefined** in the
   browser. Pre-existing, unrelated to this work, and display-only — the core is
   correct at 10,050 cells headlessly. It is a canvas-sizing race: field dims are
   computed from a canvas that has not laid out when the shop first reads them.
5. Battery state is not in the save schema. Machines re-charge from full on load,
   and docks are re-stamped from the machine list rather than stored.
6. **Nothing here has been playtested; it is measured.**

---

## §48 — Machine pricing re-solved after the battery

§47 roughly halved machine throughput, and the price ladders did not move with it.
This is the follow-on §47.9 recorded, done rather than deferred.

### 48.1 What had drifted

    endgame machine income      13,380/s  →  4,424/s      (§38.3 → now)
    all 32 machines, unchanged      3.66M  =  13.2 min of endgame income
    §33.4's stated target                     24 min

So machines had quietly become the *cheap* half of the game — the sink meant to
absorb the endgame was costing half what it was set to cost.

### 48.2 The base moves, the growth does not

    MACHINE_BASE    12,000  →  22,000
    MACHINE_GROWTH  1.12    →  1.12   (unchanged)

§33.4 chose 1.12 deliberately: at the old 1.22 the last machine cost 960M and the
slots a full map opens could never be filled. Nothing about the battery touches
that reasoning, so the base is the right dial and the curve keeps its shape.

Checked at both ends, which is the point of changing the base rather than the
curve:

    first machine   22,000  =  0.9 min of OPENING income (Backyard, Fescue, no
                    upgrades, 408/s by hand) — inside §4.8's 45–90s pacing band
    all 32          6.71M   =  25.3 min of endgame income, against a target of 24

### 48.3 Land needed no change, and that is worth stating

    all 7 land purchases   0.55M   =   8% of total spend
    §38.2's intent                    12%

**Corrected in §54.2.** This section first published 0.80M and 11%, computed with
an off-by-one: the shop charges `landCost(ownedCount)`, so plot *i* costs
`landCost(i)`, and the measurement used `landCost(i+1)` — one plot ahead the whole
way. The real total is 554,508. Land is therefore an even smaller minority sink
than intended, which is a live question rather than a settled one.

Land is the MINORITY sink by design (§33.4) — it raises a ceiling that machines
then cost real money to fill, and pricing it as the main purchase would
double-charge for the same income. Halving machine throughput did not disturb
that ratio, because land was never priced against throughput in the first place.
Paybacks now run **74–312s** against §38.3's 15–257s, longer purely because the
income they are measured against fell.

### 48.4 Pillar 1 holds comfortably

    Backyard    hand 696/s   vs 4 machines 278/s     2.9x
    Everglades  hand 1988/s  vs 4 machines 567/s     3.5x
    Chernobyl   hand 1782/s  vs 4 machines 879/s     2.0x
    Tiangong    hand 2968/s  vs 4 machines 865/s     3.4x

"The hand beats the machine" is the first design pillar and the battery has if
anything strengthened it — 2.0–3.5x, against §14's measured 4.6x at base gear and
§5's target of roughly 2.5x. Machines buy freedom from obligation, not throughput.

### 48.5 Read the payback numbers the right way

    first machine   312s on the Backyard
    last machine    3,226s on Tiangong

Fifty-four minutes looks alarming and is the wrong lens. The 32nd machine costs
704k against an endgame income of 4,424/s — **159 seconds of total income**.
Per-machine payback grows with the price ladder by construction; what matters for
an endgame purchase is what fraction of your income it represents, and that is
under three minutes.

### 48.6 On the precision of all of this

These figures carry roughly **10–20% run-to-run noise**, because each measurement
seeds the field with random cut times and machines wander. Backyard read 242/s and
278/s on two runs of the same configuration. Treat every number in §47 and §48 as
good to one significant figure and no better; the RATIOS are far steadier than the
absolutes, which is why the pair comparisons are trustworthy and the per-plot
totals should not be quoted to the coin.

### 48.7 Still open

1. **The residual rhythm-pair spread** (1.12–1.68x) is undiagnosed since §47.7's
   explanation was withdrawn. `drainWork` is the first lever; note that raising it
   lowers machine income and would pull §48.2 out of true again, so the two have
   to be solved together.
2. **Battery state is not in the save schema.** Machines recharge from full on
   load; docks are re-stamped from the machine list.
3. **The shop's "0 cells of ground" display bug** (§47.9) is unrelated and still
   there.
4. Hand income was measured with a synthetic serpentine sweep at 18 cells/s. It is
   the first hand measurement since §28, and it is a model of a player rather than
   a player.
5. **Nothing playtested; measured.**

---

## §49 — Blackfrost, and a measurement bug in the workbook

### 49.1 Rimegrass becomes Blackfrost, and drops the wet

    Rimegrass  →  Blackfrost
    climate    cold + wet  →  cold

Rime is frozen fog — it *needs* moisture in the air — so the name stopped being
true the moment the wet came off. A **black frost** is the opposite and the exact
term for it: a freeze hard enough to kill without leaving any visible ice, because
there was no humidity to deposit. The name now states the climate.

Measured, the trade is §32.4's specialist-to-traveller move:

    cold + wet   hardy 0.90   fit  0.61 0.61 0.49 0.42 1.00 0.32 0.61 0.61
    cold only    hardy 0.60   fit  0.78 0.78 0.62 0.52 0.88 0.62 0.78 0.78

It gives up the perfect fit at home — 1.00 → **0.88**, leaving Stormgrass as the
only species matching Svalbard whole, which is what §34.2 wanted for it — and
gains everywhere else, 0.61 → **0.78** on neutral ground. It also stops carrying
Stormgrass's exact climate vector, which was the one duplicate §32.3's "at most
two per climate" rule was straining to permit.

### 49.2 A wrong argument order had corrupted the workbook's fit matrix

`fit(idx, ti)` takes **plot first, species second**. The workbook generator called
it `g.fit(ti, pi)` — backwards — and the failure was silent rather than loud,
because a swapped call still returns a plausible number: `plotOf()` clamps the
out-of-range plot index to the last plot, and the species index is then read off
the column. The result was a matrix where **Fescue, which names no climate at
all, read identically to Stormgrass, which names two.**

Every fit figure in the *What grows where* sheet was wrong from the moment that
sheet was generated in §45.7. Fixed and regenerated; every specialist now reads
1.00 on its own plot, as it should:

    Stormgrass   1.00 Svalbard   ·  0.32 Sinai
    Sandthorn    1.00 Sinai      ·  0.32 Svalbard
    Ashgrass     1.00 Chernobyl  ·  0.78 elsewhere

**The lesson is about the failure mode, not the typo.** `fit` takes two integers
in the same range, so no type error is possible and no assertion would have caught
it — only comparing a species that should differ against one that should not. The
generator now carries a comment saying which way round it goes.

### 49.3 Growth phase is not calibrated the way windows are, and it is a real gap

Found while comparing Blackfrost against Stormgrass. Lapping each at its own
effective ready time — the fair test, and the one §32.2's equal-rate guarantee
actually assumes:

    Blackfrost   lap 129s   1,802/s
    Stormgrass   lap 262s   3,301/s      1.83x

They were built as a rhythm pair and they are not equal. The largest single cause
is the growth phase. **Svalbard runs 25% daylight**, so a day-grower banks 0.855
and a night-grower 1.145 — a **1.34x swing** before anything else is counted — and
nothing in the value derivation compensates for it.

This is a structural gap, not a Blackfrost problem. §36.2 divides a primed
species' value by its home window (`homeAverage`) precisely so a window is neutral
at home and a location effect away from it. **There is no equivalent for
`growsBy`.** §35.1's `PHASE_NORM` makes a phase preference neutral at daylight
0.5, which is a *global* normalisation — so on any plot away from an even day, a
phase preference is an uncompensated penalty or bonus. Svalbard at 0.25 and the
Sinai at 0.72 are the extremes, and every phased species on them is mispriced.

The principled fix is to give the phase the same treatment the window already
gets: divide value by the phase multiplier **at that species' home plot**. Then a
phase preference is neutral at home and a location effect away from it, which is
exactly what §36.1 decided for windows. Not done here — it touches eleven species
and the whole roster needs re-measuring after.

### 49.4 A caution about the hand measurements in §48

§48.4's pillar-1 figures used a synthetic sweep at a fixed 18 cells/s that cuts
whatever is under the brush regardless of ripeness. That is **§33.6's mechanism
applied to the hand**: at a fixed sweep rate the crop worth more per cut wins,
which flatters slow crops. Blackfrost and Stormgrass read 1.92x apart under it and
1.83x apart when each is lapped at its own pace — close here, but the two are not
the same measurement and the first one is not a player.

The hand:machine ratios in §48.4 are therefore an upper bound on the machine side
of the comparison rather than a neutral reading. Pillar 1 holds either way — the
margin is 2.0–3.5x — but a proper hand model laps at the crop's ready time.

### 49.5 Still open

1. **§49.3's phase calibration** is now the most valuable unfixed thing in the
   economy, ahead of the residual pair spread, because it mis-prices eleven
   species rather than four.
2. The residual rhythm-pair spread from §47.7 and §48.7.
3. Battery state is still outside the save schema.
4. **Nothing playtested.** Four sessions of mechanical change now rest on
   measurement alone, and §12's top risk is still "economy destroys the toy's
   intrinsic appeal."

---

## §50 — The growth phase gets calibrated, like the window already was

### 50.1 The gap §49.3 found

§36.2 divides a primed species' value by what its window averages **at home**, so a
window is neutral where the species belongs and a location effect everywhere else.
`growsBy` had no equivalent. §35.1's `PHASE_NORM` normalises globally at daylight
0.5 — but no plot has to be at 0.5, so on Svalbard (0.25) and in the Sinai (0.72) a
phase preference was a flat, uncompensated penalty or bonus that the species never
chose.

    homePhase(sp) = daylight × rDay + (1 − daylight) × rNight,  at its HOME plot
    value = BASE_RATE × growT × shapeComp × pay / (homeAverage × homePhase)

`WINDOW_HOME` became **`HOME`** to carry it, because Stalwart and Blackfrost hold a
growth phase but no window and a window-only map could not price them.

### 50.2 What it moved

    Blackfrost  day    Svalbard 25%    17.49 → 20.46   ×1.170
    Stormgrass  night  Svalbard 25%    36.27 → 31.68   ×0.873
    Barley      day    Sinai    72%    14.70 → 13.03   ×0.886
    Sandthorn   day    Sinai    72%    14.93 → 13.24   ×0.887
    Ashgrass    night  Chernobyl 55%   43.68 → 44.98   ×1.030
    Sunwheat    day    Normandy  55%    8.40 →  8.16   ×0.971
    Stalwart    day    Tiangong  50%   18.00 → 18.00   ×1.000
    Halflight   night  Tiangong  50%   34.57 → 34.57   ×1.000

**Tiangong is the proof.** It runs exactly 50% daylight — the point `PHASE_NORM`
already normalised — so both its crops move by exactly ×1.000. A calibration that
changed them would have been wrong.

The direction is right everywhere else too: day-growers on dark plots were being
underpaid and rise, night-growers on dark plots were being overpaid and fall, and
the Sinai's 72% daylight had been quietly subsidising both its day-growers.

Every plot's authored specialist still tops it.

### 50.3 It was the whole of the Svalbard pair's problem

§49.3 measured Stormgrass beating its partner **1.83×** on the plot they share,
when they were built as an equal-rate rhythm pair. With the phase calibrated and
the partner's original `cold + wet` climate:

    Stormgrass / partner at home   =   1.00x

Exactly equal. The phase was the entire fault, and §45.6's Rimegrass was never
mis-designed — it was mis-priced by a system that had no opinion about growth
phase away from an even day.

### 50.4 Removing the wet costs more than it buys — recorded, not reverted

Blackfrost was asked for as `cold` alone (§49.1). Measured under the new
calibration, against keeping `cold + wet`:

    cold only    ranks [9 9 13 16 2 12 11 9]    1.62x behind Stormgrass at home
    cold + wet   ranks [13 13 13 16 2 16 13 13] 1.00x — an exact pair

The single flag costs it three ways at once on Svalbard: fit 1.00 → 0.88, growth
misfit ×0.844, and the thriving premium 1.55 → 1.13. What it buys is #13 → #9 on
four plots, which is not viability — neither figure is inside §32.7's 1.0–2.3x
band, so it does not become a real option anywhere it was not already one.

**The traveller reasoning does not apply here**, and that is the thing worth
knowing: §32.4's travellers work because one flag is a subset of SEVERAL plots.
`cold` is a subset of exactly one, since Svalbard is the only cold ground in the
game. A one-flag cold species is not a traveller, it is a specialist with a
weaker claim on its own plot.

**The wet was restored on that reading**, and the crop was rebuilt around a real
distinction rather than a different lap. Its name moved three times getting
there, which is worth recording as a lesson about naming from mechanics:

    Rimegrass  →  Blackfrost  →  Hoarfrost  →  Cottongrass
    (rime needs   (no moisture, (needs humid   (a real Arctic plant, and
     moisture)     wrong once    air — but      the frost register was
                   wet returned)  three frost    the thing that was wrong)
                                  names running)

`Hoar` is also a homophone for a slur, which is not something to ship in a name
players say out loud. Worth checking for; it was nearly missed.

### 50.5 The pair splits on WEATHER, which no other pair does

Restoring the climate left the two crops matching on everything but growth time,
and the objection that this is not enough to tell them apart was correct. It was
worse than it looked in two ways.

**The species had no identity at all.** It was the only non-Common in the game
with entirely default stats — shape 1.4, seedYield 1.0, `pay` 1, no window —
where every other species carries one distinguishing property (Ryegrass shape
1.0, Clover seed 1.7, Bamboo shape 1.8, Caesia pay 0.55).

**And the PAIR duplicated another pair.** Fast / no-window against slow /
windowed is exactly Tiangong's shape, and exactly the Everglades'. Giving the
fast half shape 1.0 would have made it *more* like Tiangong's, not less — and
would have made three shape-1.0 species where the axis only supports two.

So the split moved to an axis no pair uses. **Cottongrass primes on `clear`;
Stormgrass primes on the blizzard.** Svalbard is 50% clear and 35% storm, so:

    Cottongrass  110s   window 50%   clear skies              rate 0.246
    Stormgrass   300s   window 26%   a storm, dark, cold      rate 0.246

Exactly 1.00x apart, both at fit 1.00. **The two crops are never both worth
taking, and a visit is always worth something to one of them** — which is a
better answer to "why two crops here" than any lap-time difference could be. It
is also the only pair in the game whose members want opposite weather; Sinai has
two primed members but both want day and heat.

Plain `clear` was the last unused weather condition, and its width is the
character: a wide window collected calmly against a narrow one you have to chase.

**Cottongrass is a real plant** — *Eriophorum*, the white-headed sedge that is
the characteristic sight of Arctic wetland, and which needs cold standing water
exactly as the plot supplies it. After three invented frost names, the real one
was sitting there.

### 50.6 Still open

1. The residual rhythm-pair spread under machines (§47.7, §48.7).
2. Battery state is outside the save schema.
3. `shape` is still largely a mechanical remap (§30.5) — 15 of 18 species sit at
   1.4 because that is where the old two-stage value landed. Only Ryegrass,
   Stalwart and Bamboo use it as character.
4. **Nothing playtested.**

---

## §51 — Snow, and a plot with no sky

### 51.1 Falling water on cold ground is snow

The simulation has one wet axis and one storm axis, which is correct — snow and
rain are the same event to the grass, and splitting them would double the weather
system to say one thing. What differs is what you SEE, so the difference lives in
the NAME: `weatherName(plot, weather)` returns snow and blizzard on cold ground.

Svalbard is half weather and a third blizzard, and calling that "rain" was the
last place a plot said something the fiction did not — Stormgrass's own role text
has called it a blizzard since §34.2 while the HUD said Storm. The field draws it
differently too: rain is streaks, snow is flecks that fall slowly and wander.

### 51.2 A sealed station has no weather to be clear OF

`wet: 0` was the way to say "no weather", and it was wrong in a way that mattered:
a plot with no rain still counted as **clear**, so `clear` was a permanently open
window in orbit. That is exactly §45.3's inert-atom fault arriving by the opposite
route — and it had just become live, because §50.5 gave Snowbend a `clear` prime.

`airless: true` on Tiangong. `plotWeather` returns `'none'`, and all three weather
atoms return 0 open and 0 test there. Snowbend's Tiangong window went **100% → 0%**.

Two smaller faults fell out of it:

- **`rain` tested `weather !== 'clear'`**, so on an airless plot it would have read
  TRUE. Now it names the two weathers it means.
- **`primeCeiling` enumerated `clear` as always achievable**, so the UI promised a
  ×2.2 on Tiangong that could never open. It now enumerates only the weathers the
  plot can actually produce.

---

## §52 — Svalbard and Sinai, and what a partial match costs

Two plots had the same structural fault, found by asking whether a pair was
balanced and then asking the same question one plot over.

### 52.1 The fault: a partial match standing on a specialist's plot

A species that names only SOME of its home plot's conditions is penalised three
ways at once — fit, the growth misfit, and the lost thriving premium. On a plot
that has an authored specialist matching it whole, the partial-match partner
cannot get near it. This is not a tuning problem; it is what the fit system is
for. It only reads as a fault when the two are meant to be a RHYTHM PAIR.

### 52.2 Stormgrass stops preferring cold, and becomes the storm chaser

**Nothing prefers to be cold** — the same test §34.1 used on fertility and §43.1
on thin air. Stormgrass wants the WEATHER; the cold was a circumstance of the one
place that supplied it.

Dropping `temp: -1` alone made it worse, not better: 1.00x → **1.67x**, third on
its own plot. Its *window* still required cold ground, so it fit wet plots
generally but could only ever be PAID on Svalbard.

    prime  coldNightStorm  →  nightStorm
    window Svalbard only   →  2–26% on seven plots

That is the real traveller: a storm after dark, wherever one falls.

**A `tolerates` field was built and then reverted.** It let a species take no
misfit on a preference axis it neither wants nor minds, and it measured perfectly
— 1.00x, and better than reverting, because Stormgrass reached #3 on the
Everglades instead of #16. It was withdrawn because it is a NEW MECHANISM
invented for one species, and because the claim that tolerance already existed
was wrong: `fert`/`wind`/`grav` are simply excluded from the preference loop and
read `climate` as a tolerance marker. There is no such field, and adding one to
fix a single crop is not worth a new concept in the data model. Recorded because
the measurement was good and the idea may be right later.

**`pay: 1.4` instead — the first pay ABOVE the line in the game.** §32.2's rule
holds: a licence to sit off the line must be bought back somewhere visible. What
buys it is that **Stormgrass has no perfect home** — its best fit anywhere is
0.88, where every other plot's specialist reads 1.00. It is paid for owning
nothing. At 1.0 it never exceeded 60% of the best crop on any plot, outside
§32.7's viability band.

Svalbard lands at **1.19x**, Snowbend #1, Stormgrass a strong #2 at 84%.

**Cost worth recording:** this retires §42.3's "rarest shape" — a wide clock
window available in exactly one place, superb at home and inert when carried.
Stormgrass was its only example and the archetype now has no member.
`coldNightStorm` and `coldNight` are both defined and unused if it is wanted back.

### 52.3 Sinai had the same fault, and the cause was not the one it looked like

Barley sat at 49% of Sandthorn, and the obvious reading was the fit gap — Barley
names only `arid` where Sandthorn names all three. But giving Barley the heat
only reached 1.47x, which said fit was not the main term.

It was the **barren tolerance**. Sinai is hot, arid AND barren:

    Barley     {water:-1}                  value ×0.656   growth ×0.927
    Sandthorn  {temp:1, water:-1, fert:-1} value ×1.395   growth ×1.000

Sandthorn carries `fert: -1` and takes −10% ready; Barley had no fert mark and
took the full −45%. That alone was most of the 2.06x.

**Barley gains `fert: -1`.** It is free — since §45.2 only the preference axes
count toward hardiness, so it stays at 0.60 and remains the unfussy Rare you can
simply buy — and it is true, barley being the classic thin-soil grain grown on
marginal ground precisely because it copes. **Sinai lands at 1.26x**, Sandthorn
still #1.

Giving it the heat as well reaches 0.90x, which OVERSHOOTS: Barley would take #1
from the plot's authored specialist, and its hardiness would rise to 0.90 and
make the buyable Rare a pinned specialist. Rejected.

**Left unfixed, deliberately:** Barley's `warmDawn` window requires hot ground, so
it can only earn on the three hot plots, while its climate still says it wants
temperate. That contradiction is the price of keeping it accessible.

### 52.4 Where the roster stands

    Everglades 1.06x   Svalbard 1.19x   Sinai 1.26x   Tiangong 1.06x
    Chernobyl  2.02x  ← Caesia is `pay: 0.55` BY DESIGN; it earns in seed, and
                        this metric measures coins only (§35.5)

    every plot's authored specialist is #1
    every species reaches at least 49% of its best plot's leader — inside
      §32.7's 1.0–2.3x band, and the 49% is Caesia's deliberate coin discount

**A pair should not always be 1.00x.** Svalbard and Sinai settle above it on
purpose: in both, the specialist is a 200-harvest discovery and the partner is
cheaper to reach, so the crop you had to earn leads its own plot.

### 52.5 Still open

1. **The machine-side spread** (§47.7, §48.7) is separate and still undiagnosed.
2. This metric measures perfect hand-cutting and cannot see the machine job
   (Ryegrass, Stalwart) or the seed job (Caesia, Clover). Three species read
   worse than they play, by construction.
3. §42.3's rarest window shape has no member (§52.2).
4. **Nothing playtested.** Five sessions of mechanical change now rest entirely
   on measurement, and §12's top risk is still that the economy destroys the
   toy's intrinsic appeal — which no amount of this arithmetic can answer.

---

## §53 — The engine question, and what the field is allowed to show

Three decisions taken together, because the first one frees the other two: the
renderer in `index.html` is the thing being kept, so what it can and cannot say
becomes the constraint everything else is designed against.

### 53.1 Web, wrapped in Tauri. Not Unity.

§1 is the argument: **"that toy is the product."** The blade shader, the gust and
ambient wind, the trail render target and the four palettes are tuned, and a
Unity rewrite means re-authoring every one of them and betting on landing the
same feel. That is the largest risk available and it buys very little.

Technically it is not close. 295k blades is **three instanced draw calls**;
WebGL2 does that comfortably. Tauri over Electron because it uses the OS webview
— roughly 600KB against Electron's 120MB — and it leaves a Rust side where
`steamworks-rs` handles achievements and cloud saves.

**The performance risk people reach for Unity to solve is not engine-shaped.**
§8 already named it: a game left open for hours has a different budget from a toy
opened for three minutes. Unity would not fix thermals. The fix is companion
mode's 15–25k blades, a 30fps cap and an explicit low-power path when unfocused,
and that decision is identical in either engine.

Three costs, accepted rather than dismissed:

- **The Steam overlay is unreliable over a webview.** Shift-Tab may not
  composite. Anything the overlay would normally do needs an in-game equivalent.
- **Linux WebKitGTK is the flakiest of the three platform webviews.** Windows
  (WebView2) and macOS (WKWebView) are fine.
- **Console is off the table** without a rewrite. Decided now rather than later.

### 53.2 Blade height IS value. Nothing is compressed.

Today every blade springs back on the same clock — `uDecayDelta = safeDelta /
20.0`, half height for ten seconds and full over the next ten. Species growth
times run **25s (Wild) to 380s (Ashgrass)**, so the slowest crop in the game is
nineteen times the springback.

Four ways to reconcile that were on the table; the one taken is the literal one.
**Height tracks value exactly.** No compression curve, no fixed springback, no
two-stage fudge.

**It tracks VALUE, not elapsed time**, which matters more than it sounds. Value
accrues as `(elapsed/growT)^shape`, so:

    Ryegrass   shape 1.0    climbs at a steady rate
    Ashgrass   shape 2.2    stays low a long while, then surges late
    Duskbloom  shape 2.6    hugs the ground, then shoots up near ripeness

**`shape` stops being an invisible number.** Duskbloom's whole character is that a
young one is worthless — *"opens as the light goes, and not before"* — and now
you watch it happen. That is §4.4's coupling rule delivering something the
compressed alternatives could not.

It also makes §27's rhythm pairs physical. Plant Ashgrass and the plot is
genuinely bare for six minutes; you cannot lap it, so you leave and come back.
The pair stops being a coins-per-second argument and becomes a thing you look at.

**The cost, stated plainly:** the twenty-second tactile springback survives only
for the fast species. On the late plots, cutting leaves bare ground for minutes.
That is the price of §4.4's coupling being real rather than nominal, and it is
the one decision in this section that **cannot be judged from a spreadsheet.**

This finishes off §4.2's two-stage growth, which §21 had already superseded, and
it deletes the shader's self-computed regrowth: the core owns maturity now.

### 53.3 Ripeness only — species leaves the field entirely

§16.2 held that the field encodes ripeness and nothing else, and kept species in
two places: the UI, and an **on-demand sow-mode overlay**. That overlay is now
deleted as well. The field shows ripeness in every mode, with no exception.

**`mapHue` is dead.** Eighteen entries with exactly one consumer — the sow tint in
`render.js` — and that renderer is being deleted anyway.

**The consequence is the whole point, and it is large: SILHOUETTE IS NOW THE ONLY
SPECIES CHANNEL IN THE WORLD.** §16.3 said near-field blades "*additionally*
carry silhouette." It is no longer additional; it is the entirety. If two species
share a silhouette, nothing whatsoever distinguishes them once they are in the
ground.

So **taper and seed heads stop being polish.** §4.5 named four channels — height,
width, curvature, seed head — and the build has three, one of which (`pos.x *=
aWidth`) cannot vary along the blade. The two missing ones are now load-bearing.
`proto/blade-shapes.html` stops being an exploration and becomes the spec.

Colour still separates species in the **UI** — seed cards, the hover panel, the
rarity dot. It simply never touches grass.

### 53.4 The merge is smaller than it looks

Measured rather than assumed: **`render.js` consumes exactly nine things from the
core** — `W`, `H`, `cellPx`, `brushR`, `getField`, `maturityFrac`, `conditions`,
`plotOf`, `ownsField` — and `App.jsx` is `G.step(dt)` then `draw(ctx, G)` in one
rAF loop. The claim that the core is renderer-agnostic turns out to be true. The
merge is **swapping one function behind a nine-method interface.**

**The bridge is one 134×75 `DataTexture`, written per frame:**

    R = maturity, value-weighted (frac^shape)   drives blade height
    B = dock / blocked                          docked ground grows nothing (§47)

40KB an upload, ~2.4MB/s at 60fps. §53.3 removed the need for a species channel.

    DELETE   the mow ping-pong RT and `uDecayDelta` — the core owns regrowth
    KEEP     the trail RT untouched — cursor push is pure render, and it is
             precisely the feel being protected

Order, by risk rather than by appeal:

    0  Vite-ify. Three becomes a dependency, the 142KB file becomes modules,
       the scene mounts as a React component. No behaviour change.
    1  One plot, one species, core drives the grass. THE load-bearing step.
    2  Split sim from render — wall-clock tick, rAF for drawing (§30.5).
    3  Silhouette: aSpecies, taper, seed heads.
    4  Eight plots: per-plot bounds, the cube transition, per-plot clocks.
    5  Point the existing HUD and Shop at it. They already read `snapshot()`.

**`core.js` stays the authority.** Its value is that it runs headlessly under Node
and can be measured — that is how §33.5's performance bugs, §45.2's swapped fit
arguments and §47's two arithmetic errors were all caught. If the renderer needs
something the core does not expose, add a method; game state never moves into the
render layer.

### 53.5 Still open

1. **§53.2 is unplayed**, and it is the decision here that most needs to be felt
   rather than measured.
2. **Taper and seed heads are unbuilt** and are now the only thing separating one
   species from another in the world.
3. The Steam overlay problem has no answer yet beyond "build it in-game."
4. **Nothing playtested.**

---

## §54 — Two documents, and three silent bugs in the generator

### 54.1 The log keeps the reasoning; a spec keeps the state

This document is 4,300 lines across fifty-three sections, and most of it describes
states that no longer exist. That is a hazard to read as a specification — §4.5
still describes a four-tier seed ladder that died in §16 — and it is about to
matter more, because agents are being pointed at this repository.

The wrong fix is to rewrite it clean. **The failures are the most valuable content
here**, and a finalized spec is exactly what drops them: §32.2's record that rarity
had been a hidden income ladder is what stopped a Legendary buff; §35.1's "having a
preference was a pure penalty" is what identified a partial machine prime as a bug
rather than a fix; §43.2 records two wrong attempts at low gravity before the third
worked. A clean document says what the game is and cannot say *we tried that.*

So: two files, and this one does not change.

    gdd.md    the decision log. Append-only, never edited. Consult before
              changing anything, because most ideas have been tried.
    spec.md   what the game IS, present tense. ~350 lines. Generated.

**The spec is generated from the code** — `python3 proto/scripts/spec.py` — with
prose in `spec.template.md` and every table and constant read live. That is the
direct fix for the failure §30 had to exist to clean up: a hand-maintained
document drifts, and this one cannot.

### 54.2 The workbook generator had been wrong in three places

Writing the second generator exposed faults in the first, all shipped in §45.7 and
all silent since:

- **Area was blank on every plot.** It read `p.w * p.h`, but plot dimensions live
  on the FIELD, not the plot object. `undefined` → `null` → an empty cell.
- **Land cost read "yours already" for all eight plots.** It read `p.cost`, which
  does not exist — the price is a *function* of how many plots you own.
- **Land totals were one plot ahead.** The shop charges `landCost(ownedCount)`, so
  plot *i* costs `landCost(i)`; both the workbook and §48.3 used `landCost(i+1)`.
  §48.3's "0.80M, 11% of spend" is corrected to **0.55M, 8%** above.

One root cause behind all three, and it is worth stating as a rule: **reading a
field that does not exist fails silently in a generated artefact.** JSON turns
`undefined` into `null`, and `null` renders as a blank cell or falls through to a
default. Nothing throws. Nothing looks wrong. This is the same shape as §49.2's
swapped `fit` arguments, which also returned a plausible number rather than an
error.

Both generators now **assert that no dumped field is null** and name the offending
key, so the next one fails loudly on the first run instead of shipping.

### 54.3 What this leaves open

- Land at 8% of total spend is below §33.4's "minority sink" intent and has not
  been re-solved against the corrected figure.
- Nothing else in §48 was recomputed; the machine side used measured income, not
  `landCost`, so it stands.

---

## §55 — Three things the renderer has been doing that the documents do not say

Found by Cursor while planning the step-0 split, and verified here. All three are
cases of the documents describing a build that no longer exists — the same failure
§30 had to clean up on the economy side, now on the render side.

### 55.1 There are 185,000 blades, not 295,000

    code           NEAR 50,000 · FAR 80,000 · VERY_FAR 55,000  =  185,000
    context.md     NEAR 145,000 · FAR 100,000 · VERY_FAR 50,000 =  295,000

Every tier is wrong and the total is **37% lower** than every document claims. The
figure "295,000 blades" appears in §1 — in the sentence that says *the toy is the
product* — and in §8, §11 and §12.

**It changes a published budget.** §8 sets companion mode at "15–25k blades,
roughly 5–8% of fidelity mode." Against 185,000 that is **8–13%**, so the low-power
target is nearly twice as demanding a cut as it was written to be. §12's thermal
risk is likewise calibrated against a number 60% too high.

Also worth knowing for anyone sizing buffers: **`BLADE_COUNT = NEAR_COUNT +
FAR_COUNT`** and silently excludes the very-far tier, so it is 130,000, not the
total.

### 55.2 The gust system is entirely switched off

`updateGust()`'s body is commented out in full, and every frame does:

    grassMaterial.uniforms.uGustBlend.value = 0;
    grassMaterial.uniforms.uGustStrength.value = 0;

So **the wind today is ambient sway only.** There are no travelling gust fronts,
no spring overshoot, no gust audio — the whole CPU state machine is dead code that
still reads as live in the source.

Nothing records this. §6.3 describes Barley's plot as "strong wind" and calls it
"closest to the existing blade geometry and **gust system**," which reads as a
system that runs. It does not.

Not a bug to fix in the merge — it moves across inert and verbatim — but it means
**"same wind as today" is a much lower bar than it sounds**, and reviving the
gusts is a real piece of work someone will eventually think is already done.

### 55.3 `grassNear` is culling with the setting that was reverted for artefacts

`context.md` line 237: *"**Not applied (visual regression):** `grassNear`
`FrontSide` culling — reverted to `DoubleSide`."* Its own table lists `grassNear`
as `DoubleSide`.

The code has `side: THREE.FrontSide` on all three tiers, and it is **committed, not
a working-tree change** — §11's housekeeping note calling it uncommitted is stale
too, and the step-0 brief repeated that error.

So either the revert never landed or it was re-applied later without updating the
note. Either way the near tier is currently rendering with a setting documented as
causing **visible culling artefacts**, and nobody has looked at it recently. That
is a possible live visual bug rather than a bookkeeping mismatch.

Left alone in the merge — whatever the file does, moves — but it wants eyes before
the renderer is called finished.

---

## §56 — Two aspect ratios, and the window is locked

### 56.1 The policy

    window          locked to 16:9 where the OS allows it
    render          always 16:9. Never more, never less.
    safe area       the central 16:10 — composition AND gameplay bounds live here

    16:9 surface    exact fill                              no bands
    16:10 surface   scale to height, crop 10% of width      no bands
    anything else   16:9 centred, sky-coloured surround     bands

**Both supported aspects fill the screen completely**, which was the requirement.
The 10% cropped at 16:10 is bleed at the sides that nothing depends on.

### 56.2 Why two, and why these two

Steam hardware survey, July 2026, primary display by aspect:

    16:9   81.34%        21:9 ultrawide    3.83%       3:2       0.82%
    16:10   9.80%        Other (unlisted)  3.03%       portrait  0.55%
    ─────────────        32:9              0.42%       5:4 / 4:3 0.20%
    91.14%

**91% of displays on two aspects that sit 11% apart**, so the entire problem is one
axis and ten percent of it. Ultrawide is under 4%. **4:3 is 0.2%** — an earlier
draft of the resize brief built a whole fallback branch for it, which was
engineering for a rounding error.

The industry pattern this follows is **safe area + bleed**: author for the narrowest
supported aspect, let wider ones show bleed, and never reduce the safe area. It is
what mobile converged on, where aspect variety is far worse than on desktop.

### 56.3 What was rejected, and why it is worth recording

**Render-more (Hor+)** — extending the horizontal FOV at wider aspects so nothing is
ever cropped. Proposed twice and rejected twice. It would have meant widening the
grass trapezoid, sorting 243k instances by lateral position and culling by count,
and it makes what a player *sees* depend on their monitor. Against 3.8% of displays
that is a large amount of machinery for a small audience.

**Cover-crop everywhere** — what ships today. Costs a 21:9 monitor **24%
vertically**, and what it takes is the near-field grass the camera pose exists to
show. Cropping is right inside the supported band, where it costs 10% of bleed, and
wrong outside it, where it costs composition.

**Widening the FOV at narrow aspects** to keep the field width in frame. Zooms out —
more sky and foreground than intended, *and* the grass still shrinks. Letterboxing
costs the same size reduction with the framing intact.

The general shape: **scaling changes how big the picture is, never how much picture
there is.** At any aspect there are exactly three moves — crop, bar, or render more
— and render more is only available going wider.

### 56.4 The economy is untouched

The cell grid stays **134 × 75** and maps to the 16:10 safe area rather than to the
full frame. Cells become ~11% narrower in world space, the count stays 10,050, and
nothing in §33 or §38 reopens. **Aspect changes what you see, never what you own** —
the moment playfield size depends on a monitor, ultrawide is an economic advantage.

The rule that follows: **gameplay bounds live strictly inside the safe area.** At
ultrawide, Stardew Valley players report the farmer walking "around in the black
part of the screen blindly," which is what happens when the crop and the gameplay
bounds disagree.

### 56.5 Still open

1. **Window locking is not in Tauri.** Issue #5332 has been open since 2022 with no
   PRs, so it needs ~60 lines of platform Rust against the native handles —
   `NSWindow.setContentAspectRatio`, `WM_SIZING`, `gtk_window_set_geometry_hints`.
   Fullscreen and tiling window managers ignore the lock regardless, which is why
   the fallback exists.
2. **The DPR cap of 1.0** means the game never renders above CSS resolution and will
   read as blurry on retina. Left at 1.0 with a measurement task attached rather
   than guessed at.
3. Nothing here is built or measured.

---

## §57 — Cells are still the truth; the scar is a layer on top

The step-1 bridge shipped differently from the brief, in ways worth recording
because two of them changed the economy.

### 57.1 The architecture that landed

    SIM (cells)     tier · cutAt · dock · coins · machine AI
                    ↓ 12 Hz DataTexture, NearestFilter
    VIEW (UV)       mow scar (fades ~20s) · trail bend · instanced blades
                    height = mix(maturity, stub, scar)

**The mow render target was not deleted** as the brief instructed. It survives as a
purely visual scar: a soft circular stamp along the cut stroke that decays over
~20 seconds and forces cut grass to a ~20% stub, independent of the cell grid.

**That is the right call.** A cut needs to read as a smooth stroke at the moment it
happens, and the field texture only refills at 12 Hz. The scar covers the gap, then
hands off to per-cell maturity. Cells remain the sole authority for state, growth,
payout, sowing and machine targeting; nothing about the economy moved to the GPU.

The cut stroke is stamped in cell space with **the same radius as the rendered
scar**, so what you see cut and what you are paid for agree — and a cell is always
marked under the cursor, so a small brush cannot miss every cell centre.

### 57.2 The deck is one cell, and deck size becomes an upgrade later

    machDeck   was  CFG.machineDeck × (1 + wheels×0.06)   2.4 cells → 21 per harvest
               now  0.007 × 0.6 × fieldH                  0.315    →  1 per harvest

**21× fewer cells per harvest.** Kept deliberately: one cell at a time is legible
and it matches the visual scar exactly, which the 21-cell deck never could.

**Machine pricing is therefore knowingly out of true**, and this is recorded rather
than fixed:

    endgame machine income   1,720/s   against the 4,424/s §48 solved against (39%)
    all 32 machines          6.71M     = 65 minutes of endgame income
    §33.4's target                       24 minutes
    32nd machine payback     98 min     against 54 min before

**Re-pricing now would be wasted work.** Deck size is coming back as its own
upgrade, which raises endgame income again — anything solved against today's
1,720/s is stale the day that lands. Re-solve `MACHINE_BASE` and the land ladder
*after* the deck upgrade, not before.

`Geared Wheels` no longer scales the deck. Speed and dwell still work, and its
displayed effect was corrected to stop advertising a deck figure it does not change.

### 57.3 Machines now cut Wild

`machineWants` dropped its `tier[i] !== 0` test, so machines harvest unsown ground.
**Kept deliberately.** A newly bought plot earns its trickle immediately instead of
sitting idle until sown, which softens the moment after each land purchase.

The cost, stated: it weakens §17.4's *"seed only buys conversions"* gate a little,
since unsown ground is no longer worth nothing under automation. Wild pays `0.13`
of the line, so the leak is small — but it is a real change to what converting a
field is worth, and it was not measured.

### 57.4 The species channel is left alone

`uField` carries `G = species`, which §53.3's ripeness-only rule made unnecessary.
Left in place. It is harmless while nothing samples it for colour, and per-species
blade shape (§53.3's taper and seed heads) will need to know the species anyway.

**The rule is unchanged:** the field encodes ripeness in every mode, and species is
carried by silhouette alone. If anything ever tints grass from that channel, §53.3
has been reversed and it needs saying out loud.

### 57.5 Open: 14 of 18 species shrink after a cut

The scar forces a 20% stub and fades over ~20s, then height hands off to maturity.
For fast grass maturity has overtaken the stub by then. **For most of the roster it
has not**, so the blade visibly *shrinks* as it grows:

    Wild        73.2% at 20s   grows        Duskbloom    1.5%   SHRINKS
    Fescue      45.7%          grows        Ashgrass     0.2%   SHRINKS
    Clover      32.1%          grows        Stormgrass   2.3%   SHRINKS
    Ryegrass    26.7%          grows        Halflight    2.5%   SHRINKS

Only the four fastest species hand off upward. **Everything with `growT` above about
63 seconds gets shorter for a while after being cut**, which is the opposite of what
§53.2's height-is-value rule promises and reads as a bug.

Three ways out, none taken yet: scale the scar's decay to the species' `growT` so it
fades no faster than maturity rises; lower the stub below the worst hand-off; or
clamp the hand-off so height never decreases. The first is the most honest and the
most work.

---

## §58 — Everglades standing water, and water is not grass

The water landed on plot index **2 (Everglades)** — Normandy keeps terrain-only
relief. Briefs: `brief-water-swap.md`, `brief-planar-reflection.md`. This section
records what shipped and the interaction rules that follow from "standing water is
not a cell."

### 58.1 Two gates, one look

`uTerrainAmp` and `uWaterLevel` / `uPoolDepth` are independent. Hollows from low-amp
noise + a shallow water plane make braided pools and grass islands without an authored
channel. Depth is capped (~0.8 wu); most water stays under ~0.4 — you see the bed.

Palette is authored for value range and TOD. Day: lit marl bed → sapphire deep
body → clear cerulean sky-in-water (aerial marsh refs). Dawn/dusk/night bridge in
`weather.js` (`EVERGLADES_WATER_*`). Night adds sparse hash star glints on the
Fresnel sky term (`uStarReflect`). Without the day value range a mirror is
invisible on top of matching luminance.

Optical depth is crushed mid-channel so Beer-Lambert does not paint the
valueNoise bathymetry quilt; open-water normals stay flat (wakes/shore only).

### 58.2 Planar reflection, not a shoreline band

Procedural shore reflection was deleted. A Reflector-style mirrored camera renders
grass + clover into an RT; the ground samples it with real Schlick for sky and an
explicit **`uReflectBoost`** cheat on the grass term (near-field physical F ≈ 0.02
reads as bed otherwise). Near water lifts Fg (~0.48 floor) so dark shore streaks
still read; far water takes the mirror.

Critical implementation note (also in `context.md`): grass `projectionMatrix` is a
**live reference** to the main camera. The mirror pass must **swap** the uniform
pointer, never `.copy()` into it.

### 58.3 Cursor over water

Standing water (`waterDepthJS > ~0.008`) is not playable ground:

| Action | Over water |
|--------|------------|
| Hand cut / sow / mow scar | No effect |
| Grass rustle / cut-drag audio | Off |
| Cell inspector | Hidden |
| Motion | Expanding circular wake crests (shoreline language) + light splash flecks |

The inspector used to survive a cleared `hoverUV` because `inspect()` fell back to
`cellAtScreen` and still hit submerged cells. **`inspect()` is hoverUV-only now** —
the 3D cursor is the source of truth. That is the correct model for the merged
Three.js build; do not restore the screen fallback without a water gate.

Wake must not be a solid trail tint. The first pass read as a bright blob; the
shipped look seeds short-lived ring centers that expand as dashed, noise-warped
crests — the same vocabulary as the shoreline wavefronts, radiating outward.

### 58.4 Rain on open water

Rain rings are **dense and procedural** in the water shader (`uRainT`, integer
`rainHash` shared with `rain.js`). Droplets (`spawnRainSplash`) hop at those cell
centers when a ring is born (`syncRippleSplashes`). Canopy rebound stays on dry
grass. Do not author the rings from a small CPU hit buffer so particles and foam
share slots — that thins the marsh.

### 58.5 What this does not change

Cells under water still exist in the sim (maturity, machines, sow state). The view
culls blades by depth; interaction simply refuses to treat the pool as grass. Economy
balance for waterlogged plots is unchanged by this section — presentation and input
only.

---

## §59 — Chernobyl radiation sign (plot dressing)

A weathered yellow radiation warning sits in the Chernobyl field (plot index **6**).
Presentation only — no climate, harvest, or interaction hooks.

### 59.1 Why it is there

Chernobyl's blurb and climate (`rad`, `fert`) already say "left alone for forty
years." The sign is the one readable landmark that makes the plot *place* before you
read the plant card: exclusion-zone vernacular, not a second UI chrome. Tone stays
restrained (§18.5) — a single post in tall grass, not a themed overlay.

### 59.2 What shipped

| Piece | Detail |
|-------|--------|
| Module | `proto/src/three/radiationSign.js` |
| Visibility | `sync(view)` — on only when `view === 6` |
| Sign | Canvas texture: mustard triangle, black border, ISO trefoil (60° annular blades + hub) |
| Mesh | Square plane + alpha (avoids warping the symbol on a triangle mesh) |
| Post | Same yellow as the face (`#c9a832`) |
| Placement | Mid-X, nearer third of the field (`depthT ≈ 0.72`); Y from terrain height |

### 59.3 What this does not change

No `climate` flag, no radiation counter, no collision with cut/sow. Caesia / Ashgrass
rules are unchanged. Other plots get no equivalent prop from this section — plot
dressing stays opt-in per place when it earns its keep.

### 59.4 Overgrown wild sward (same plot)

The Exclusion Zone reads as forty years unmaintained: waist-high dead grass in
rust, brown, and dark-green patches — not a mowed meadow. Same plot-scoped pattern
as Svalbard's tundra tint (§ context: *Plot-specific wild grass*).

| Piece | Detail |
|-------|--------|
| Mode | `uWildMode = 2` — full cover, no sparse cull |
| Colour | `CHERNOBYL_GRASS_*` palette + `CHERNOBYL_WILD_TINT`; brown/green spatial patches in frag shader |
| Height | `uWildHeightScale ≈ 1.52`, strong clump + per-blade jitter; asymmetric tuft so clumps never bald out |
| Terrain | Amp **0.4** — flat plain under the sward |

Do **not** change global `speciesLook.wild` — Nullarbor and Sinai scrub share that entry.

---

## §60 — The Backyard is a suburban lot

Plot 0 stops being an empty rectangle of meadow and becomes an American suburban
section: lawn, concrete sidewalk and driveway, asphalt road. Presentation and
planting geometry — climate, species, and economy are unchanged.

### 60.1 Why it is there

The Backyard is "where it starts. Small, plain, and yours already." A blank green
field reads as *any* opening plot; a lot with a street edge reads as *home*. The
paving is the landmark, the same role Chernobyl's radiation sign plays for plot 6 —
place before plant card.

### 60.2 Playable grass is not a rectangle

Paved cells are docked. What remains plantable is every `LAWN` cell: front lawn,
side yards, and the grass parkway between sidewalk and kerb. The driveway splits
the lawn in two and that is intended. Cut / sow / mow scar / inspector are dead on
pavement.

**One zone function** — `groundKindAt` in `proto/src/game/lot.js` (`LOT_GLSL` +
`groundKindAtJS`). Same pattern as `terrain.js`. Five consumers share it: dock
stamp, grass crop, clover crop, input gate, ground fragment. A drift between the
JS and GLSL copies would put grass on the road or make paving harvestable, silently.

### 60.3 Layout (defaults)

| Zone | Bounds | Material |
|------|--------|----------|
| Driveway | z −72→−48, x −70→ apron | Poured concrete — broom finish, aggregate, bevel |
| Sidewalk | x 8→15 | Poured concrete — broom finish, aggregate, bevel |
| Parkway | x 15→25 | **Playable grass** buffer |
| Kerb | x 25→26 | Thin concrete lip |
| Road | x ≥ `roadEdgeX(z)` → 70 | Charcoal asphalt — roller streaks, sealant swirls |
| Apron | polyline (26, −73.4) → (25, −68.6) → (25, −48) | Asphalt bites the driveway; far corner chamfered; kerb depressed through the crossing |
| Apron wing | (15, −72) → (24, −68.6) | Flare shaded `wingShade` (0.82×) |
| Terrain amp | **0.1** | Nearly flat |

No house prop on this lot. No cross-sidewalk grass band (that put grass through the
driveway). Scored joints are shading only — hairline grooves via `fwidth`, not a
tile grid. `jointInk` is **0.58** (a gap in the pour), not the near-black of a
hand-traced reference line.

### 60.4 Starting Wild is a kept lawn, not meadow scrub

On plot 0 only, Wild cells render as a short, even, greener sward with a
**cross-hatch mow pattern** — two perpendicular mower passes in world XZ. The
pattern converges under the locked camera for free; there is no screen-space term.

This is a groundskeeping treatment on `uLotActive`, **not** a species change.
`speciesLook.wild` stays olive scrub for every other plot (Nullarbor / Sinai).
Never retune that entry to green the backyard.

| Piece | Rule |
|-------|------|
| Height | Cut *to* `mowHeight` (~0.34u), do not scale the blade draw |
| Evenness | Clump and limp lean ironed out |
| Colour | `LAWN_MOW_TINT` **replaces** the species tint on plot 0 |
| Bands | Tone + tip lay; band width sized off the **near** edge (~4.5u), not the field |
| Tone split | Lopsided (more on the lateral pass) — even weights read as stripes, not a hatch |

`groundKindAt` never consults the mow — planting is unaffected.

### 60.5 Pavement materials (ground fragment only)

Procedural pour and seal coat in `scene.js` — `groundKindAt` untouched; planting
and dock unchanged. Dev panel: *Joint ink* / *Wing shade*.

**Concrete** (`concretePour`): warm grey-beige mottling; aggregate specks; **broom
finish** striations (across the pour, perpendicular to the sidewalk run); sparse
pits. **Bevel lighting** at scored joints — driveway↔sidewalk crossings, sidewalk
edges through the strip, grass-facing perimeter lips — applied **after** joint
ink so the lit lip is not washed out. Extra shadow lip on the grass-facing **near**
driveway edge (`driveMaxZ`) west and east of the walk.

**Asphalt** (`asphaltSurface`): deep matte charcoal seal coat (~0.17 base, sun-
wrapped); fine **roller/paver streaks** along world Z (same line family as broom
finish); aggregate grit; broad sealant swirls; faint tire ghosts; kerb contact
shadow; dull grazing sheen.

**Edge wobble** (`visualGroundKind` in `LOT_GLSL`): driveway and sidewalk
boundaries wander ~±0.04 wu for joints, bevel, ground colour, and `lawnEdgeCull`
only — `groundKindAt` / economy stay axis-aligned.

Zone-boundary scored joints only (`hairline` + `jointInk` 0.58). No expansion-joint
grid.

### 60.6 What this does not change

- Plot climate stays empty (`{}`); hardiness / species economy unchanged.
- Grid is still 134×75; paved cells are docked, not removed from the field.
- Other plots get no equivalent lot dressing from this section.
- Wild on views 1–7 is unchanged.

---

## 61. Suburban lot removed — mown lawn kept

The Backyard suburban lot (§60) was **surgically removed**, not reverted. Commit
`dfbc871` shipped the mown cross-hatch and the paved lot together; reverting would
have lost the one part worth keeping.

**Removed:** sidewalk, verge, kerb, road, driveway, apron, scored joints, procedural
concrete and asphalt, off-lawn dock stamps, zone dev sliders, and all lot verification
scripts.

**Kept:** full **134×75** grass field with the mown cross-hatch (`mowTone` /
`uLotActive` on plot 0 only). Playable cells restored to **10,050** (§38 parity with
every other plot). Machine dock pads unchanged.

**Why:** six passes of procedural hard-surface material never read as real pavement;
the cross-hatch worked first time because it is per-blade tone on ~185k instanced
blades — the same reason grass and water read well. Evidence for what this renderer
is actually good at: real geometry + per-instance variation, not flat-shaded zones.

`pebbleField()` survives in `bedShade()` for Everglades water — it was shared with
the deleted pour shaders and must not be removed.

### 61.1 Mown-lawn cursor hover

Short sward (`uMowHeight` ~0.34 u) made the default trail bend push (~2 u) turn
FrontSide ribbons edge-on under the cursor — they vanished. Fixes are plot-0-only
(`vMowAmt` / `uMowTrailScale`; 1.0 elsewhere):

- **`grass.vert`** — trail push × `bladeHeight` × `uMowTrailScale` (default 0.5)
- **`grass.frag`** — bent-colour mix depth-weighted: lighter near camera (readable
  short blades), darker toward the back of the field so the stroke stays visible
  through atmospheric haze
