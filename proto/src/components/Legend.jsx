import { Card } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import { grassColor } from '@/game/render'
import { ChevronDown, Flower2 } from 'lucide-react'
import { useState } from 'react'

const RAMP = [0.02, 0.14, 0.3, 0.5, 0.72, 0.9, 1]

export function Legend({ snap }) {
  const [open, setOpen] = useState(true)
  const shown = open && snap.mode !== 'sow'
  return (
    <Card className="absolute bottom-4 left-4 z-20 w-[288px] gap-0 border-border/60 bg-card/90 p-0 shadow-lg backdrop-blur-md">
      <button onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between px-3.5 py-2.5 text-left transition hover:bg-accent/40">
        <span className="text-[10px] font-medium uppercase tracking-widest text-muted-foreground">Legend</span>
        <ChevronDown className={`size-3.5 text-muted-foreground transition-transform ${shown ? '' : '-rotate-90'}`} />
      </button>
      {shown && (
        <>
          <Separator />
          <div className="px-3.5 py-3">
            <div className="mb-1 flex overflow-hidden rounded-[3px] ring-1 ring-inset ring-white/10">
              {RAMP.map((v) => <span key={v} className="h-3 flex-1" style={{ background: grassColor(v) }} />)}
            </div>
            <div className="text-[10px] text-muted-foreground">growing → grown · brighter pays more</div>
            <div className="mt-2 flex items-start gap-1.5 text-[10px] leading-snug text-muted-foreground">
              <Flower2 className="mt-px size-3 shrink-0 text-lime-300" />
              Some species only prime at a certain time or weather. In their prime they pay far more, and shed most of their seed.
            </div>
            <div className="mt-2 text-[10px] leading-snug text-muted-foreground">
              The field shows ripeness only. Switch to Sow to see which species is where.
            </div>

            <Separator className="my-3" />
            <div className="space-y-1 text-[10px] leading-relaxed text-muted-foreground">
              <Key k="drag" v="cut or sow" />
              <Key k="tab" v="swap tool" />
              <Key k="scroll / W S" v="change plot" />
              <Key k="1–9" v="pick species" />
              <Key k="E" v="shop" />
            </div>
          </div>
        </>
      )}
    </Card>
  )
}
function Key({ k, v }) {
  return <div className="flex justify-between gap-3"><span className="text-foreground/70">{k}</span><span>{v}</span></div>
}
