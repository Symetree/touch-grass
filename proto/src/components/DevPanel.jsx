import { Card } from '@/components/ui/card'
import { Slider } from '@/components/ui/slider'
import { Separator } from '@/components/ui/separator'
import { ScrollArea } from '@/components/ui/scroll-area'
import { DEV_ROWS, CFG } from '@/game/config'
import { fmt, fmtDur } from '@/lib/fmt'
import { useState } from 'react'

export function DevPanel({ snap, actions }) {
  const [, force] = useState(0)
  const st = snap.stats
  return (
    <Card className="absolute bottom-4 right-4 z-20 w-[310px] gap-0 border-border/60 bg-card/90 p-3 shadow-lg backdrop-blur-md">
      <div className="mb-2 text-[10px] uppercase tracking-widest text-muted-foreground">Tuning</div>
      <ScrollArea className="max-h-[30vh] pr-3">
        {DEV_ROWS.map(([k, mn, mx, step]) => (
          <div key={k} className="mb-2 flex items-center gap-2">
            <label className="w-[92px] shrink-0 text-[10px] text-muted-foreground">{k}</label>
            <Slider className="flex-1" min={mn} max={mx} step={step} value={[CFG[k]]}
              onValueChange={([v]) => { actions.setCfg(k, v); force((n) => n + 1) }} />
            <span className="w-[46px] shrink-0 text-right text-[10px] tabular-nums">{CFG[k]}</span>
          </div>
        ))}
      </ScrollArea>
      <Separator className="my-2" />
      <div className="space-y-1 text-[10px] leading-relaxed text-muted-foreground">
        <Row l="plot" v={`${snap.plot.name} · base x${snap.plot.base.toFixed(1)}`} />
        <Row l="field" v={`${st.fieldW}x${st.fieldH} = ${st.cells}`} />
        <Row l="clock" v={`phase ${snap.cond.phase.toFixed(2)} · ${snap.cond.isDay ? 'day' : 'night'} · ${snap.cond.weather}`} />
        <Row l="lap est" v={`${st.lap.toFixed(0)}s`} />
        <Row l="brush r" v={`${st.brushR.toFixed(2)} (${st.passes.toFixed(1)} passes)`} />
        <Row l="multipliers" v={`g${st.growth.toFixed(2)} v${st.value.toFixed(2)} c${st.cap.toFixed(2)}`} />
        <Row l="plots" v={`${snap.ownedCount}/${snap.maxPlots} · ${snap.machines.length} machines`} />
        <Row l="climate" v={snap.climate.map(c => `${c.name} ${c.now > 0 ? '+' : ''}${c.now.toFixed(2)}`).join(', ') || 'temperate'} />
        <Row l="unlocked" v={`${snap.unlocked.filter(Boolean).length} species`} />
        <Row l="earned" v={`${fmt(snap.meta.totalCoins)} · ${fmtDur(snap.meta.playtime)}`} />
      </div>
    </Card>
  )
}
function Row({ l, v }) {
  return <div className="flex justify-between gap-2"><span>{l}</span><span className="text-right text-foreground/80">{v}</span></div>
}
