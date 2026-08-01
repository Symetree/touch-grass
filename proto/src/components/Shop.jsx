import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Card } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Slider } from '@/components/ui/slider'
import { ScrollArea } from '@/components/ui/scroll-area'

import { UPGRADES, SPECIES, RARITIES, AXES, discoverable } from '@/game/config'
import { fmt } from '@/lib/fmt'
import { Coins, Tractor, Flower2 } from 'lucide-react'

const dur = (s) => (s >= 60 ? `${Math.round(s / 60)}m` : `${Math.round(s)}s`)
const coin = (v) => (v >= 100 ? String(Math.round(v)) : v >= 10 ? v.toFixed(1) : v.toFixed(2))

// There is no "grows on" list any more — a species is described by the climate
// it wants, and may be sown anywhere at all. (§21.5)
const WANTS = (sp) => {
  const parts = []
  for (const k in sp.climate || {}) {
    const v = sp.climate[k]
    if (Math.abs(v) < 0.15) continue
    const ax = AXES[k]
    parts.push(`${Math.abs(v) > 0.6 ? 'strongly ' : ''}${(v < 0 ? ax.neg : ax.pos).toLowerCase()}`)
  }
  return parts.length ? `wants ${parts.join(', ')}` : ''
}

function Item({ name, desc, price, affordable, level, onBuy, swatch }) {
  return (
    <Card onClick={affordable ? onBuy : undefined}
      className={['gap-0 p-3 transition', affordable ? 'cursor-pointer hover:bg-accent/60' : 'cursor-not-allowed opacity-40'].join(' ')}>
      <div className="mb-1 flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold">
          {swatch && <span className="size-2.5 rounded-full ring-1 ring-inset ring-white/15" style={{ background: swatch }} />}
          {name}
        </div>
        {level && <span className="shrink-0 text-[10px] opacity-50">{level}</span>}
      </div>
      <div className="mb-2 text-xs leading-relaxed text-muted-foreground">{desc}</div>
      <div className="flex items-center gap-1 text-xs text-amber-300">
        {price !== 'MAX' && price !== 'found, not bought' && <Coins className="size-3" />}{price}
      </div>
    </Card>
  )
}

export function Shop({ open, onOpenChange, snap, actions }) {
  const grid = 'grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3'
  const ups = (axis) => UPGRADES.filter((u) => u.axis === axis).map((u) => {
    const l = snap.up[u.id] ?? 0, maxed = l >= u.max, c = snap.costs.up[u.id]
    return <Item key={u.id} name={u.name} level={`lv ${l}/${u.max}`}
      desc={<>{u.desc}<br /><b className="text-foreground/80">{u.eff(l)}</b></>}
      price={maxed ? 'MAX' : fmt(c)} affordable={!maxed && snap.coins >= c}
      onBuy={() => actions.buyUpgrade(u.id)} />
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[88vh] gap-0 sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-3">
            Shop
            <Badge variant="secondary" className="gap-1"><Coins className="size-3 text-amber-300" />{fmt(snap.coins)}</Badge>
          </DialogTitle>
          <DialogDescription>Press E or Esc to close.</DialogDescription>
        </DialogHeader>

        <Tabs defaultValue="plot" className="mt-2">
          <TabsList>
            <TabsTrigger value="plot">This plot</TabsTrigger>
            <TabsTrigger value="seed">Seed</TabsTrigger>
            <TabsTrigger value="hands">Hands</TabsTrigger>
            <TabsTrigger value="grass">Grass</TabsTrigger>
            <TabsTrigger value="machines">Machines</TabsTrigger>
          </TabsList>

          <ScrollArea className="h-[54vh] pr-3">
            {/* ── the plot itself: what the ground is like, and what is next */}
            <TabsContent value="plot" className="mt-3">
              <div className="mb-3">
                <div className="flex items-baseline gap-2">
                  <span className="text-sm font-semibold">{snap.plot.name}</span>
                  {snap.plot.country && (
                    <span className="text-[10px] uppercase tracking-widest text-muted-foreground">{snap.plot.country}</span>
                  )}
                </div>
                <p className="mt-0.5 text-xs italic text-muted-foreground">{snap.plot.blurb}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {fmt(snap.cells)} cells of ground · a {Math.round(snap.cond.daylight * 100)}% daylight cycle.
                </p>
              </div>
              {snap.climate.length === 0 && (
                <p className="text-xs text-muted-foreground">Temperate in every respect. Anything will do well enough here.</p>
              )}
              {snap.climate.length > 0 && (
                <p className="-mt-1 text-[11px] text-muted-foreground">
                  This is simply what the ground is like, and it will not change. Bring grass that suits it.
                </p>
              )}
              <div className={grid}>
                {snap.climate.map((c) => (
                  <Card key={c.key} className="gap-0 p-3">
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold">{c.name}</span>
                      <span className="text-[10px] text-lime-300/80">{c.label}</span>
                    </div>
                    {/* signed meter: −1 … 0 … +1, temperate marked */}
                    <div className="relative mb-1 h-1.5 rounded-sm bg-muted/40">
                      <div className="absolute inset-y-0 left-1/2 w-px bg-foreground/40" />
                      <div className="absolute inset-y-0 rounded-sm bg-lime-300/70"
                        style={{ left: `${50 + Math.min(0, c.now) * 50}%`, width: `${Math.abs(c.now) * 50}%` }} />
                    </div>
                    <p className="flex justify-between text-[10px] text-muted-foreground">
                      <span>{c.neg}</span><span>{c.pos}</span>
                    </p>
                  </Card>
                ))}
              </div>
              {snap.nextPlot && (
                <Card className="mt-3 gap-0 p-3">
                  <div className="mb-1 text-sm font-semibold">Next: {snap.nextPlot.name}</div>
                  <p className="mb-2 text-xs italic text-muted-foreground">{snap.nextPlot.blurb}</p>
                  <div className="text-xs text-amber-300">
                    <Coins className="mr-1 inline size-3" />{fmt(snap.costs.land)} — scroll down and click to buy
                  </div>
                </Card>
              )}
            </TabsContent>

            <TabsContent value="seed" className="mt-3">
              <p className="mb-3 text-xs text-muted-foreground">
                Two steps, not one. A species has to be <b className="text-foreground/80">acquired</b> first —
                bought outright, or discovered by doing the thing it rewards. After that its
                <b className="text-foreground/80"> seed is always on sale</b>, at a price that climbs steeply with rarity.
                Growing your own is far cheaper, which is why prime windows matter: a species sheds most of its
                seed while in its prime, and only once fully grown. Time or money, same input.
              </p>
              <div className={grid}>
                {SPECIES.map((sp, i) => {
                  if (i === 0) return null
                  const r = snap.rates[i], owned = snap.unlocked[i], disc = snap.discovery[i]
                  const cost = snap.costs.species[i]
                  const desc = (
                    <>
                      <div className="mb-1 flex items-center gap-1.5">
                        <span className="text-[10px] uppercase tracking-wider" style={{ color: RARITIES[sp.rarity].css }}>
                          {RARITIES[sp.rarity].name}
                        </span>
                        {r.primeLabel && (
                          <span className="flex items-center gap-0.5 text-[10px] text-lime-300/70">
                            <Flower2 className="size-2.5" />{r.primeLabel}
                          </span>
                        )}
                      </div>
                      <div className="mb-1 italic opacity-70">{sp.blurb}</div>
                      <div className="mb-1.5 leading-snug">{sp.role}</div>
                      <div className="text-[11px] opacity-70">
                        {WANTS(sp) || 'no strong preference — grows tolerably anywhere'}
                      </div>
                      {owned && (
                        <div className="mt-1 space-y-0.5 text-[11px]">
                          <div className="flex justify-between"><span>grown</span>
                            <span className="text-foreground/80">{dur(r.growSec)} · sells {coin(r.sell)}</span></div>
                          <div className="flex justify-between"><span>seed held</span>
                            <span className="text-foreground/80">{snap.seeds[i]}</span></div>
                        </div>
                      )}
                      {!owned && disc && <span className="text-lime-300/80">{disc.hint}<br />{disc.have} / {disc.need}</span>}
                    </>
                  )
                  if (owned) {
                    const lot = sp.rarity >= 3 ? 50 : sp.rarity >= 2 ? 100 : 200
                    return <Item key={sp.key} name={`${sp.name} seed`} desc={desc} swatch={RARITIES[sp.rarity].css}
                      price={`${fmt(sp.seedCost * lot)} / ${lot}`} affordable={snap.coins >= sp.seedCost * lot}
                      level="acquired" onBuy={() => actions.buySeed(i, lot)} />
                  }
                  if (discoverable(sp)) {
                    return <Item key={sp.key} name={sp.name} desc={desc} swatch={null}
                      price="discover it, then its seed is on sale" affordable={false} level="not yet found" />
                  }
                  return <Item key={sp.key} name={`Acquire ${sp.name}`} desc={desc} swatch={RARITIES[sp.rarity].css}
                    price={`${fmt(cost)} to acquire`} affordable={snap.coins >= cost} level="not owned" onBuy={() => actions.buySpecies(i)} />
                })}
              </div>
            </TabsContent>

            <TabsContent value="hands" className="mt-3">
              <p className="mb-3 text-xs text-muted-foreground">
                Ground covered per pass. Cut <em>speed</em> is deliberately not for sale — how fast you drag is yours.
              </p>
              <div className={grid}>{ups('A')}</div>
            </TabsContent>

            <TabsContent value="grass" className="mt-3">
              <p className="mb-3 text-xs text-muted-foreground">What a patch is worth, and how fast it gets there. Applies everywhere.</p>
              <div className={grid}>{ups('B')}</div>
            </TabsContent>

            <TabsContent value="machines" className="mt-3">
              <p className="mb-3 text-xs text-muted-foreground">
                Machines cut only — the ground replants itself. They're stationed on the plot you're viewing and move for free.
                Ground is what lets you run more of them: this plot has room for <b className="text-foreground/80">{snap.slots}</b>,
                and <b className="text-foreground/80">{snap.slotsUsed}</b> {snap.slotsUsed === 1 ? 'is' : 'are'} working it.
              </p>
              <div className={grid}>
                <Item name="Machine"
                  desc={<>Seeks out grown patches and cuts them, banking to this plot's silo.<br /><b className="text-foreground/80">Slow — it buys you freedom, not throughput.</b></>}
                  price={fmt(snap.costs.machine)}
                  affordable={snap.coins >= snap.costs.machine && snap.slotsUsed < snap.slots}
                  level={snap.slotsUsed >= snap.slots ? 'plot full' : `${snap.slotsUsed}/${snap.slots} here`}
                  onBuy={actions.buyMachine} />
                {ups('D')}
              </div>
              <Card className="mt-3 gap-0 p-3">
                <div className="mb-1 flex items-center gap-2 text-sm font-semibold"><Tractor className="size-3.5" /> Harvest threshold</div>
                <p className="mb-3 text-xs leading-relaxed text-muted-foreground">
                  How far grown grass must be before a machine will cut it. Low means volume; high means every cut is worth more.
                </p>
                <div className="flex items-center gap-3">
                  <span className="w-14 shrink-0 text-[11px] text-muted-foreground">volume</span>
                  <Slider className="flex-1" min={0.05} max={1} step={0.05}
                    value={[snap.threshold]} onValueChange={([v]) => actions.setThreshold(v)} />
                  <span className="w-14 shrink-0 text-right text-[11px] text-muted-foreground">value</span>
                  <Badge variant="secondary" className="w-12 justify-center text-[11px]">{Math.round(snap.threshold * 100)}%</Badge>
                </div>
              </Card>
            </TabsContent>
          </ScrollArea>
        </Tabs>
      </DialogContent>
    </Dialog>
  )
}
