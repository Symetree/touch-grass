import { useEffect, useRef, useState } from 'react'
import { Card } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
} from '@/components/ui/dropdown-menu'
import { fmt } from '@/lib/fmt'
import { PANEL, CHROME_TRIGGER } from '@/lib/chrome'
import { climateStrip } from '@/game/plots.js'
import { ClimateStrip } from '@/components/ClimateStrip.jsx'
import { Tractor, Pause, Play, Magnet, ChevronDown,
         Sun, Moon, Cloud, CloudOff, CloudRain, CloudLightning, Snowflake, Sunrise, Sunset } from 'lucide-react'

const LABEL_HOLD_MS = 2600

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

function skyKey(cond) {
  if (!cond) return ''
  const tod = cond.isDusk ? 'dusk' : cond.isDawn ? 'dawn' : cond.isDay ? 'day' : 'night'
  return `${tod}|${cond.weather}|${cond.coldness ? 1 : 0}`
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

function PlotRow({ plot, muted = false, iconsOnly = false }) {
  const parts = climateStrip(plot)
  return (
    <span className={`flex min-w-0 items-center gap-2 ${muted ? 'opacity-60' : ''}`}>
      <PlotFlag plotKey={plot.key} country={plot.country} className="text-[0.95em]" />
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="truncate text-[12px] leading-none">{plot.name}</span>
        <ClimateStrip parts={parts} iconsOnly={iconsOnly} />
      </span>
    </span>
  )
}

function SkyGroup({ cond, labels = false, className = '' }) {
  return (
    <span className={`shrink-0 ${className}`}>
      <SkyChip cond={cond} labels={labels} />
    </span>
  )
}

// Owned plots + the next unclaimed preview (if any) — same set the old rail exposed.
function PlotPicker({ snap, onGoto }) {
  const options = snap.plotOptions ?? []
  const current = options[Math.min(snap.view, Math.max(0, options.length - 1))] ?? snap.plot
  const viewingUnclaimed = snap.view >= snap.ownedCount
  const [open, setOpen] = useState(false)
  const [flashLabels, setFlashLabels] = useState(false)
  const prevSky = useRef(null)

  useEffect(() => {
    const key = skyKey(snap.cond)
    if (prevSky.current == null) {
      prevSky.current = key
      return
    }
    if (key === prevSky.current) return
    prevSky.current = key
    setFlashLabels(true)
    const t = setTimeout(() => setFlashLabels(false), LABEL_HOLD_MS)
    return () => clearTimeout(t)
  }, [snap.cond])

  const triggerLabels = open || flashLabels

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className={CHROME_TRIGGER}
          aria-label="Select plot"
        >
          <span className="flex min-w-0 items-center gap-2">
            <PlotRow plot={current} muted={viewingUnclaimed} iconsOnly />
            {viewingUnclaimed && (
              <span className="text-[10px] uppercase tracking-wide text-muted-foreground">Unclaimed</span>
            )}
          </span>
          <SkyGroup
            cond={snap.cond}
            labels={triggerLabels}
            className="ml-5 border-l border-border/50 pl-5"
          />
          <ChevronDown className="ml-2 size-3.5 shrink-0 opacity-50" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="center" className="min-w-[288px] border-border/60 bg-card/95 backdrop-blur-md">
        <DropdownMenuRadioGroup
          value={String(snap.view)}
          onValueChange={(v) => onGoto(+v)}
        >
          {options.map((plot) => (
            <DropdownMenuRadioItem key={plot.key} value={String(plot.i)} className="gap-2">
              <PlotRow plot={plot} muted={plot.unclaimed} />
              {plot.unclaimed && (
                <span className="text-[10px] uppercase tracking-wide text-muted-foreground">Unclaimed</span>
              )}
              <SkyGroup
                cond={plot.cond}
                labels
                className="ml-auto border-l border-border/50 pl-5"
              />
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

// Each plot runs its own clock, so the sky here is a real piece of information
// rather than decoration — it tells you which species are priming. (§19.4)
function SkyChip({ cond, labels = false }) {
  const { isDay, isDusk, isDawn, weather } = cond
  // Falling water is SNOW on cold ground (§51). A sealed station has no
  // weather — that is a real reading, not a missing chip, so Day stays aligned.
  const cold = !!cond.coldness
  const wet = weather === 'rain' || weather === 'storm'
  const none = weather === 'none'

  const tod = isDusk ? 'Dusk' : isDawn ? 'Dawn' : isDay ? 'Day' : 'Night'
  const TodIcon = isDusk ? Sunset : isDawn ? Sunrise : isDay ? Sun : Moon
  const todTone = isDusk || isDawn ? 'text-orange-300'
    : isDay ? 'text-amber-200' : 'text-indigo-300'

  let wx = 'Clear'
  let WxIcon = Cloud
  if (none) {
    wx = 'No weather'
    WxIcon = CloudOff
  } else if (weather === 'storm') {
    wx = cold ? 'Blizzard' : 'Storm'
    WxIcon = cold ? Snowflake : CloudLightning
  } else if (weather === 'rain') {
    wx = cold ? 'Snow' : 'Rain'
    WxIcon = cold ? Snowflake : CloudRain
  }

  const caption = `${tod} · ${wx}`
  const wxTone = wet ? 'text-sky-300' : 'text-muted-foreground'

  return (
    <div
      className={`flex items-center text-[12px] leading-none ${labels ? 'gap-1.5' : 'gap-1'}`}
      title={caption}
      aria-label={caption}
    >
      <span className={`inline-flex items-center gap-1 ${todTone} ${labels ? 'w-[4.25rem]' : ''}`}>
        <TodIcon className="size-3.5 shrink-0" aria-hidden />
        {labels && <span className="truncate">{tod}</span>}
      </span>
      <span className={`inline-flex items-center gap-1 ${wxTone} ${labels ? 'w-[6.25rem]' : ''}`}>
        <WxIcon className="size-3.5 shrink-0" aria-hidden />
        {labels && <span className="truncate">{wx}</span>}
      </span>
    </div>
  )
}

export function Hud({ snap, onPauseAll, onGather, onGotoField }) {
  const pausedHere = snap.machines.filter((m) => m.f === snap.view && m.paused).length
  const allPaused = snap.machinesHere > 0 && pausedHere === snap.machinesHere

  return (
    <>
      <div className="pointer-events-none absolute left-1/2 top-4 z-20 -translate-x-1/2">
        <PlotPicker snap={snap} onGoto={onGotoField} />
      </div>

      {snap.machinesHere > 0 && (
        <div className="pointer-events-none absolute left-4 top-4 z-20 w-[288px]">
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
        </div>
      )}
    </>
  )
}
