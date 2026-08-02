import { Card } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { Separator } from '@/components/ui/separator'
import { Button } from '@/components/ui/button'
import { SeedPicker } from '@/components/SeedPicker'
import { fmt } from '@/lib/fmt'
import { Coins, Scissors, Sprout, Tractor, Pause, Play, Magnet,
         Sun, Moon, CloudRain, CloudLightning, Snowflake, Sunrise, Sunset } from 'lucide-react'

const PANEL = 'border-border/60 bg-card/90 backdrop-blur-md shadow-lg'
const MODE_META = { cut: { icon: Scissors, label: 'Cut' }, sow: { icon: Sprout, label: 'Sow' } }

// ISO / regional codes for flag-icons (https://flagicons.lipis.dev/)
const FLAG_BY_PLOT = {
  backyard: 'gb-eng',
  normandy: 'fr',
  everglades: 'us',
  nullarbor: 'au',
  svalbard: 'no',
  sinai: 'eg',
  chernobyl: 'ua',
  orbit: 'cn',
}

function PlotFlag({ plotKey, country, className = '' }) {
  const code = FLAG_BY_PLOT[plotKey]
  if (!code) return null
  return (
    <span
      className={`fi fi-${code} inline-block shrink-0 rounded-[2px] shadow-sm ${className}`}
      title={country || undefined}
      role="img"
      aria-label={country || code}
    />
  )
}

// Each plot runs its own clock, so the sky here is a real piece of information
// rather than decoration — it tells you which species are priming. (§19.4)
function SkyChip({ cond, plot }) {
  const { isDay, isDusk, isDawn, weather } = cond
  // Falling water is SNOW on cold ground (§51), and a sealed station has no
  // weather at all — so it reports only whether the sun is on it.
  const cold = !!cond.coldness
  const wet = weather === 'rain' || weather === 'storm'

  const tod = isDusk ? 'Dusk' : isDawn ? 'Dawn' : isDay ? 'Day' : 'Night'
  const TodIcon = isDusk ? Sunset : isDawn ? Sunrise : isDay ? Sun : Moon
  const todTone = isDusk || isDawn ? 'text-orange-300'
    : isDay ? 'text-amber-200' : 'text-indigo-300'

  let wx = null
  let WxIcon = null
  let wxTone = 'text-muted-foreground'
  if (weather !== 'none') {
    if (weather === 'storm') {
      wx = cold ? 'Blizzard' : 'Storm'
      WxIcon = cold ? Snowflake : CloudLightning
      wxTone = 'text-sky-300'
    } else if (weather === 'rain') {
      wx = cold ? 'Snow' : 'Rain'
      WxIcon = cold ? Snowflake : CloudRain
      wxTone = 'text-sky-300'
    } else {
      wx = 'Clear'
      WxIcon = null
      wxTone = 'text-muted-foreground'
    }
  }

  return (
    <div className="flex items-center gap-1.5">
      <TodIcon className={`size-3.5 ${todTone}`} />
      <span className={`text-[11px] ${todTone}`}>{tod}</span>
      {wx && (
        <>
          <span className="text-[11px] text-muted-foreground/50">|</span>
          {WxIcon && <WxIcon className={`size-3.5 ${wxTone}`} />}
          <span className={`text-[11px] ${wet ? wxTone : 'text-muted-foreground'}`}>{wx}</span>
        </>
      )}
      <span className="text-[11px] text-muted-foreground">· {plot.name}</span>
      <PlotFlag plotKey={plot.key} country={plot.country} className="text-[0.85em]" />
    </div>
  )
}

export function Hud({ snap, onArm, onMode, onPauseAll, onGather }) {
  const pausedHere = snap.machines.filter((m) => m.f === snap.view && m.paused).length
  const allPaused = snap.machinesHere > 0 && pausedHere === snap.machinesHere

  return (
    <div className="pointer-events-none absolute left-4 top-4 z-20 flex w-[288px] flex-col gap-2">
      <Card className={`pointer-events-auto gap-0 p-0 ${PANEL}`}>
        <div className="flex items-center gap-2.5 px-3.5 pb-1 pt-2.5">
          <Coins className="size-[18px] shrink-0 text-amber-300" />
          <span className="flex-1 text-[26px] font-semibold leading-none tracking-tight tabular-nums text-amber-200">
            {fmt(snap.coins)}
          </span>
          {snap.spent > 0 && (
            <span className="text-[11px] tabular-nums text-muted-foreground">−{fmt(snap.spent)} seed</span>
          )}
        </div>
        <div className="px-3.5 pb-2.5"><SkyChip cond={snap.cond} plot={snap.plot} /></div>
        <Separator />
        <div className="grid grid-cols-2 p-1">
          {Object.entries(MODE_META).map(([key, { icon: Icon, label }]) => (
            <button key={key} onClick={() => onMode(key)}
              className={['flex items-center justify-center gap-1.5 rounded-sm py-1.5 text-[13px] transition',
                snap.mode === key ? 'bg-accent font-medium' : 'text-muted-foreground hover:bg-accent/40'].join(' ')}>
              <Icon className="size-3.5" />{label}
            </button>
          ))}
        </div>
      </Card>

      {snap.mode === 'sow' && (
        <Card className={`pointer-events-auto animate-in fade-in slide-in-from-top-1 gap-0 p-0 ${PANEL}`}>
          <div className="flex items-center justify-between px-3 pb-1.5 pt-2.5">
            <span className="text-[10px] font-medium uppercase tracking-widest text-muted-foreground">Sowing</span>
            <span className="text-[10px] text-muted-foreground">changes what grows</span>
          </div>
          <SeedPicker snap={snap} onArm={onArm} />
        </Card>
      )}

      {snap.machinesHere > 0 && (
        <Card className={`pointer-events-auto gap-0 px-3 py-2.5 ${PANEL}`}>
          <div className="mb-1.5 flex items-center gap-2">
            <Tractor className="size-3.5 shrink-0 text-muted-foreground" />
            <span className="flex-1 text-[11px] text-muted-foreground">
              {snap.machinesHere} machine{snap.machinesHere === 1 ? '' : 's'}
              {pausedHere ? ` · ${pausedHere} paused` : ''}
            </span>
            <span className="text-[11px] tabular-nums">{fmt(snap.siloHere)}</span>
          </div>
          <Progress value={(snap.siloHere / snap.siloCap) * 100} className="h-1" />
          <div className="mt-2 flex gap-1">
            <Button size="sm" variant="ghost" className="h-6 flex-1 gap-1.5 px-2 text-[11px]" onClick={() => onPauseAll(!allPaused)}>
              {allPaused ? <Play className="size-3" /> : <Pause className="size-3" />}{allPaused ? 'Resume' : 'Pause'}
            </Button>
            <Button size="sm" variant="ghost" className="h-6 flex-1 gap-1.5 px-2 text-[11px]" onClick={onGather}>
              <Magnet className="size-3" /> Gather all
            </Button>
          </div>
        </Card>
      )}
    </div>
  )
}
