import { useState } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Card } from '@/components/ui/card'
import { ScrollArea } from '@/components/ui/scroll-area'
import { RARITIES } from '@/game/config'
import { fmt } from '@/lib/fmt'
import { Sprout, Lock } from 'lucide-react'

// Mastery lives on its own door rather than inside the shop (§30). The shop is
// where coins go; this is where a species' own seed goes, gated by how much of
// that species you have actually grown. Two different economies, two doors.
export function Research({ open, onOpenChange, snap, actions }) {
  const [key, setKey] = useState(null)
  const list = snap.mastery || []
  const sel = list.find((m) => m.key === key) || list[0]
  const grid = 'grid grid-cols-1 gap-2 sm:grid-cols-3'

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[88vh] gap-0 sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Research</DialogTitle>
          <DialogDescription>Press R or Esc to close.</DialogDescription>
        </DialogHeader>

        {!list.length ? (
          <p className="mt-4 text-xs text-muted-foreground">Acquire a species first.</p>
        ) : (
          <>
            <p className="mb-3 mt-2 text-xs leading-relaxed text-muted-foreground">
              Spend a species&rsquo; own <b className="text-foreground/80">seed</b> to master it — which is where
              surplus goes once your ground is converted. Depth is gated by{' '}
              <b className="text-foreground/80">harvests of that species</b>, and harvests cannot be bought.
              Money buys breadth; time buys depth.
            </p>

            <div className="mb-3 flex flex-wrap gap-1.5">
              {list.map((m) => (
                <button key={m.key} onClick={() => setKey(m.key)}
                  className={['flex items-center gap-1.5 rounded-sm px-2 py-1 text-xs transition',
                    m.key === sel.key ? 'bg-accent text-foreground' : 'text-muted-foreground hover:bg-accent/50'].join(' ')}>
                  <span className="size-2 rounded-full" style={{ background: RARITIES[m.rarity].css }} />
                  {m.name}
                  {m.crown && <span className="text-[9px] text-amber-300">★</span>}
                </button>
              ))}
            </div>

            <ScrollArea className="max-h-[58vh] overscroll-contain [&>[data-slot=scroll-area-viewport]]:max-h-[58vh] [&>[data-slot=scroll-area-viewport]]:overscroll-contain">
              <div className="pr-3">
                <div className="mb-3 flex flex-wrap items-baseline gap-x-5 gap-y-1 text-xs">
                  <span className="text-sm font-semibold">{sel.name}</span>
                  <span className="text-muted-foreground">
                    <Sprout className="mr-1 inline size-3" />{fmt(sel.seeds)} seed held
                  </span>
                  <span className="text-muted-foreground">{fmt(sel.harvests)} harvested</span>
                  {sel.freed && <span className="text-lime-300/80">both branches open</span>}
                </div>

                <h4 className="mb-1.5 text-[10px] uppercase tracking-widest text-muted-foreground">Trunk</h4>
                <div className={grid}>
                  {sel.trunk.map((n) => {
                    const can = n.cost != null && sel.seeds >= n.cost
                    return (
                      <Card key={n.id} onClick={can ? () => actions.buyTrunk(sel.ti, n.id) : undefined}
                        className={['gap-0 p-3 transition', can ? 'cursor-pointer hover:bg-accent/60' : 'opacity-45'].join(' ')}>
                        <div className="mb-1 flex items-baseline justify-between gap-2">
                          <span className="text-sm font-semibold">{n.name}</span>
                          <span className="text-[10px] opacity-50">{n.level}/{n.max}</span>
                        </div>
                        <p className="mb-1 text-xs text-muted-foreground">{n.desc}</p>
                        <p className="mb-2 text-[11px] text-foreground/80">{n.eff(n.level)}</p>
                        <div className="flex items-center gap-1 text-xs text-lime-300/90">
                          <Sprout className="size-3" />{n.cost == null ? 'MAX' : `${fmt(n.cost)} seed`}
                        </div>
                      </Card>
                    )
                  })}
                </div>

                <h4 className="mb-1.5 mt-4 text-[10px] uppercase tracking-widest text-muted-foreground">
                  Branches — the first of each is free to try; going deeper commits you
                </h4>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {sel.branches.map((b) => (
                    <Card key={b.key} className={['gap-0 p-3', b.locked ? 'opacity-40' : ''].join(' ')}>
                      <div className="mb-0.5 flex items-center gap-2">
                        <span className="text-sm font-semibold">{b.name}</span>
                        {b.chosen && <span className="text-[9px] uppercase tracking-wider text-lime-300">chosen</span>}
                        {b.locked && <Lock className="size-3 text-muted-foreground" />}
                      </div>
                      <p className="mb-2 text-[11px] italic text-muted-foreground">{b.blurb}</p>
                      <div className="flex flex-col gap-1">
                        {b.nodes.map((n) => {
                          const can = !b.locked && !n.owned && n.ready && n.prev && sel.seeds >= n.cost
                          return (
                            <button key={n.id} disabled={!can}
                              onClick={() => actions.buyNode(sel.ti, b.key, n.depth)}
                              className={['rounded-sm px-2 py-1.5 text-left text-xs transition',
                                n.owned ? 'bg-lime-300/10 text-lime-300/90'
                                  : can ? 'bg-accent/60 hover:bg-accent' : 'text-muted-foreground opacity-50'].join(' ')}>
                              <div className="flex items-baseline justify-between gap-2">
                                <span className="font-medium">{n.name}</span>
                                <span className="shrink-0 text-[10px]">
                                  {n.owned ? 'owned' : !n.ready ? `${fmt(n.gate)} harvests` : `${fmt(n.cost)} seed`}
                                </span>
                              </div>
                              <div className="text-[11px] opacity-70">{n.desc}</div>
                            </button>
                          )
                        })}
                      </div>
                    </Card>
                  ))}
                </div>

                <h4 className="mb-1.5 mt-4 text-[10px] uppercase tracking-widest text-muted-foreground">Crown</h4>
                {(() => {
                  const c = sel.crownInfo
                  const can = !sel.crown && c.ready && sel.seeds >= c.cost
                  return (
                    <Card onClick={can ? () => actions.buyCrown(sel.ti) : undefined}
                      className={['mb-1 gap-0 border-t-2 p-3 transition', can ? 'cursor-pointer hover:bg-accent/60' : sel.crown ? '' : 'opacity-45'].join(' ')}
                      style={{ borderTopColor: RARITIES[sel.rarity].css }}>
                      <div className="mb-1 flex items-baseline justify-between gap-2">
                        <span className="text-sm font-semibold">{c.name}</span>
                        <span className="text-[10px] opacity-50">
                          {sel.crown ? 'earned' : `needs ${fmt(c.gate)} harvests`}
                        </span>
                      </div>
                      <p className="mb-2 text-xs leading-relaxed text-muted-foreground">{c.desc}</p>
                      <div className="flex items-center gap-1 text-xs text-lime-300/90">
                        {sel.crown ? '★ earned' : <><Sprout className="size-3" />{fmt(c.cost)} seed</>}
                      </div>
                    </Card>
                  )
                })()}
              </div>
            </ScrollArea>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
