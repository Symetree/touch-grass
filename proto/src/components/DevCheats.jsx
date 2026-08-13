import { useState } from 'react'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { CFG } from '@/game/config'
import { Coins, ChevronDown, ChevronUp, Sprout, RotateCcw } from 'lucide-react'
import { toast } from 'sonner'

const PANEL = 'border-border/60 bg-card/90 backdrop-blur-md shadow-lg'
const BTN = 'h-7 px-2 text-[11px]'

// Dawn/dusk sit on the *day* side of the twilight window so isDay stays true
// (todT≈0). Landing on daylight / 1−tw puts isNight on and crushes Sinai sand.
const PHASE_PRESETS = [
  { id: 'dawn', label: 'Dawn', phase: () => Math.min(0.04, CFG.twilight * 0.5) },
  { id: 'day', label: 'Day', phase: ({ daylight }) => daylight * 0.45 },
  { id: 'dusk', label: 'Dusk', phase: ({ daylight }) => Math.max(0, daylight - CFG.twilight * 0.5) },
  { id: 'night', label: 'Night', phase: ({ daylight }) => Math.min(0.999, daylight + (1 - daylight) * 0.55) },
]

const WEATHER = [
  { id: 'clear', label: 'Clear' },
  { id: 'rain', label: 'Rain' },
  { id: 'storm', label: 'Storm' },
]

/**
 * ?dev cheat panel — freezes the current plot's clock/weather (core authority,
 * so Hud + 3D + primes all agree) and tops up coins for testing.
 */
export function DevCheats({ snap, actions }) {
  const [open, setOpen] = useState(true)
  const [resetArmed, setResetArmed] = useState(false)
  if (!snap || !actions) return null
  const forced = snap.force
  const phase = snap.cond.phase
  const weather = snap.cond.weather
  const airless = weather === 'none' && !forced?.weather
  const Chev = open ? ChevronDown : ChevronUp

  return (
    <Card className={`pointer-events-auto absolute bottom-4 left-4 z-30 w-[260px] gap-0 p-3 ${PANEL}`}>
      <button
        type="button"
        className="flex w-full items-center justify-between gap-2 text-left"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        <span className="text-[10px] font-semibold uppercase tracking-widest text-amber-200/90">
          Dev · {snap.plot.name}
        </span>
        <Chev className="size-3.5 shrink-0 text-muted-foreground" />
      </button>

      {open && (
        <div className="mt-2">
          <div className="mb-1 text-[10px] text-muted-foreground">Time scale</div>
          <label className="mb-3 flex items-center gap-2 text-[10px] text-muted-foreground">
            <span className="w-10 tabular-nums">{(snap.timeScale ?? 1).toFixed(1)}×</span>
            <input
              type="range" min={50} max={400} step={10}
              value={Math.round((snap.timeScale ?? 1) * 100)}
              className="h-1.5 flex-1 accent-amber-200"
              onChange={(e) => actions.setTimeScale(+e.target.value / 100)}
            />
          </label>

          {(forced?.phase != null || forced?.weather != null) && (
            <div className="mb-2 flex justify-end">
              <Button size="sm" variant="ghost" className={`${BTN} text-muted-foreground`}
                onClick={() => actions.clearForceClock()}>
                Auto
              </Button>
            </div>
          )}

          <div className="mb-1 text-[10px] text-muted-foreground">Time of day</div>
          <div className="mb-2 flex flex-wrap gap-1">
            {PHASE_PRESETS.map((pr) => {
              const target = pr.phase({ daylight: snap.cond.daylight })
              const active = forced?.phase != null && Math.abs(phase - target) < 0.04
              return (
                <Button key={pr.id} size="sm" variant={active ? 'default' : 'secondary'} className={BTN}
                  onClick={() => actions.forcePhase(target)}>
                  {pr.label}
                </Button>
              )
            })}
          </div>
          <label className="mb-3 flex items-center gap-2 text-[10px] text-muted-foreground">
            <span className="w-10 tabular-nums">{(phase * 100).toFixed(0)}%</span>
            <input
              type="range" min={0} max={999} value={Math.round(phase * 1000)}
              className="h-1.5 flex-1 accent-amber-200"
              onChange={(e) => actions.forcePhase(+e.target.value / 1000)}
            />
          </label>

          <div className="mb-1 text-[10px] text-muted-foreground">Weather{airless ? ' (airless plot)' : ''}</div>
          <div className="mb-3 flex flex-wrap gap-1">
            {WEATHER.map((w) => (
              <Button key={w.id} size="sm" variant={weather === w.id && forced?.weather ? 'default' : 'secondary'}
                className={BTN} disabled={airless && !forced?.weather}
                onClick={() => actions.forceWeather(w.id)}>
                {w.label}
              </Button>
            ))}
            <Button size="sm" variant={forced?.weather == null ? 'default' : 'secondary'} className={BTN}
              onClick={() => actions.forceWeather('auto')}>
              Auto
            </Button>
          </div>

          <Separator className="mb-3" />

          <div className="mb-1 text-[10px] text-muted-foreground">Coins</div>
          <div className="mb-3 flex flex-wrap gap-1">
            {[1e3, 1e4, 1e5, 1e6].map((n) => (
              <Button key={n} size="sm" variant="secondary" className={`${BTN} gap-1`}
                onClick={() => actions.addCoins(n)}>
                <Coins className="size-3 text-amber-300" />+{n >= 1e6 ? `${n / 1e6}M` : n >= 1e3 ? `${n / 1e3}k` : n}
              </Button>
            ))}
          </div>

          <div className="mb-1 text-[10px] text-muted-foreground">Species</div>
          <Button size="sm" variant="secondary" className={`${BTN} gap-1`}
            onClick={() => {
              const n = actions.unlockAllSpecies()
              toast(n > 0 ? `Unlocked ${n} species` : 'All species already unlocked', {
                description: n > 0 ? 'Starter seed packets granted.' : undefined,
              })
            }}>
            <Sprout className="size-3 text-emerald-400" />Unlock all
          </Button>

          <Separator className="my-3" />

          <Button size="sm" variant={resetArmed ? 'destructive' : 'secondary'} className={`${BTN} w-full gap-1`}
            onClick={() => {
              if (!resetArmed) {
                setResetArmed(true)
                setTimeout(() => setResetArmed(false), 3000)
                return
              }
              actions.reset()
              setResetArmed(false)
              toast('Reset', { description: 'Back to the Backyard.' })
            }}>
            <RotateCcw className="size-3" />{resetArmed ? 'Sure?' : 'Reset save'}
          </Button>
        </div>
      )}
    </Card>
  )
}
