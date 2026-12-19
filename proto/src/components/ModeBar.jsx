import { useEffect, useState } from 'react'
import { SeedPicker } from '@/components/SeedPicker'
import { PANEL } from '@/lib/chrome'
import { fmt } from '@/lib/fmt'
import { Coins, Scissors, Sprout, ShoppingBag } from 'lucide-react'

const CELL =
  'pointer-events-auto flex h-9 items-center justify-center text-muted-foreground outline-none transition-colors hover:bg-white/[0.06] hover:text-foreground focus-visible:bg-white/[0.06] focus-visible:text-foreground'

/**
 * Bottom-centre toolbar. Coins over a four-cell strip: cut · sow · seed · shop.
 * Seed is always visible (armed species), not gated on sow mode.
 */
export function ModeBar({ mode, onMode, onOpenShop, snap, onArm }) {
  const [seedOpen, setSeedOpen] = useState(false)

  useEffect(() => {
    if (mode !== 'sow') setSeedOpen(false)
  }, [mode])

  return (
    <div id="three-toy-ui-root" className="pointer-events-none">
      <div
        id="sw-group"
        className={`pointer-events-auto fixed bottom-5 left-1/2 z-[100] w-[16.75rem] -translate-x-1/2 overflow-hidden rounded-[1.25rem] border ${PANEL}`}
      >
        <div
          id="sw-coins"
          className="flex h-8 items-center justify-center gap-1.5"
          aria-label={`${fmt(snap?.coins ?? 0)} coins`}
        >
          <Coins className="size-3.5 shrink-0 text-amber-300" aria-hidden />
          <span className="text-[13px] font-semibold tabular-nums leading-none text-amber-200">
            {fmt(snap?.coins ?? 0)}
          </span>
        </div>

        <div
          id="sw-tools"
          className="grid grid-cols-[2.35rem_2.35rem_minmax(0,1fr)_2.35rem] divide-x divide-border/50 border-t border-border/50"
          role="toolbar"
          aria-label="Field tools"
        >
          <button
            type="button"
            aria-label="Cut"
            aria-pressed={mode === 'cut'}
            title="Cut"
            className={`${CELL} ${mode === 'cut' ? 'bg-white/[0.07] text-foreground' : ''}`}
            onClick={() => onMode('cut')}
          >
            <Scissors className="size-3.5" />
          </button>

          <button
            type="button"
            aria-label="Sow"
            aria-pressed={mode === 'sow'}
            title="Sow"
            className={`${CELL} ${mode === 'sow' ? 'bg-white/[0.07] text-foreground' : ''}`}
            onClick={() => onMode('sow')}
          >
            <Sprout className="size-3.5" />
          </button>

          {snap && (
            <div className="min-w-0">
              <SeedPicker
                snap={snap}
                onArm={onArm}
                open={seedOpen}
                onOpenChange={(open) => {
                  setSeedOpen(open)
                  if (open) onMode('sow')
                }}
              />
            </div>
          )}

          <button
            type="button"
            id="btn-shop"
            aria-label="Shop"
            title="Shop (E)"
            className={CELL}
            onClick={() => onOpenShop?.('seed')}
          >
            <ShoppingBag className="size-3.5" />
          </button>
        </div>
      </div>
    </div>
  )
}
