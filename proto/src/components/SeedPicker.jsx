import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { ScrollArea } from '@/components/ui/scroll-area'
import { SPECIES, RARITIES } from '@/game/config'
import { Sparkles, Lock, Flower2 } from 'lucide-react'

const dur = (s) => (s >= 60 ? `${Math.round(s / 60)}m` : `${Math.round(s)}s`)
const coin = (v) => (v >= 100 ? String(Math.round(v)) : v >= 10 ? v.toFixed(1) : v.toFixed(2))

// Grouped by bracket. There is no soil gate any more — anything may be sown
// anywhere (§21.5) — so instead of a hard here/elsewhere split, each row
// carries how well it FITS this plot's current climate. Badly-fitting grass is
// dimmed and its slow growth time speaks for itself. (GDD §21)
const FIT = (f) =>
  f > 0.75 ? { label: 'thrives', css: 'text-lime-300', dim: '' }
  : f > 0.45 ? { label: 'suits', css: 'text-lime-300/60', dim: '' }
  : f > 0.20 ? { label: 'struggles', css: 'text-amber-300/70', dim: 'opacity-70' }
  : { label: 'barely grows', css: 'text-muted-foreground', dim: 'opacity-45' }

export function SeedPicker({ snap, onArm }) {
  const rows = snap.rates.map((r) => ({ ...r, sp: SPECIES[r.ti] })).filter((r) => r.ti > 0)
  const here = [...rows].sort((a, b) => b.fit - a.fit)
  const keyable = here.filter((r) => r.unlocked)

  const groups = RARITIES.map((rar, ri) => ({
    rar, items: here.filter((r) => r.sp.rarity === ri),
  })).filter((g) => g.items.length)

  return (
    <ScrollArea className="max-h-[min(46vh,340px)]">
      <div className="flex flex-col p-1 pt-0">
        <div className="flex items-center gap-2 px-2.5 pb-1 pt-1 text-[9px] uppercase tracking-wider text-muted-foreground/50">
          <span className="flex-1" />
          <span className="w-12 text-right">sells</span>
          <span className="w-9 text-right">grows</span>
          <span className="w-9 text-right">seed</span>
          <span className="w-4" />
        </div>

        {groups.map((g) => (
          <div key={g.rar.key}>
            <div className="flex items-center gap-1.5 px-2.5 pb-0.5 pt-2">
              <span className="size-1.5 rounded-full" style={{ background: g.rar.css }} />
              <span className="text-[9px] font-medium uppercase tracking-widest"
                    style={{ color: g.rar.css, opacity: 0.8 }}>{g.rar.name}</span>
            </div>
            {g.items.map((r) => {
              const armed = snap.armed === r.ti
              const disc = snap.discovery[r.ti]
              const key = r.unlocked ? keyable.indexOf(r) + 1 : null
              const ft = FIT(r.fit)
              return (
                <Tooltip key={r.sp.key}>
                  <TooltipTrigger asChild>
                    <button
                      disabled={!r.unlocked}
                      onClick={() => onArm(r.ti)}
                      className={[
                        'flex w-full items-center gap-2 rounded-sm px-2.5 py-1.5 text-left transition',
                        armed ? 'bg-accent' : 'hover:bg-accent/50',
                        r.unlocked ? ft.dim : 'cursor-default opacity-40',
                      ].join(' ')}
                    >
                      <span className="size-2.5 shrink-0 rounded-full"
                            style={{ background: r.unlocked ? g.rar.css : 'transparent',
                                     border: r.unlocked ? undefined : `1px dashed ${g.rar.css}` }} />
                      <span className={`flex min-w-0 flex-1 items-center gap-1 text-[13px] ${armed ? 'font-medium' : 'text-muted-foreground'}`}>
                        <span className="truncate">{r.sp.name}</span>
                        {r.priming && <Flower2 className="size-3 shrink-0 text-lime-300" />}
                        {r.unlocked && r.fit <= 0.45 && (
                          <span className="shrink-0 text-[9px] uppercase tracking-wide text-amber-300/60">
                            {r.fit > 0.20 ? 'slow' : 'creeps'}
                          </span>
                        )}
                      </span>
                      {r.unlocked ? (
                        <>
                          <span className={`w-12 text-right text-[11px] tabular-nums ${r.priming ? 'text-lime-300' : 'text-amber-200/90'}`}>
                            {coin(r.sell * r.primeMult)}
                          </span>
                          <span className="w-9 text-right text-[11px] tabular-nums text-muted-foreground">{dur(r.growSec)}</span>
                          <span className="w-9 text-right text-[11px] tabular-nums text-muted-foreground/70">{snap.seeds[r.ti]}</span>
                          <span className="w-4 text-right">
                            {key && key <= 9 && (
                              <kbd className="rounded bg-muted/60 px-1 text-[9px] text-muted-foreground">{key}</kbd>
                            )}
                          </span>
                        </>
                      ) : disc ? (
                        <span className="flex items-center gap-1 text-[10px] text-muted-foreground/70">
                          <Sparkles className="size-3" />{disc.have}/{disc.need}
                        </span>
                      ) : (
                        <Lock className="size-3 text-muted-foreground/60" />
                      )}
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="right" className="max-w-[272px]">
                    <div className="flex items-center gap-2">
                      <span className="text-[13px] font-medium">{r.sp.name}</span>
                      <span className="text-[10px] uppercase tracking-wider" style={{ color: g.rar.css }}>{g.rar.name}</span>
                    </div>
                    <div className="mt-0.5 text-[11px] italic opacity-70">{r.sp.blurb}</div>
                    <div className="mt-1.5 text-[11px] leading-snug opacity-85">{r.sp.role}</div>
                    {r.primeLabel && (
                      <div className={`mt-1.5 flex items-center gap-1 text-[11px] ${r.priming ? 'text-lime-300' : 'text-amber-300/80'}`}>
                        <Flower2 className="size-3" />
                        Primes: {r.primeLabel}{r.priming ? ' — now' : ' — not now'}
                      </div>
                    )}
                    <div className={`mt-1.5 text-[11px] ${ft.css}`}>
                      {ft.label} in this climate
                    </div>
                    {r.unlocked && (
                      <div className="mt-1.5 space-y-0.5 text-[11px] opacity-70">
                        <div>grows in {dur(r.growSec)} · sells {coin(r.sell)}</div>
                        <div className={r.shape > 1.05 ? 'text-amber-300/80' : 'opacity-70'}>
                          {r.shape > 2 ? 'worth very little until nearly grown'
                            : r.shape > 1.05 ? 'loses value if cut early'
                            : 'the same rate whenever you cut it'}
                        </div>
                        {r.primeLabel && <div className="text-lime-300/70">at full prime · sells {coin(r.sell * r.primeMax)}, and sheds most of its seed</div>}
                      </div>
                    )}
                    {!r.unlocked && disc && <div className="mt-1.5 text-[11px] text-lime-300/80">{disc.hint} ({disc.have}/{disc.need})</div>}
                    {!r.unlocked && !disc && <div className="mt-1.5 text-[11px] opacity-60">Available in the shop.</div>}
                  </TooltipContent>
                </Tooltip>
              )
            })}
          </div>
        ))}

      </div>
    </ScrollArea>
  )
}
