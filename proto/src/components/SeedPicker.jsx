import { useId, useMemo } from 'react'
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover'
import { SPECIES, RARITIES } from '@/game/config'
import { climateStrip } from '@/game/plots.js'
import { ClimateStrip } from '@/components/ClimateStrip.jsx'
import { Flower2, Lock, Sparkles, Sun, Moon, ChevronUp } from 'lucide-react'

const dur = (s) => (s >= 60 ? `${Math.round(s / 60)}m` : `${Math.round(s)}s`)
const coin = (v) => (v >= 100 ? String(Math.round(v)) : v >= 10 ? v.toFixed(1) : v.toFixed(2))

/**
 * Armed-seed chip + listbox popover. Lives in the ModeBar seed cell.
 */
export function SeedPicker({ snap, onArm, open, onOpenChange }) {
  const listId = useId()
  const armedSp = SPECIES[snap.armed]
  const armedRar = RARITIES[armedSp?.rarity ?? 0]

  const groups = useMemo(() => {
    const rows = snap.rates
      .map((r) => ({ ...r, sp: SPECIES[r.ti] }))
      .filter((r) => r.ti > 0)
      .sort((a, b) => b.fit - a.fit)
    return RARITIES.map((rar, ri) => ({
      rar,
      items: rows.filter((r) => r.sp.rarity === ri),
    })).filter((g) => g.items.length)
  }, [snap.rates])

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <button
          type="button"
          id="btn-seed"
          className="inline-flex h-9 w-full items-center justify-center gap-1.5 px-2 text-left outline-none transition-colors hover:bg-white/[0.06] focus-visible:bg-white/[0.06] aria-expanded:bg-white/[0.07]"
          aria-label={armedSp ? `Sowing ${armedSp.name}. Choose a different seed.` : 'Choose seed'}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={listId}
          title="Choose seed"
        >
          <span
            className="size-2 shrink-0 rounded-full ring-1 ring-black/20"
            style={{ background: armedRar?.css }}
            aria-hidden
          />
          <span className="min-w-0 truncate text-[12px] font-medium leading-none">
            {armedSp?.name ?? 'Seed'}
          </span>
          <ChevronUp className="size-3 shrink-0 opacity-50" aria-hidden />
        </button>
      </PopoverTrigger>

      <PopoverContent side="top" align="center" className="w-[300px]">
        <div className="border-b border-border/50 px-3 py-2.5">
          <p className="text-[11px] font-medium text-foreground">Choose seed</p>
        </div>

        <div
          id={listId}
          role="listbox"
          aria-label="Seed species"
          className="max-h-[min(50vh,360px)] overflow-y-auto overscroll-contain p-1"
        >
          {groups.map((g) => (
            <div key={g.rar.key} role="group" aria-label={g.rar.name} className="pb-1">
              <div className="flex items-center gap-1.5 px-2 pb-1 pt-2">
                <span className="size-1.5 rounded-full" style={{ background: g.rar.css }} aria-hidden />
                <span
                  className="text-[10px] font-medium uppercase tracking-widest"
                  style={{ color: g.rar.css }}
                >
                  {g.rar.name}
                </span>
              </div>

              {g.items.map((r) => {
                const selected = snap.armed === r.ti
                const traits = climateStrip(r.sp)
                const traitText = traits.map((p) => p.label).join(' · ')
                const label = r.unlocked
                  ? `${r.sp.name}, ${traitText}, sells ${coin(r.sell * r.primeMult)}, grows in ${dur(r.growSec)}, ${snap.seeds[r.ti]} seed held`
                  : `${r.sp.name}, locked`

                return (
                  <button
                    key={r.sp.key}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    aria-disabled={!r.unlocked}
                    disabled={!r.unlocked}
                    aria-label={label}
                    onClick={() => {
                      if (!r.unlocked) return
                      onArm(r.ti)
                      onOpenChange?.(false)
                    }}
                    className={[
                      'flex w-full items-start gap-2 rounded-lg px-2 py-2 text-left outline-none transition',
                      'focus-visible:ring-2 focus-visible:ring-ring/50',
                      selected ? 'bg-accent' : 'hover:bg-accent/50',
                      r.unlocked ? '' : 'cursor-not-allowed opacity-45',
                    ].join(' ')}
                  >
                    <span
                      className="mt-1 size-2.5 shrink-0 rounded-full"
                      style={{
                        background: r.unlocked ? g.rar.css : 'transparent',
                        boxShadow: r.unlocked ? undefined : `inset 0 0 0 1px ${g.rar.css}`,
                      }}
                      aria-hidden
                    />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="flex min-w-0 flex-1 items-center gap-1.5">
                          <span className={`truncate text-[13px] ${selected ? 'font-medium' : ''}`}>
                            {r.sp.name}
                          </span>
                          {r.priming && <Flower2 className="size-3 shrink-0 text-lime-300" aria-hidden />}
                        </span>
                        {r.unlocked && (
                          <span className="flex shrink-0 items-center gap-2 text-[10px] leading-none text-muted-foreground">
                            <span className="w-8 text-right tabular-nums text-amber-200/90">
                              {coin(r.sell * r.primeMult)}
                            </span>
                            <span className="inline-flex w-9 items-center gap-0.5 tabular-nums">
                              {r.growsBy === 'day' ? <Sun className="size-2.5 shrink-0" aria-hidden /> : null}
                              {r.growsBy === 'night' ? <Moon className="size-2.5 shrink-0" aria-hidden /> : null}
                              {!r.growsBy && <span className="size-2.5 shrink-0" aria-hidden />}
                              {dur(r.growSec)}
                            </span>
                            <span className="w-14 text-right tabular-nums">{snap.seeds[r.ti]} seed</span>
                          </span>
                        )}
                      </span>
                      {r.unlocked ? (
                        <span className="mt-0.5 block">
                          <ClimateStrip parts={traits} />
                        </span>
                      ) : snap.discovery[r.ti] ? (
                        <span className="mt-0.5 inline-flex items-center gap-1 text-[10px] text-muted-foreground">
                          <Sparkles className="size-3" aria-hidden />
                          Discover {snap.discovery[r.ti].have}/{snap.discovery[r.ti].need}
                        </span>
                      ) : (
                        <span className="mt-0.5 inline-flex items-center gap-1 text-[10px] text-muted-foreground">
                          <Lock className="size-3" aria-hidden />
                          Buy or discover in Shop
                        </span>
                      )}
                    </span>
                  </button>
                )
              })}
            </div>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  )
}
