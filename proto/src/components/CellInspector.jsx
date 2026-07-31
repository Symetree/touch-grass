import { forwardRef } from 'react'
import { Card } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import { RARITIES } from '@/game/config'
import { Coins, Tractor, Flower2, Ban, Sun, Moon } from 'lucide-react'

const secs = (s) => (s >= 60 ? `${Math.floor(s / 60)}m ${Math.round(s % 60)}s` : `${Math.ceil(s)}s`)

export const CellInspector = forwardRef(function CellInspector({ hover, mode }, ref) {
  return (
    <div ref={ref} className="pointer-events-none absolute left-0 top-0 z-30 will-change-transform">
      {hover && (
        <Card className="w-[214px] gap-0 border-border/60 bg-card/95 p-0 shadow-xl backdrop-blur-md">
          <div className="flex items-center gap-2 px-3 py-2">
            <span className="size-2.5 shrink-0 rounded-full" style={{ background: RARITIES[hover.rarity].css }} />
            <span className="truncate text-[13px] font-medium">{hover.name}</span>
            <span className="flex-1 text-[9px] uppercase tracking-wider"
                  style={{ color: RARITIES[hover.rarity].css, opacity: 0.8 }}>
              {RARITIES[hover.rarity].name}
            </span>
            <span className="text-[10px] text-muted-foreground">
              {hover.grown ? 'grown' : 'growing'}
            </span>
          </div>
          <Separator />
          <div className="space-y-1 px-3 py-2 text-[11px]">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">worth</span>
              <span className={`flex items-center gap-1 tabular-nums ${hover.priming ? 'text-lime-300' : 'text-amber-200'}`}>
                <Coins className="size-3" />
                {hover.valueByHand.toFixed(hover.valueByHand < 10 ? 2 : 0)}
              </span>
            </div>
            <Meter frac={hover.frac} />
            {!hover.grown && <Row l="grown in" v={secs(hover.toGrown)} />}
            <Row l="seed chance" v={`${Math.round(hover.seedChance * 100)}%`} />
          </div>

          {hover.growsBy && (
            <>
              <Separator />
              <div className={`flex items-center gap-1.5 px-3 py-1.5 text-[10px] ${hover.inPhase ? 'text-amber-300' : 'text-muted-foreground'}`}>
                {hover.growsBy === 'day' ? <Sun className="size-3 shrink-0" /> : <Moon className="size-3 shrink-0" />}
                {hover.inPhase
                  ? `Growing fast — ${hover.growsBy === 'day' ? 'this is its daylight' : 'this is its darkness'}`
                  : `Growing slowly — waits for ${hover.growsBy === 'day' ? 'daylight' : 'dark'}`}
              </div>
            </>
          )}

          {hover.primeLabel && (
            <>
              <Separator />
              <div className={`flex items-center gap-1.5 px-3 py-1.5 text-[10px] ${hover.priming ? 'text-lime-300' : 'text-muted-foreground'}`}>
                <Flower2 className="size-3 shrink-0" />
                {hover.priming ? `In its prime — ${hover.primeLabel.toLowerCase()}` : `Primes in ${hover.primeLabel.toLowerCase()}`}
              </div>
            </>
          )}

          {hover.tier > 0 && (
            <>
              <Separator />
              <div className="px-3 py-1.5 text-[10px] italic leading-snug text-muted-foreground">{hover.blurb}</div>
            </>
          )}

          {(mode === 'sow' || (hover.machineWants && mode === 'cut')) && (
            <>
              <Separator />
              <div className="flex items-start gap-1.5 px-3 py-1.5 text-[10px] leading-snug text-muted-foreground">
                {mode === 'cut' && hover.machineWants && (<><Tractor className="mt-px size-3 shrink-0" /> Machines will take this one.</>)}
                {mode === 'sow' && hover.armedFit <= 0.2 && (<><Ban className="mt-px size-3 shrink-0" /> {hover.armedName} would barely grow in this climate.</>)}
                {mode === 'sow' && hover.armedFit > 0.2 && !hover.sowable && `Already ${hover.name}.`}
                {mode === 'sow' && hover.sowable && `Replace with ${hover.armedName}.`}
              </div>
            </>
          )}
        </Card>
      )}
    </div>
  )
})

function Row({ l, v }) {
  return <div className="flex justify-between gap-2"><span className="text-muted-foreground">{l}</span><span className="tabular-nums">{v}</span></div>
}
function Meter({ frac }) {
  return (
    <div className="my-1 h-1 overflow-hidden rounded-full bg-muted/50">
      <div className="h-full rounded-full transition-[width] duration-150"
        style={{ width: `${Math.max(2, frac * 100)}%`, background: `hsl(${72 + Math.pow(frac,0.62) * 26} 60% 52%)` }} />
    </div>
  )
}
