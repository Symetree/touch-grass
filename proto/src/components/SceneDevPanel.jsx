import { useEffect, useState } from 'react'
import { Card } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import { Slider } from '@/components/ui/slider'
import { ChevronDown, ChevronUp } from 'lucide-react'
import {
  editableAmpForView,
  setAmpForView,
  setWaterLevelForView,
  setPoolDepthForView,
  terrainState,
} from '@/three/terrain.js'

const PANEL = 'border-border/60 bg-card/90 backdrop-blur-md shadow-lg'

function DevSlider({
  label,
  value,
  min,
  max,
  step,
  disabled,
  onChange,
  format = (v) => (Number.isInteger(step) ? String(v) : v.toFixed(step < 0.1 ? 2 : 1)),
}) {
  return (
    <label className={`flex items-center gap-2 text-[10px] text-muted-foreground ${disabled ? 'opacity-40' : ''}`}>
      <span className="w-10 shrink-0">{label}</span>
      <Slider
        className="flex-1"
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        value={[value]}
        onValueChange={([v]) => onChange(v)}
      />
      <input
        type="number"
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        value={format(value)}
        className="h-6 w-14 rounded-md border border-border/60 bg-background/50 px-1.5 text-[10px] tabular-nums text-foreground"
        onChange={(e) => {
          const v = parseFloat(e.target.value)
          if (!Number.isNaN(v)) onChange(v)
        }}
      />
    </label>
  )
}

/**
 * Combined camera + terrain scene tuners (?dev). Mirrors DevCheats styling;
 * lives on the right so it does not stack on the left cheat panel.
 */
export function SceneDevPanel({ camera, lookAt, viewRef }) {
  const [open, setOpen] = useState(true)
  const [, bump] = useState(0)

  // Keep controls in sync with live camera / plot switches (~10 Hz).
  useEffect(() => {
    const id = setInterval(() => bump((n) => n + 1), 100)
    return () => clearInterval(id)
  }, [])

  const view = viewRef.current
  const terrainEditable = view >= 0 && view < 8
  const isEverglades = view === 2
  const amp = editableAmpForView(view) ?? 0
  const plotLabel = [
    'Backyard', 'Normandy', 'Everglades', 'Nullarbor',
    'Svalbard', 'Sinai', 'Chernobyl', 'Tiangong',
  ][view] ?? '—'

  const fov = camera.fov
  const camY = camera.position.y
  const camZ = camera.position.z
  const atY = lookAt.y
  const atZ = lookAt.z

  const setCam = (apply) => {
    apply()
    camera.lookAt(lookAt)
    bump((n) => n + 1)
  }

  const Chev = open ? ChevronDown : ChevronUp

  return (
    <Card
      className={`pointer-events-auto fixed bottom-4 right-4 z-30 w-[280px] gap-0 p-3 ${PANEL}`}
    >
      <button
        type="button"
        className="flex w-full items-center justify-between gap-2 text-left"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        <span className="text-[10px] font-semibold uppercase tracking-widest text-amber-200/90">
          Scene (dev)
        </span>
        <Chev className="size-3.5 shrink-0 text-muted-foreground" />
      </button>

      {open && (
        <div className="mt-2 space-y-3">
          <div>
            <div className="mb-1.5 text-[10px] text-muted-foreground">Camera</div>
            <div className="space-y-2">
              <DevSlider
                label="FOV"
                value={fov}
                min={10}
                max={90}
                step={0.5}
                onChange={(v) => setCam(() => {
                  camera.fov = v
                  camera.updateProjectionMatrix()
                })}
              />
              <DevSlider
                label="Cam Y"
                value={camY}
                min={1}
                max={60}
                step={0.5}
                onChange={(v) => setCam(() => { camera.position.y = v })}
              />
              <DevSlider
                label="Cam Z"
                value={camZ}
                min={-20}
                max={30}
                step={0.5}
                onChange={(v) => setCam(() => { camera.position.z = v })}
              />
              <DevSlider
                label="At Y"
                value={atY}
                min={-10}
                max={20}
                step={0.5}
                onChange={(v) => setCam(() => { lookAt.y = v })}
              />
              <DevSlider
                label="At Z"
                value={atZ}
                min={-80}
                max={0}
                step={0.5}
                onChange={(v) => setCam(() => { lookAt.z = v })}
              />
            </div>
            <div className="mt-2 break-all font-mono text-[9px] leading-snug text-muted-foreground/80">
              {`pos(${camera.position.x.toFixed(1)}, ${camY.toFixed(1)}, ${camZ.toFixed(1)}) `}
              {`lookAt(${lookAt.x.toFixed(1)}, ${atY.toFixed(1)}, ${atZ.toFixed(1)}) `}
              {`fov:${fov.toFixed(1)}`}
            </div>
          </div>

          <Separator />

          <div>
            <div className="mb-1.5 text-[10px] text-muted-foreground">
              Terrain · {plotLabel}
            </div>
            <div className="space-y-2">
              <DevSlider
                label="Amp"
                value={amp}
                min={0}
                max={3}
                step={0.1}
                disabled={!terrainEditable}
                onChange={(v) => {
                  if (!terrainEditable) return
                  setAmpForView(view, v)
                  bump((n) => n + 1)
                }}
              />
              {isEverglades && (
                <>
                  <DevSlider
                    label="Water"
                    value={terrainState.evergladesWaterLevel}
                    min={0}
                    max={0.5}
                    step={0.01}
                    onChange={(v) => {
                      setWaterLevelForView(view, v)
                      bump((n) => n + 1)
                    }}
                  />
                  <DevSlider
                    label="Depth"
                    value={terrainState.evergladesPoolDepth}
                    min={0}
                    max={3}
                    step={0.1}
                    onChange={(v) => {
                      setPoolDepthForView(view, v)
                      bump((n) => n + 1)
                    }}
                  />
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </Card>
  )
}
