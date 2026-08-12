import { useEffect, useState } from 'react'
import { SeedPicker } from '@/components/SeedPicker'
import { Button } from '@/components/ui/button'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { PANEL } from '@/lib/chrome'
import { fmt } from '@/lib/fmt'
import { Coins, Scissors, Sprout, ShoppingBag } from 'lucide-react'

/**
 * Bottom-centre bar — one chrome panel (coins over tools), sibling to the
 * top plot picker shell.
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
        className={`fixed bottom-5 left-1/2 z-[100] flex min-w-[11.5rem] -translate-x-1/2 flex-col overflow-hidden rounded-xl border ${PANEL}`}
      >
        <div
          id="sw-coins"
          className="flex h-8 items-center justify-center gap-1.5 px-3"
          aria-label={`${fmt(snap?.coins ?? 0)} coins`}
        >
          <Coins className="size-3.5 shrink-0 text-amber-300" aria-hidden />
          <span className="text-[12px] font-medium tabular-nums leading-none text-amber-200">
            {fmt(snap?.coins ?? 0)}
          </span>
          {snap?.spent > 0 && (
            <span className="text-[10px] tabular-nums leading-none text-muted-foreground">
              −{fmt(snap.spent)}
            </span>
          )}
        </div>

        <div
          id="sw-tools"
          className="pointer-events-auto flex h-8 items-center gap-0 border-t border-border/50 px-1.5"
        >
          <ToggleGroup
            type="single"
            value={mode}
            onValueChange={(v) => { if (v) onMode(v) }}
            spacing={0}
            className="h-7"
            aria-label="Cut or sow mode"
          >
            <ToggleGroupItem
              value="cut"
              aria-label="Cut"
              title="Cut"
              className="size-7 rounded-md px-0 text-muted-foreground data-[state=on]:bg-accent data-[state=on]:text-foreground"
            >
              <Scissors className="size-3.5" />
            </ToggleGroupItem>
            <ToggleGroupItem
              value="sow"
              aria-label="Sow"
              title="Sow"
              className="size-7 rounded-md px-0 text-muted-foreground data-[state=on]:bg-accent data-[state=on]:text-foreground"
            >
              <Sprout className="size-3.5" />
            </ToggleGroupItem>
          </ToggleGroup>

          {mode === 'sow' && snap && (
            <div className="ml-1 flex min-w-0 items-center border-l border-border/50 pl-1.5">
              <SeedPicker
                snap={snap}
                onArm={onArm}
                open={seedOpen}
                onOpenChange={setSeedOpen}
              />
            </div>
          )}

          <div className="ml-auto flex items-center border-l border-border/50 pl-1.5">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              id="btn-shop"
              aria-label="Shop"
              title="Shop (E)"
              className="size-7 text-muted-foreground hover:text-foreground"
              onClick={() => onOpenShop?.('seed')}
            >
              <ShoppingBag className="size-3.5" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}

/*
 * ── ARCHIVE: about / info button + card (restore later) ─────────────────
 *
 * Was `#btn-info` + `#info-card` with morph open/close.
 */
