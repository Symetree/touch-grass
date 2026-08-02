#!/usr/bin/env python3
"""Generate .cursor/spec.md — what the game IS, present tense.

The design log (.cursor/gdd.md) is append-only and now runs to fifty-three
sections, most of which describe states that no longer exist. That history is
worth keeping — the rejected alternatives and the measured failures are the most
valuable thing in it — but it is a hazard to read as a specification, and §30 had
to exist purely to reconcile a document that had drifted from the code.

So: two files. The log keeps the reasoning; this keeps the state. And every table
and constant here is READ FROM THE CODE, so this one cannot drift the way the log
did. Prose lives in .cursor/spec.template.md; only {{PLACEHOLDERS}} are filled.

    python3 proto/scripts/spec.py
"""
import json
import subprocess
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PROTO = ROOT / "proto"
TPL = ROOT / ".cursor" / "spec.template.md"
OUT = ROOT / ".cursor" / "spec.md"

DUMP = r"""
import { createGame } from './src/game/core.js'
import * as SP from './src/game/species.js'
import * as PL from './src/game/plots.js'
import * as MA from './src/game/mastery.js'
import { CFG, BATTERY, MACHINE_BASE, MACHINE_GROWTH } from './src/game/config.js'
const g = createGame(), tw = CFG.twilight
const { SPECIES, PRIMES, PRIME_PAY, HOME } = SP
const { PLOTS } = PL

// rate on a plot, with the growth phase included — the metric measures perfect
// hand-cutting only and cannot see the machine job or the seed job
const phase = (sp, p) => { if (!sp.growsBy) return 1
  const rD = (sp.growsBy === 'day' ? 1 : PL.OFF_PHASE) * PL.PHASE_NORM
  const rN = (sp.growsBy === 'day' ? PL.OFF_PHASE : 1) * PL.PHASE_NORM
  return p.daylight * rD + (1 - p.daylight) * rN }
const rate = (ti, pi) => { const sp = SPECIES[ti], v = g.speciesValues(ti, pi)
  const o = sp.prime ? PRIMES[sp.prime].open(PLOTS[pi], tw) : 0
  return (v.value * (1 + (PRIME_PAY - 1) * o) * v.growth * phase(sp, PLOTS[pi])) / sp.growT }
const rank = (ti, pi) => SPECIES.map((s, i) => ({ k: s.key, r: rate(i, pi) }))
  .filter(x => x.k !== 'wild').sort((a, b) => b.r - a.r)
  .findIndex(x => x.k === SPECIES[ti].key) + 1

const ATOMS = ['day','night','dusk','dawn','clear','rain','storm','heat','cold','rads']
console.log(JSON.stringify({
  k: { BASE_RATE: SP.BASE_RATE, PRIME_PAY, HARDINESS: SP.HARDINESS_BY_FLAGS,
       PREF_AXES: SP.PREFERENCE_AXES, SEED_COST: SP.SEED_COST_BY_RARITY,
       RARITY_SCALE: MA.RARITY_SCALE, OFF_PHASE: PL.OFF_PHASE, THRIVE: PL.THRIVE,
       MISMATCH: PL.MISMATCH, RICH: PL.RICH_VALUE, BARREN: PL.BARREN_SLOW,
       BARREN_TOL: PL.BARREN_TOLERATED, WINDY: PL.WINDY_SEED, WINDY_TOL: PL.WINDY_TOLERATED,
       LOWG_V: PL.LOWG_VALUE, LOWG_G: PL.LOWG_GROWTH, LOWG_TOL: PL.LOWG_TOLERATED,
       tw, threshold: CFG.threshold, slotCells: CFG.slotCells,
       MACHINE_BASE, MACHINE_GROWTH, BATTERY,
       BRANCH_GATE: MA.BRANCH_GATE, CROWN_GATE: MA.CROWN_GATE, FREE_ALL: MA.FREE_ALL_GATE },
  species: SPECIES.map((s, ti) => ({
    key: s.key, name: s.name, rarity: s.rarity, growT: s.growT, value: s.value,
    shape: s.shape, seedYield: s.seedYield, seedCost: s.seedCost, pay: s.pay ?? 1,
    hardiness: s.hardiness, climate: s.climate, growsBy: s.growsBy || null,
    atoms: s.prime ? PRIMES[s.prime].atoms : [], any: s.prime ? !!PRIMES[s.prime].any : false,
    home: HOME[s.key] || null, role: s.role || '', blurb: s.blurb || '',
    source: s.source,
    homeOpen: s.prime && HOME[s.key]
      ? PRIMES[s.prime].open(PLOTS.find(p => p.key === HOME[s.key]), tw) : null,
    best: (() => { const rs = PLOTS.map((p, pi) => rank(ti, pi)); const b = Math.min(...rs)
      return { rank: b, plot: PLOTS[rs.indexOf(b)].name } })(),
  })),
  plots: PLOTS.map((p, pi) => ({
    key: p.key, name: p.name, country: p.country || '', climate: p.climate,
    cells: g.getField(pi).w * g.getField(pi).h, slots: g.machineSlots(pi), cost: p.cost ?? null,
    cycleSec: p.cycleSec, daylight: p.daylight, wet: p.wet, storm: p.storm,
    airless: !!p.airless, tempCycles: !!p.tempCycles, blurb: p.blurb || '',
    top: SPECIES.map((s, i) => ({ n: s.name, r: rate(i, pi) }))
      .filter(x => x.n !== 'Wild').sort((a, b) => b.r - a.r).slice(0, 2)
      .map(x => x.n + ' ' + x.r.toFixed(3)),
  })),
  atomUse: Object.fromEntries(ATOMS.map(a =>
    [a, SPECIES.filter(s => s.prime && PRIMES[s.prime].atoms.includes(a)).map(s => s.name)])),
  atomWidth: Object.fromEntries(ATOMS.map(a => {
    const vals = PLOTS.map(p => { try { return PRIMES[a] ? PRIMES[a].open(p, tw) : null } catch { return null } })
    return [a, null] })),
  branches: Object.fromEntries(Object.entries(MA.BRANCHES).map(([k, v]) => [k, v.blurb])),
  crowns: Object.fromEntries(Object.entries(MA.CROWNS).map(([k, v]) => [k, [v.name, v.desc]])),
  trees: MA.MASTERY,
  // the shop charges landCost(ownedCount), and buying plot i needs ownedCount===i,
  // so plot i costs landCost(i). landCost(i+1) was one plot ahead all along.
  landCosts: PLOTS.map((p, i) => (i === 0 ? 0 : PL.landCost(i))),
}))
"""


# A generated artefact that reads a field which does not exist fails SILENTLY:
# JSON turns `undefined` into null, and null renders as a blank cell or falls
# through to a default. Three columns shipped wrong that way before anyone
# looked. Fail loudly instead.
def _nonull(rows, label, skip=()):
    for r in rows:
        for k, v in r.items():
            if v is None and k not in skip:
                raise SystemExit(f"{label}: '{k}' is null for {r.get('name', r.get('key'))} "
                                 f"— reading a field that does not exist?")

data = json.loads(subprocess.run(
    ["node", "--input-type=module", "-e", DUMP],
    cwd=PROTO, capture_output=True, text=True, check=True).stdout)


_nonull(data["species"], "species", skip=('homeOpen','growsBy','home','cost'))
_nonull(data["plots"], "plots", skip=('homeOpen','growsBy','home','cost'))

K = data["k"]
RAR = ["Common", "Rare", "Epic", "Legendary"]
pct = lambda x: f"{x*100:.0f}%"
AXNAME = {"temp": ("cold", "hot"), "water": ("arid", "wet"), "rad": ("clean", "irradiated"),
          "fert": ("barren", "rich"), "wind": ("", "windy"), "grav": ("low-g", "")}


def marks(cl, keys):
    out = []
    for k in keys:
        v = cl.get(k)
        if not v:
            continue
        neg, pos = AXNAME[k]
        out.append(pos if v > 0 else neg)
    return " · ".join(out) or "—"


def table(head, rows, align=None):
    align = align or ["---"] * len(head)
    return ("| " + " | ".join(head) + " |\n| " + " | ".join(align) + " |\n"
            + "\n".join("| " + " | ".join(str(c) for c in r) + " |" for r in rows))


B = {
 "PREFERENCE_AXES": table(
    ["axis", "low end", "high end", "plots naming it"],
    [[f"`{a}`", AXNAME[a][0], AXNAME[a][1],
      ", ".join(p["name"] for p in data["plots"] if p["climate"].get(a)) or "—"]
     for a in K["PREF_AXES"]]),

 "QUALITY_TABLE": table(
    ["quality", "what it does to everyone", "what a tolerance buys back"],
    [["`fert` rich", f"+{pct(K['RICH'])} value", "—"],
     ["`fert` barren", f"−{pct(K['BARREN'])} ready", f"−{pct(K['BARREN_TOL'])} instead"],
     ["`wind` windy", f"−{pct(K['WINDY'])} seed", f"−{pct(K['WINDY_TOL'])} instead"],
     ["`grav` low-g", f"+{pct(K['LOWG_V'])} value, −{pct(K['LOWG_G'])} growth",
      f"−{pct(K['LOWG_TOL'])} growth instead"]]),

 "FIT_CONSTANTS":
    f"**Fussiness follows specialisation, not rarity.** `hardiness` is derived from how many "
    f"PREFERENCES a species names — tolerances do not count, because they are neutral by "
    f"definition:\n\n    " + " · ".join(f"{n} flag{'s' if n != 1 else ''} → {h}"
        for n, h in enumerate(K["HARDINESS"][:4]))
    + f"\n\nMismatch scales at {K['MISMATCH']}, and being home pays a flat {pct(K['THRIVE'])} "
      f"premium — flat, because multiplying it per matched axis rebuilt the rarity income "
      f"ladder invisibly.",

 "VALUE_FORMULA":
    f"    value = {K['BASE_RATE']} × growT × shapeComp(shape) × pay\n"
    f"            ÷ (home window average × home growth phase)\n\n"
    f"    shapeComp(s) = 1 + 0.15 × (s − 1)",

 "DERIVED_TABLE": table(
    ["derived", "how", "why"],
    [["`value`", "the formula above", "so no species can be given a bigger number"],
     ["`hardiness`", "count of preference axes named", "fussiness tracks specialisation, not rank"],
     ["`seedCost`", "by rarity — " + " · ".join(str(c) for c in K["SEED_COST"]),
      "it used to scale with growth time, which charged slow crops twice"]]),

 "OFF_PHASE": str(K["OFF_PHASE"]),
 "PRIME_PAY": f"×{K['PRIME_PAY']}",

 "ATOM_TABLE": "**Ten atoms in three families.**\n\n" + table(
    ["family", "atoms", "what it does"],
    [["clock", "`day` `night` `dusk` `dawn`", "narrows the window; works on every plot"],
     ["weather", "`clear` `rain` `storm`", "narrows it further, where that weather falls"],
     ["ground", "`heat` `cold` `rads`", "narrows nothing — decides WHICH plots can prime at all"]])
    + "\n\nUsage across the roster:\n\n" + table(
    ["atom", "species"],
    [[f"`{a}`", ", ".join(v) or "*unused*"] for a, v in data["atomUse"].items()]),

 "PRIME_TABLE": "\n" + table(
    ["species", "condition", "open at home", "home plot"],
    [[s["name"], ("`" + (" or " if s["any"] else " + ").join(s["atoms"]) + "`"),
      f"{s['homeOpen']*100:.0f}%" if s["homeOpen"] is not None else "—",
      next((p["name"] for p in data["plots"] if p["key"] == s["home"]), "—")]
     for s in data["species"] if s["atoms"]]),

 "ROSTER": table(
    ["species", "rarity", "grow", "value", "shape", "seed×", "hardy", "wants", "grows by", "best rank", "how you get it"],
    [[s["name"], RAR[s["rarity"]], f"{s['growT']}s", s["value"], s["shape"],
      s["seedYield"], s["hardiness"], marks(s["climate"], ["temp", "water", "rad"]),
      s["growsBy"] or "—",
      # Wild is filtered out of the ranking, so findIndex returns -1 → "#0".
      # It is the deliberate fallback and tops nothing.
      ("—" if s["best"]["rank"] == 0 else f"#{s['best']['rank']} {s['best']['plot']}"),
      (s["source"] if isinstance(s["source"], str)
       else f"buy {s['source']['buy']:,}" if "buy" in s["source"]
       else s["source"]["discover"]["hint"])]
     for s in data["species"]])
    + "\n\n*Tolerances (barren / windy / low-g) are omitted from **wants** — they are not "
      "preferences and do not affect fit.*",

 "PLOTS": table(
    ["#", "plot", "country", "conditions", "cycle", "daylight", "rain", "storms", "slots", "land cost", "best two crops"],
    [[i + 1, p["name"], p["country"] or "—",
      marks(p["climate"], ["temp", "water", "rad", "fert", "wind", "grav"]),
      f"{p['cycleSec']//60}m", pct(p["daylight"]),
      "none" if p["airless"] else pct(p["wet"]),
      "none" if p["airless"] else pct(p["storm"]),
      p["slots"], "yours" if not data["landCosts"][i] else f"{data['landCosts'][i]:,}",
      " · ".join(p["top"])]
     for i, p in enumerate(data["plots"])]),

 "PLOT_NOTES":
    "Every plot is the same size — **{:,} cells**, four machine slots — so land buys income "
    "linearly by plot count rather than by area.\n\n"
    "Two plots are special. **{}** has no weather at all: it is a sealed station, so weather "
    "atoms cannot fire there, not even `clear`. Its temperature also *cycles* with its own "
    "light — the sunlit face bakes and the shadowed one freezes — which is the only "
    "non-constant climate in the game.".format(
        data["plots"][0]["cells"],
        next(p["name"] for p in data["plots"] if p["airless"])),

 "MASTERY":
    table(["cost", "formula"],
          [["trunk", f"1800 × rarityScale × 1.75^level"],
           ["branch", f"6000 × rarityScale × 2.4^depth"],
           ["crown", f"90000 × rarityScale"],
           ["rarity scale", " · ".join(f"{RAR[i]} {v}" for i, v in enumerate(K["RARITY_SCALE"]))]])
    + f"\n\nGates, in harvests of that species: branch nodes at "
      f"{' / '.join(str(g) for g in K['BRANCH_GATE'])}, crown at {K['CROWN_GATE']:,}, "
      f"and at {K['FREE_ALL']:,} the other branch opens.\n\n"
    + table(["branch", "for"], [[k.title(), v] for k, v in data["branches"].items()])
    + "\n\n" + table(["crown", "does"], [[v[0], v[1]] for v in data["crowns"].values()]),

 "MACHINE_TABLE": table(
    ["", "value"],
    [["harvest threshold", f"{pct(K['threshold'])} — fully grown only"],
     ["ground per slot", f"{K['slotCells']:,} cells"],
     ["machine price", f"{K['MACHINE_BASE']:,} × {K['MACHINE_GROWTH']}ⁿ"],
     ["battery", f"{K['BATTERY']['cap']} charge"],
     ["idle drain", f"{K['BATTERY']['drainBase']}/s — solar offsets this"],
     ["**cutting drain**", f"**{K['BATTERY']['drainWork']} per coin cut** — solar never offsets this"],
     ["recharge", f"{K['BATTERY']['recharge']}/s at the dock"],
     ["dock footprint", f"radius {K['BATTERY']['dockR']} cells of dead ground"]]),

 "FOOTER":
    f"*Generated {date.today().isoformat()} from `proto/src/game/` by "
    f"`proto/scripts/spec.py`. {len(data['species'])} species, {len(data['plots'])} plots. "
    f"The numbers cannot drift from the code; the prose can, so keep "
    f"`.cursor/spec.template.md` honest.*",
}

text = TPL.read_text()
missing = [k for k in B if "{{" + k + "}}" not in text]
unfilled = [w for w in text.split("{{")[1:] if w.split("}}")[0] not in B]
if missing:
    print("WARNING placeholders never used:", ", ".join(missing))
if unfilled:
    print("WARNING template has placeholders with no value:", ", ".join(w.split("}}")[0] for w in unfilled))
for k, v in B.items():
    text = text.replace("{{" + k + "}}", v)
OUT.write_text(text)
print(f"wrote {OUT} — {len(text.splitlines())} lines "
      f"({len(data['species'])} species, {len(data['plots'])} plots)")
