import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { ScrollArea } from '@/components/ui/scroll-area'
import { SPECIES, RARITIES } from '@/game/config'
import { Sparkles, Lock, Flower2, Sun, Moon } from 'lucide-react'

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
    <ScrollArea className="max-h-[min(52vh,420px)] overscroll-contain [&>[data-slot=scroll-area-viewport]]:max-h-[min(52vh,420px)] [&>[data-slot=scroll-area-viewport]]:overscroll-contain">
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
                          <span className={`flex w-12 items-center justify-end gap-0.5 text-[11px] tabular-nums ${
                            r.growsBy && r.inPhase ? 'text-amber-300' : 'text-muted-foreground'}`}>
                            {r.growsBy === 'day' ? <Sun className={`size-2.5 shrink-0 ${r.inPhase ? '' : 'opacity-40'}`} />
                              : r.growsBy === 'night' ? <Moon className={`size-2.5 shrink-0 ${r.inPhase ? '' : 'opacity-40'}`} /> : null}
                            {dur(r.growSec)}
                          </span>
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
                  <TooltipContent side="right" sideOffset={8}
                    arrowClassName="bg-card fill-card border-b border-r border-border/60"
                    className="flex w-[290px] max-w-[290px] flex-col items-stretch gap-0 rounded-md border border-border/60 bg-card/95 p-0 text-foreground shadow-xl backdrop-blur-md">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 px-3 pb-1.5 pt-2.5">
                      <span className="text-[13px] font-medium">{r.sp.name}</span>
                      <span className="text-[9px] uppercase tracking-widest" style={{ color: g.rar.css }}>{g.rar.name}</span>
                      {r.growsBy && (
                        <span className={`flex shrink-0 items-center gap-1 text-[10px] ${r.inPhase ? 'text-amber-300' : 'text-muted-foreground/70'}`}>
                          {r.growsBy === 'day' ? <Sun className="size-3" /> : <Moon className="size-3" />}
                          {r.inPhase ? 'growing fast' : `by ${r.growsBy}`}
                        </span>
                      )}
                      {r.primeLabel && (
                        <span className="flex shrink-0 items-center gap-1 text-[10px] text-lime-300/90">
                          <Flower2 className="size-3" />{r.primeLabel}
                        </span>
                      )}
                    </div>
                    <p className="px-3 pb-2 text-[11px] italic leading-snug text-muted-foreground">{r.sp.blurb}</p>

                    {r.unlocked && (
                      <div className="grid grid-cols-3 gap-px border-y border-border/60 bg-border/60">
                        {[['grows in', dur(r.growSec)], ['sells', coin(r.sell)], ['seed held', String(snap.seeds[r.ti])]]
                          .map(([k, v]) => (
                          <div key={k} className="bg-card px-3 py-1.5">
                            <div className="text-[9px] uppercase tracking-wider text-muted-foreground">{k}</div>
                            <div className="text-[12px] tabular-nums">{v}</div>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="flex flex-col gap-1.5 px-3 py-2">
                      <div className={`text-[11px] ${ft.css}`}>{ft.label} in this climate</div>
                      <p className="text-[11px] leading-snug text-foreground/85">{r.sp.role}</p>
                      {r.primeLabel && r.unlocked && (
                        <p className="text-[10.5px] leading-snug text-lime-300/70">
                          At full prime it sells for {coin(r.sell * r.primeMax)}, and sheds most of its seed —
                          but only once fully grown.
                        </p>
                      )}
                    </div>

                    <div className="border-t border-border/60 px-3 py-1.5 text-[10.5px] text-muted-foreground">
                      {!r.unlocked && disc ? <>{disc.hint} <span className="tabular-nums">({disc.have}/{disc.need})</span></>
                        : !r.unlocked ? 'Available in the shop.'
                        : r.priming ? 'In its prime right now — go and cut it.'
                        : 'Sown with the same drag as cutting.'}
                    </div>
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
