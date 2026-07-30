// ─── Mastery — the per-species tree (GDD §23, §27) ───────────────────────────
//
// This is where surplus seed goes. Seed had exactly one job — converting ground,
// one seed per cell — so it was a bottleneck before a field was planted and dead
// weight after. This gives it a second job that never runs out.
//
// TWO CURRENCIES, and the pairing is the whole structure:
//   · seed of that species  — spends on nodes. Buyable, so money can rush it.
//   · harvests of that species — gates the tiers. Cannot be bought at any price.
// Money buys breadth. Time buys depth.
//
// SHAPE OF THE TREE:
//   trunk    three generic bumps, the same for every species. Deliberately dull
//            — the skill-tree research is blunt that a tree made ONLY of these
//            is the failure mode, but as a cheap base under something
//            characterful they are exactly right.
//   branches two per species, drawn from a shared pool of archetypes. Sorted by
//            HOW YOU PLAY rather than by power, so picking one is choosing a
//            rhythm, not a build. Going deep in one locks the other until late.
//   crown    one per species, authored. Where the character lives.

export const TRUNK = [
  { id: 'vigour',  name: 'Vigour',  desc: 'Comes on faster.',        max: 5, eff: l => `×${(1 + l * 0.06).toFixed(2)} growth` },
  { id: 'body',    name: 'Body',    desc: 'Worth more once grown.',  max: 5, eff: l => `+${l * 7}% value` },
  { id: 'setting', name: 'Setting', desc: 'Sheds more seed.',        max: 5, eff: l => `+${l * 12}% seed` },
]

// Each branch is three nodes deep. Node 1 is open to everyone; nodes 2 and 3
// need the branch chosen, and each needs harvests behind it.
export const BRANCHES = {
  quickhand: {
    name: 'Quick Hand', blurb: 'For grass you lap yourself.',
    nodes: [
      { id: 'brisk',   name: 'Brisk',    desc: 'Grows faster still.',                    eff: () => '×1.15 growth' },
      { id: 'lenient', name: 'Lenient',  desc: 'Cutting it early costs much less.',      eff: () => 'shape → 1' },
      { id: 'aftercut',name: 'Aftercut', desc: 'Regrows from part-grown, not from bare.',eff: () => 'next lap 30% shorter' },
    ],
  },
  standing: {
    name: 'Standing', blurb: 'For grass you leave to stand.',
    nodes: [
      { id: 'heavy',   name: 'Heavy',    desc: 'Worth considerably more per patch.',     eff: () => '+25% value' },
      { id: 'keeping', name: 'Keeping',  desc: 'Keeps creeping up after it is grown.',   eff: () => '+20% ceiling' },
      { id: 'weather', name: 'Weathered',desc: 'Minds a hostile climate far less.',      eff: () => 'hardiness ×0.6' },
    ],
  },
  seedsmith: {
    name: 'Seedsmith', blurb: 'For grass you grow to spread.',
    nodes: [
      { id: 'prolific',name: 'Prolific', desc: 'Sheds a great deal more seed.',          eff: () => '×1.6 seed' },
      { id: 'anytime', name: 'Anytime',  desc: 'Sheds freely outside its prime too.',    eff: () => 'off-prime seed ×4' },
      { id: 'broadcast',name:'Broadcast',desc: 'One seed covers three cells when sown.', eff: () => '3 cells per seed' },
    ],
  },
  hardy: {
    name: 'Hardy', blurb: 'For grass you want to travel.',
    nodes: [
      { id: 'rooted',  name: 'Rooted',   desc: 'Suffers far less off its own climate.',  eff: () => 'hardiness ×0.7' },
      { id: 'thrifty', name: 'Thrifty',  desc: 'Grows on regardless of the ground.',     eff: () => 'misfit ×0.6' },
      { id: 'settled', name: 'Settled',  desc: 'Treats any ground as half its own.',     eff: () => 'hardiness ×0.5' },
    ],
  },
}

// The crown is authored per species. These are the effect kinds it can take —
// each does something no amount of trunk levels could.
export const CROWNS = {
  spread:    { name: 'Volunteer',  desc: 'Grown patches quietly seed the bare ground beside them.' },
  universal: { name: 'Openhanded', desc: 'Sheds seed for every species sharing the plot, not just itself.' },
  steadfast: { name: 'Steadfast',  desc: 'Pays the same rate whenever it is cut. Nothing is ever wasted.' },
  native:    { name: 'Native',     desc: 'On ground that suits it, worth half again as much.' },
  windfall:  { name: 'Windfall',   desc: 'Its prime pays half again as much on top.' },
  endless:   { name: 'Endless',    desc: 'Never stops gaining value, long after it is grown.' },
}

// species key → [branch, branch], crown
export const MASTERY = {
  wild:       { branches: ['hardy', 'seedsmith'],  crown: 'spread' },
  fescue:     { branches: ['quickhand', 'hardy'],  crown: 'steadfast' },
  timothy:    { branches: ['seedsmith', 'hardy'],  crown: 'universal' },
  rye:        { branches: ['hardy', 'quickhand'],  crown: 'native' },
  bent:       { branches: ['quickhand', 'standing'], crown: 'steadfast' },
  clover:     { branches: ['seedsmith', 'hardy'],  crown: 'spread' },
  sunwheat:   { branches: ['standing', 'quickhand'], crown: 'windfall' },
  moonfescue: { branches: ['quickhand', 'standing'], crown: 'windfall' },
  rainreed:   { branches: ['standing', 'seedsmith'], crown: 'native' },
  duskthorn:  { branches: ['standing', 'quickhand'], crown: 'windfall' },
  barley:     { branches: ['standing', 'hardy'],   crown: 'native' },
  hushgrass:  { branches: ['seedsmith', 'standing'], crown: 'windfall' },
  marram:     { branches: ['quickhand', 'seedsmith'], crown: 'spread' },
  stormgrass: { branches: ['standing', 'quickhand'], crown: 'windfall' },
  rimegrass:  { branches: ['quickhand', 'standing'], crown: 'native' },
  dustbloom:  { branches: ['standing', 'seedsmith'], crown: 'windfall' },
  bamboo:     { branches: ['standing', 'hardy'],   crown: 'endless' },
  cleargrass: { branches: ['seedsmith', 'standing'], crown: 'universal' },
  ironroot:   { branches: ['quickhand', 'hardy'],  crown: 'steadfast' },
  pampas:     { branches: ['standing', 'seedsmith'], crown: 'endless' },
  sedge:      { branches: ['quickhand', 'seedsmith'], crown: 'steadfast' },
  tussock:    { branches: ['standing', 'hardy'],   crown: 'endless' },
  ashgrass:   { branches: ['standing', 'hardy'],   crown: 'endless' },
  caesia:     { branches: ['quickhand', 'standing'], crown: 'native' },
  nullgrass:  { branches: ['hardy', 'standing'],   crown: 'native' },
  pioneer:    { branches: ['quickhand', 'seedsmith'], crown: 'spread' },
  aftergrass: { branches: ['standing', 'hardy'],   crown: 'endless' },
}

// ─── What it costs ───────────────────────────────────────────────────────────
// Seed, of that species, scaled by its rarity so a Legendary tree is a project.
const RARITY_SCALE = [1, 2.2, 4.5, 9]
export const trunkCost  = (sp, level) => Math.round(1800 * RARITY_SCALE[sp.rarity] * Math.pow(1.75, level))
export const branchCost = (sp, depth) => Math.round(6000 * RARITY_SCALE[sp.rarity] * Math.pow(2.4, depth))
export const crownCost  = (sp) => Math.round(90000 * RARITY_SCALE[sp.rarity])

// ─── What it takes ───────────────────────────────────────────────────────────
// Harvests of that species. This is the half that cannot be bought, and it is
// what makes the tree mastery rather than shopping.
export const BRANCH_GATE = [0, 250, 900]     // harvests needed for node 1, 2, 3
export const CROWN_GATE = 2500
// Late on, the discipline relaxes and the other branch opens up (§23.1).
export const FREE_ALL_GATE = 6000
