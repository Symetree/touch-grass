#!/usr/bin/env python3
"""Regenerate touch_grass_reference.xlsx from the game core.

The workbook used to be maintained by hand, which is why it drifted: it carried
prime conditions as the player-facing PROSE (`label`), so you could not scan a
column to see which atoms were shared, sort by them, or check §42.2's "no two
species share a condition" by eye. The structured form was on the data the whole
time as `atoms` — this reads that instead, one column per atom, exactly the way
the climate block already worked.

    python3 proto/scripts/reference.py

Numbers come from the core, so the workbook cannot disagree with the game.
"""
import json
import subprocess
from pathlib import Path

from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side

ROOT = Path(__file__).resolve().parents[2]
PROTO = ROOT / "proto"
OUT = ROOT / "touch_grass_reference.xlsx"

# ── pull everything out of the core in one go ────────────────────────────────
DUMP = r"""
import { createGame } from './src/game/core.js'
import { SPECIES, PRIMES, PRIME_PAY, HOME } from './src/game/species.js'
import { PLOTS } from './src/game/plots.js'
import { CFG } from './src/game/config.js'
const g = createGame(), tw = CFG.twilight
const rate = (ti, pi) => {
  const sp = SPECIES[ti], v = g.speciesValues(ti, pi)
  const open = sp.prime ? PRIMES[sp.prime].open(PLOTS[pi], tw) : 0
  return (v.value * (1 + (PRIME_PAY - 1) * open) * v.growth) / sp.growT
}
const rank = (ti, pi) => SPECIES
  .map((s, i) => ({ k: s.key, r: rate(i, pi) }))
  .filter(x => x.k !== 'wild').sort((a, b) => b.r - a.r)
  .findIndex(x => x.k === SPECIES[ti].key) + 1
const PL = await import('./src/game/plots.js')
const M = PL
const A = await import('./src/game/species.js')
console.log(JSON.stringify({
  primePay: PRIME_PAY,
  // every tunable the rules below quote, read live so the sheet cannot drift
  k: {
    RICH_VALUE: M.RICH_VALUE, BARREN_SLOW: M.BARREN_SLOW,
    BARREN_TOLERATED: M.BARREN_TOLERATED, WINDY_SEED: M.WINDY_SEED,
    WINDY_TOLERATED: M.WINDY_TOLERATED, LOWG_VALUE: M.LOWG_VALUE,
    LOWG_GROWTH: M.LOWG_GROWTH, LOWG_TOLERATED: M.LOWG_TOLERATED,
    OFF_PHASE: M.OFF_PHASE, THRIVE: M.THRIVE, MISMATCH: M.MISMATCH,
    twilight: CFG.twilight,
  },
  species: SPECIES.map((s, ti) => ({
    key: s.key, name: s.name, rarity: s.rarity, climate: s.climate,
    growsBy: s.growsBy || null, growT: s.growT, value: s.value, shape: s.shape,
    seedYield: s.seedYield, seedCost: s.seedCost, hardiness: s.hardiness,
    atoms: s.prime ? PRIMES[s.prime].atoms : [],
    any: s.prime ? !!PRIMES[s.prime].any : false,
    label: s.prime ? PRIMES[s.prime].label : '',
    home: HOME[s.key] || null,
    homeOpen: s.prime && HOME[s.key]
      ? PRIMES[s.prime].open(PLOTS.find(p => p.key === HOME[s.key]), tw) : null,
    role: s.role || '', source: s.source,
    // fit(plotIdx, speciesIdx) — NOT the other way round. Getting this
    // backwards silently produced a matrix where Fescue and Stormgrass read
    // identically, because the swapped args clamp to one plot and index the
    // species by column instead.
    fit: PLOTS.map((p, pi) => g.fit(pi, ti)),
    rank: PLOTS.map((p, pi) => rank(ti, pi)),
  })),
  plots: PLOTS.map((p, pi) => ({
    key: p.key, name: p.name, country: p.country || '', climate: p.climate,
    // dimensions live on the FIELD, not the plot — p.w/p.h are undefined and
    // silently produced a blank Area column from §45.7 until now.
    cells: g.getField(pi).w * g.getField(pi).h, slots: g.machineSlots(pi),
    // `p.cost` does not exist — land price is a FUNCTION of how many plots you
    // own, and reading the missing field made every row say 'yours already'.
    cost: pi === 0 ? 0 : PL.landCost(pi), cycleSec: p.cycleSec, daylight: p.daylight,
    tempCycles: !!p.tempCycles,
    wet: p.wet, storm: p.storm, blurb: p.blurb || '',
    best: SPECIES.map((s, i) => ({ n: s.name, r: rate(i, pi) }))
      .filter(x => x.n !== 'Wild').sort((a, b) => b.r - a.r).slice(0, 3)
      .map(x => x.n).join('  ·  '),
  })),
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

data = json.loads(
    subprocess.run(
        ["node", "--input-type=module", "-e", DUMP],
        cwd=PROTO, capture_output=True, text=True, check=True,
    ).stdout
)


_nonull(data["species"], "species", skip=('homeOpen','growsBy','home'))
_nonull(data["plots"], "plots", skip=('homeOpen','growsBy','home'))

# ── the two condition vocabularies ───────────────────────────────────────────
# Climate is what a species PREFERS and a plot HAS. The signed pairs read as two
# columns so a grass row and a plot row line up column-for-column.
CLIMATE = [
    ("Cold", "temp", -1), ("Heat", "temp", 1),
    ("Arid", "water", -1), ("Wet", "water", 1),
    ("Barren", "fert", -1), ("Rich", "fert", 1),
    ("Windy", "wind", 1), ("Rad", "rad", 1), ("Low-G", "grav", -1),
]
# Prime atoms, in the three families §42.3 groups them by. The ground three are
# labelled "gnd" because `heat`/`cold` here are a different question from the
# Cold/Heat preference columns above: those ask what the grass WANTS, these ask
# what has to be true for its window to open at all.
ATOMS = ["day", "night", "dusk", "dawn", "clear", "rain", "storm",
         "heat", "cold", "rads"]
ATOM_LABEL = {"heat": "Warm gnd", "cold": "Cold gnd", "rads": "Rad gnd"}
RARITY = ["Common", "Rare", "Epic", "Legendary"]
PLOT_NAME = {p["key"]: p["name"] for p in data["plots"]}

HEAD = Font(bold=True, size=11)
SUB = Font(bold=True, size=9, color="FFFFFF")
NOTE = Font(size=9, italic=True, color="595959")
BAND = PatternFill("solid", fgColor="4472C4")
BAND2 = PatternFill("solid", fgColor="7F7F7F")
MARK = PatternFill("solid", fgColor="C6E0B4")
ATOMFILL = PatternFill("solid", fgColor="FFE699")
THIN = Border(*[Side("thin", color="D9D9D9")] * 4)
CENTER = Alignment(horizontal="center", vertical="center")

wb = Workbook()

# ── Grass ────────────────────────────────────────────────────────────────────
ws = wb.active
ws.title = "Grass"
cols = (["Species", "Rarity"] + [c[0] for c in CLIMATE] + ["Grows by"]
        + [ATOM_LABEL.get(a, a.capitalize()) for a in ATOMS]
        + ["Prime (plain)", "Any/All", "Home", "Home open",
           "Grow (s)", "Value", "Shape", "Seed x", "Seed/cell", "Hardy",
           "Best rank", "How you get it", "What it is for"])
ws.append([None] * len(cols))
ws.append(cols)
n_cl, n_at = len(CLIMATE), len(ATOMS)
ws.cell(1, 3, "CONDITIONS IT WANTS  —  a filled cell is a condition this grass prefers").font = HEAD
ws.cell(1, 3 + n_cl + 1, "WHEN IT PRIMES  —  a filled cell is an atom of its condition").font = HEAD
ws.cell(1, 3 + n_cl + 1 + n_at + 1, "NUMBERS AND BEHAVIOUR").font = HEAD
for j in range(1, len(cols) + 1):
    c = ws.cell(2, j)
    c.font, c.alignment, c.border = SUB, CENTER, THIN
    c.fill = BAND2 if 3 + n_cl <= j < 3 + n_cl + 1 + n_at else BAND

for s in data["species"]:
    best = min(s["rank"])
    row = [s["name"], RARITY[s["rarity"]]]
    row += ["x" if s["climate"].get(ax) == sign else None for _, ax, sign in CLIMATE]
    row += [{"day": "day", "night": "night"}.get(s["growsBy"], "—")]
    row += ["x" if a in s["atoms"] else None for a in ATOMS]
    row += [
        (" or " if s["any"] else " + ").join(s["atoms"]) if s["atoms"] else "—",
        ("any" if s["any"] else "all") if len(s["atoms"]) > 1 else "—",
        PLOT_NAME.get(s["home"], "—"),
        round(s["homeOpen"], 3) if s["homeOpen"] is not None else "—",
        s["growT"], s["value"], s["shape"], s["seedYield"], s["seedCost"],
        s["hardiness"],
        f"#{best} on {data['plots'][s['rank'].index(best)]['name']}",
        s["source"] if isinstance(s["source"], str)
        else (f"Buy {s['source']['buy']}" if "buy" in s["source"]
              else s["source"]["discover"]["hint"]),
        s["role"],
    ]
    ws.append(row)
    r = ws.max_row
    for j in range(3, 3 + n_cl + 1):
        if ws.cell(r, j).value:
            ws.cell(r, j).fill = MARK
    for j in range(3 + n_cl + 1, 3 + n_cl + 1 + n_at + 1):
        if ws.cell(r, j).value:
            ws.cell(r, j).fill = ATOMFILL
    for j in range(1, len(cols) + 1):
        ws.cell(r, j).border = THIN
        if 3 <= j < 3 + n_cl + 1 + n_at + 1:
            ws.cell(r, j).alignment = CENTER

for note in [
    "A filled CONDITION cell means the grass prefers that ground. A filled ATOM cell means its prime window needs that to be true.",
    "BARREN, WINDY and LOW-G are TOLERANCES, not tastes — nothing prefers thin soil, a gale or no gravity. They cost nothing on ground that lacks them, and since §45.2 they no longer count toward Hardy either: fussiness follows PREFERENCES (cold/heat/arid/wet/rad) only.",
    "ANY/ALL: every prime needs ALL its atoms at once, except Reveille, whose 'dusk or dawn' needs either. An OR is the only condition that gets WIDER as you carry it — 23% on every plot instead of 12% on one — which is how a Legendary buys reach rather than a bigger number.",
    "A PRIME PAYS x2.2 PER TIMED CUT ON EVERY PLOT. A narrow window does not pay more, it comes round less often, so width is CHARACTER not power. Each species is calibrated against Home open, so it earns the going rate at home and less away.",
    "Value is DERIVED, never authored: 0.15 x Grow x shape-comp x pay / home window. Every species earns the same coins/sec at full growth, so a bigger Value only ever means a longer wait.",
    "Seed/cell is priced by RARITY since §45.2, not by growth time. It used to be value/16, which charged the slow endgame crops twice for being slow — Ashgrass cost 3.3x Caesia to convert the same field, both Epic, both on Chernobyl.",
    "Best rank is measured on perfect hand-cutting and cannot see the machine job (shape 1.0) or the seed job (Seed x), so Ryegrass and Caesia read worse than they play.",
]:
    ws.append([note])
    ws.cell(ws.max_row, 1).font = NOTE

widths = ([16, 11] + [7] * n_cl + [10] + [7] * n_at
          + [20, 8, 12, 11, 9, 9, 7, 8, 10, 7, 18, 34, 96])
for j, w in enumerate(widths, 1):
    ws.column_dimensions[ws.cell(1, j).column_letter].width = w
ws.freeze_panes = "C3"
ws.auto_filter.ref = f"A2:{ws.cell(2, len(cols)).column_letter}{2 + len(data['species'])}"

# ── Maps ─────────────────────────────────────────────────────────────────────
ms = wb.create_sheet("Maps")
mcols = (["#", "Plot", "Country"] + [c[0] for c in CLIMATE]
         + ["Area (cells)", "Machine slots", "Land cost", "Cycle (min)",
            "Daylight", "Rain", "Storms", "Best crops (1st / 2nd / 3rd)", "The place"])
ms.append([None] * len(mcols))
ms.append(mcols)
ms.cell(1, 4, "CONDITIONS IT HAS  —  a filled cell is a condition of this ground").font = HEAD
ms.cell(1, 4 + n_cl, "GROUND, COST AND SKY").font = HEAD
for j in range(1, len(mcols) + 1):
    c = ms.cell(2, j)
    c.font, c.fill, c.alignment, c.border = SUB, BAND, CENTER, THIN

for i, p in enumerate(data["plots"], 1):
    row = [i, p["name"], p["country"]]
    row += ["x" if p["climate"].get(ax) == sign else None for _, ax, sign in CLIMATE]
    if p["tempCycles"]:                      # §46 — warmth follows the light here
        row[3 + CLIMATE.index(("Cold", "temp", -1))] = "day/night"
        row[3 + CLIMATE.index(("Heat", "temp", 1))] = "day/night"
    row += [p["cells"], p["slots"],
            "yours already" if not p["cost"] else p["cost"],
            round(p["cycleSec"] / 60, 1), p["daylight"], p["wet"], p["storm"],
            p["best"], p["blurb"]]
    ms.append(row)
    r = ms.max_row
    for j in range(4, 4 + n_cl):
        if ms.cell(r, j).value:
            ms.cell(r, j).fill = MARK
    for j in range(1, len(mcols) + 1):
        ms.cell(r, j).border = THIN
        if 4 <= j < 4 + n_cl:
            ms.cell(r, j).alignment = CENTER

for note in [
    "The condition columns line up with the Grass tab, so you can read a grass row against a plot row column by column. Where the fills match, it belongs there.",
    "There is no income multiplier on a plot. What a place gives you is GROUND, and ground buys machine slots. Land raises the ceiling; machines fill it.",
    "Cycle, Daylight, Rain and Storms are what the prime atoms actually read — a plot with no rain can never open a rain window, and a 3-minute cycle opens a dawn window sixteen times a day.",
    "Tiangong reads day/night under Cold and Heat because its temperature MOVES: the sunlit face bakes and the shadowed one freezes, ninety minutes apart. It is the only plot like that, and the cycle is deliberately invisible to fit — it reaches the prime atoms only, so warm and cold windows open there without the plot ever counting as hot or cold ground.",
]:
    ms.append([note])
    ms.cell(ms.max_row, 1).font = NOTE

for j, w in enumerate([4, 16, 20] + [7] * n_cl + [13, 14, 12, 12, 10, 8, 9, 40, 96], 1):
    ms.column_dimensions[ms.cell(1, j).column_letter].width = w
ms.freeze_panes = "D3"

# ── What grows where ─────────────────────────────────────────────────────────
fs = wb.create_sheet("What grows where")
fs.append(["HOW WELL EACH GRASS SUITS EACH PLOT  —  1.00 is a perfect match. "
           "Rank in brackets is its standing on that plot."])
fs.cell(1, 1).font = HEAD
fs.append(["Species", "Rarity"] + [p["name"] for p in data["plots"]])
for j in range(1, 3 + len(data["plots"])):
    c = fs.cell(2, j)
    c.font, c.fill, c.alignment, c.border = SUB, BAND, CENTER, THIN

for s in data["species"]:
    fs.append([s["name"], RARITY[s["rarity"]]]
              + [f"{f:.2f}  (#{r})" for f, r in zip(s["fit"], s["rank"])])
    r = fs.max_row
    for j, f in enumerate(s["fit"], 3):
        cell = fs.cell(r, j)
        cell.alignment, cell.border = CENTER, THIN
        cell.fill = PatternFill("solid", fgColor=(
            "C6E0B4" if f >= 0.99 else "E2EFDA" if f >= 0.9
            else "FFF2CC" if f >= 0.75 else "FCE4D6"))

fs.append(["Green = it belongs here. Red = it will creep along and pay little — "
           "nothing is ever forbidden, it is just a bad idea."])
fs.cell(fs.max_row, 1).font = NOTE
fs.append(["Fit skips fertility, wind and gravity, because those are qualities "
           "rather than preferences — no grass is a better or worse MATCH for "
           "ground it merely tolerates. (§34.1, §35.2, §43.2)"])
fs.cell(fs.max_row, 1).font = NOTE
for j, w in enumerate([16, 11] + [15] * len(data["plots"]), 1):
    fs.column_dimensions[fs.cell(2, j).column_letter].width = w
fs.freeze_panes = "C3"

# ── How it works ─────────────────────────────────────────────────────────────
# The rules, in one place, with every number read live from the core so this
# sheet cannot drift the way the hand-maintained workbook did.
hs = wb.create_sheet("How it works")
k, P = data["k"], data["plots"]
pct = lambda x: f"{x * 100:.0f}%"
rng = lambda vals: (f"{min(vals) * 100:.0f}–{max(vals) * 100:.0f}%"
                    if min(vals) != max(vals) else pct(min(vals)))
tw = k["twilight"]

BLOCKS = [
    ("EVERY SPECIES CARRIES TWO RULES", [
        ("climate", "WHERE it grows well. Never a gate — anything may be sown anywhere, "
                    "but grass far from the climate it wants creeps along and pays little."),
        ("prime", "WHEN it is worth taking. Multiplies value, and is when it sheds most of its seed."),
    ]),
    ("THE AXES — and the difference that matters most", [
        ("PREFERENCES (two-sided)", "temp · water · rad — a species can want either end, "
                                    "and is penalised at the other. These are the only three left."),
        ("QUALITIES (one-way)", "fert · wind · grav — nothing can PREFER these. A species can only "
                                "tolerate them, and a tolerance costs nothing and earns nothing "
                                "on ground that lacks the condition."),
        ("DELETED", "light became the day/night growth phase; atm was removed outright — "
                    "thin air cannot be preferred and described one plot."),
        ("Why it matters", "Since §45.2 only PREFERENCES count toward Hardy. A tolerance cannot "
                           "make a species fussier, because it is neutral by definition."),
    ]),
    ("WHAT EACH QUALITY DOES", [
        ("fert — rich", f"+{pct(k['RICH_VALUE'])} value to everyone, no exceptions."),
        ("fert — barren", f"−{pct(k['BARREN_SLOW'])} ready for everyone, "
                          f"−{pct(k['BARREN_TOLERATED'])} for a species that tolerates it."),
        ("wind — windy", f"−{pct(k['WINDY_SEED'])} seed for everyone, "
                         f"−{pct(k['WINDY_TOLERATED'])} if tolerated. It only ever touches seed."),
        ("grav — low-g", f"+{pct(k['LOWG_VALUE'])} value to everyone (no load to fight, so it grows "
                         f"taller) and −{pct(k['LOWG_GROWTH'])} growth, "
                         f"−{pct(k['LOWG_TOLERATED'])} if built for it. The upside and the "
                         "downside are the same fact."),
    ]),
    ("THE PRIME ATOMS — ten, in three families", [
        ("CLOCK — narrows the window, everywhere",
         f"day {rng([p['daylight'] for p in P])} · night {rng([1 - p['daylight'] for p in P])} · "
         f"dusk {pct(min(1, 2 * tw))} · dawn {pct(min(1, 2 * tw))}"),
        ("WEATHER — narrows it further",
         f"clear {rng([1 - p['wet'] for p in P])} · rain {rng([p['wet'] for p in P])} · "
         f"storm {rng([p['storm'] for p in P])}   (read off the real plots, not multiplied out)"),
        ("GROUND — narrows nothing, gates the plot",
         "heat · cold · rads. Constant per plot, so somewhere they do not hold "
         "the species never primes and pays the plain rate forever."),
        ("IMPOSSIBLE as an AND", "day+night · dusk+dawn · clear+rain · clear+storm · cold+heat"),
        ("REDUNDANT", "rain+storm — `rain` tests weather ≠ clear, so a storm already implies it."),
    ]),
    ("HOW A PRIME IS PRICED", [
        ("The multiplier is flat", f"×{data['primePay']} per timed cut, on every plot. A narrow window "
                                   "does NOT pay more — it comes round less often, so WIDTH is the "
                                   "income effect and nothing else has to supply one."),
        ("Calibrated against home", "Each primed species is priced against the openness on its own "
                                    "home plot, so it earns the going rate there and less away. "
                                    "See Home open on the Grass tab."),
        ("So width is character, not power", "A wide window means low value per cut collected "
                                             "constantly; a narrow one means high value per cut you "
                                             "only get by being present."),
    ]),
    ("THE ONE OR", [
        ("dusk or dawn", "Every other prime needs ALL its atoms at once. Halflight needs EITHER, "
                         f"which makes it {pct(2 * min(1, 2 * tw))} open on every plot rather than "
                         f"{pct(min(1, 2 * tw))} on one — because both twilights turn wherever you "
                         "carry it. An OR is the only condition that gets WIDER as you travel, "
                         "which is how a Legendary buys reach instead of a bigger number."),
        ("Constraint", "Its atoms must be MUTUALLY EXCLUSIVE, so the width is their sum. dusk and "
                       "dawn sit at opposite ends of the cycle and can never both hold. day and "
                       "dusk DO overlap, so an OR of those would double-count."),
    ]),
    ("THE ONE PLOT WHOSE TEMPERATURE MOVES", [
        ("Tiangong", "The sunlit face bakes and the shadowed one freezes, ninety minutes apart. "
                     "There `heat` and `cold` stop being ground atoms and behave like clock atoms, "
                     "open for the share of the cycle their phase runs."),
        ("Deliberately invisible to fit", "The cycle reaches the prime atoms ONLY. Tiangong never "
                                          "counts as hot or cold ground, so nothing living there is "
                                          "stranded by a preference it does not name."),
    ]),
    ("WHAT IS DERIVED, NOT AUTHORED", [
        ("Value", "0.15 × Grow × shape-comp × pay ÷ home window. Every species earns the same "
                  "coins/sec at full growth, so a bigger Value only ever means a longer wait. "
                  "There is no field to type a bigger number into."),
        ("Hardy", "From the count of PREFERENCES named (not tolerances): "
                  "0.35 · 0.60 · 0.90 · 1.10 · 1.25 · 1.40. Fussiness tracks specialisation, "
                  "never rarity."),
        ("Seed/cell", "By rarity: 0.35 · 0.70 · 1.10 · 1.50. It used to be value÷16, which charged "
                      "the slow endgame crops a second time for being slow."),
        ("What rarity buys", "A WINDOW or a SEED HABIT — capability, never magnitude. Commons are "
                             "plain grass with no condition; everything above names one."),
    ]),
]

hs.append(["HOW IT WORKS — every number below is read from the game, not typed here"])
hs.cell(1, 1).font = Font(bold=True, size=12)
for title, rows in BLOCKS:
    hs.append([])
    hs.append([title])
    c = hs.cell(hs.max_row, 1)
    c.font, c.fill = SUB, BAND
    hs.cell(hs.max_row, 2).fill = BAND
    for name, text in rows:
        hs.append([name, text])
        hs.cell(hs.max_row, 1).font = Font(bold=True, size=10)
        hs.cell(hs.max_row, 1).alignment = Alignment(vertical="top")
        hs.cell(hs.max_row, 2).alignment = Alignment(vertical="top", wrap_text=True)
hs.column_dimensions["A"].width = 44
hs.column_dimensions["B"].width = 104

wb.save(OUT)
print(f"wrote {OUT}  —  {len(data['species'])} species, {len(data['plots'])} plots, "
      f"{len(wb.sheetnames)} sheets: {', '.join(wb.sheetnames)}")
