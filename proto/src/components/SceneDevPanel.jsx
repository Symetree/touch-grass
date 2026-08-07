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
import { lotState, setLotBounds, resetLotDefaults } from '@/game/lot.js'
import { isUiHidden, toggleUiHidden, subscribeUiHidden } from '@/lib/uiHide.js'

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

function DevGroup({ title, defaultOpen = false, children }) {
  const [open, setOpen] = useState(defaultOpen)
  const Chev = open ? ChevronDown : ChevronUp
  return (
    <div className="overflow-hidden rounded-md border border-border/40 bg-background/20">
      <button
        type="button"
        className="flex w-full items-center justify-between gap-2 px-2 py-1.5 text-left text-[10px] text-muted-foreground hover:bg-background/40 hover:text-foreground"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        <span>{title}</span>
        <Chev className="size-3 shrink-0" />
      </button>
      {open && (
        <div className="space-y-2 border-t border-border/30 px-2 py-2">
          {children}
        </div>
      )}
    </div>
  )
}

/**
 * Combined camera + terrain scene tuners (?dev). Mirrors DevCheats styling;
 * lives on the right so it does not stack on the left cheat panel.
 */
export function SceneDevPanel({ camera, lookAt, viewRef }) {
  const [open, setOpen] = useState(true)
  const [uiHidden, setUiHiddenState] = useState(() => isUiHidden())
  const [, bump] = useState(0)

  // Keep controls in sync with live camera / plot switches (~10 Hz).
  useEffect(() => {
    const id = setInterval(() => bump((n) => n + 1), 100)
    return () => clearInterval(id)
  }, [])

  useEffect(() => subscribeUiHidden(setUiHiddenState), [])

  // Backtick toggles all game UI (screenshots). Ignore when typing in inputs.
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== '`' && e.code !== 'Backquote') return
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const t = e.target
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return
      e.preventDefault()
      toggleUiHidden()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // Panel hides with the rest of the UI; backtick still restores it.
  if (uiHidden) return null

  const view = viewRef.current
  const terrainEditable = view >= 0 && view < 8
  const isEverglades = view === 2
  const isBackyard = view === 0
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
          <button
            type="button"
            className="flex w-full items-center justify-between rounded-md border border-border/60 bg-background/40 px-2 py-1.5 text-[10px] text-muted-foreground hover:bg-background/70 hover:text-foreground"
            onClick={() => toggleUiHidden()}
          >
            <span>Hide UI</span>
            <kbd className="rounded bg-black/30 px-1.5 py-0.5 font-mono text-[9px] text-amber-200/80">`</kbd>
          </button>

          <Separator />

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

          {isBackyard && (
            <>
              <Separator />
              <div>
                <div className="mb-1.5 flex items-center justify-between text-[10px] text-muted-foreground">
                  <span>Lot zones</span>
                  <button
                    type="button"
                    className="text-[9px] text-amber-200/80 hover:text-amber-100"
                    onClick={() => {
                      resetLotDefaults()
                      bump((n) => n + 1)
                    }}
                  >
                    reset
                  </button>
                </div>
                <div className="max-h-[min(52vh,420px)] space-y-1.5 overflow-y-auto pr-0.5">
                  <DevGroup title="Street & sidewalk">
                    <DevSlider
                      label="Sw X0"
                      value={lotState.sidewalkMinX}
                      min={8}
                      max={24}
                      step={0.5}
                      onChange={(v) => {
                        setLotBounds({ sidewalkMinX: Math.min(v, lotState.sidewalkMaxX - 0.5) })
                        bump((n) => n + 1)
                      }}
                    />
                    <DevSlider
                      label="Sw X1"
                      value={lotState.sidewalkMaxX}
                      min={12}
                      max={28}
                      step={0.5}
                      onChange={(v) => {
                        const x1 = Math.max(v, lotState.sidewalkMinX + 0.5)
                        setLotBounds({
                          sidewalkMaxX: x1,
                          vergeMaxX: Math.max(lotState.vergeMaxX, x1 + 0.5),
                        })
                        bump((n) => n + 1)
                      }}
                    />
                    <DevSlider
                      label="Verge"
                      value={lotState.vergeMaxX}
                      min={14}
                      max={32}
                      step={0.5}
                      onChange={(v) => {
                        setLotBounds({
                          vergeMaxX: Math.min(
                            Math.max(v, lotState.sidewalkMaxX + 0.5),
                            lotState.kerbMaxX - 0.25,
                          ),
                        })
                        bump((n) => n + 1)
                      }}
                    />
                    <DevSlider
                      label="Kerb"
                      value={lotState.kerbMaxX}
                      min={20}
                      max={36}
                      step={0.5}
                      onChange={(v) => {
                        setLotBounds({
                          kerbMaxX: Math.max(v, lotState.vergeMaxX + 0.25),
                          roadMaxX: Math.max(lotState.roadMaxX, v + 2),
                        })
                        bump((n) => n + 1)
                      }}
                    />
                  </DevGroup>

                  <DevGroup title="Driveway">
                    <DevSlider
                      label="Drv Z0"
                      value={lotState.driveMinZ}
                      min={-70}
                      max={-20}
                      step={0.5}
                      onChange={(v) => {
                        setLotBounds({ driveMinZ: Math.min(v, lotState.driveMaxZ - 1) })
                        bump((n) => n + 1)
                      }}
                    />
                    <DevSlider
                      label="Drv Z1"
                      value={lotState.driveMaxZ}
                      min={-60}
                      max={-10}
                      step={0.5}
                      onChange={(v) => {
                        setLotBounds({ driveMaxZ: Math.max(v, lotState.driveMinZ + 1) })
                        bump((n) => n + 1)
                      }}
                    />
                  </DevGroup>

                  <DevGroup title="Apron">
                    <DevSlider
                      label="Apron X"
                      value={lotState.apronX}
                      min={10}
                      max={36}
                      step={0.2}
                      onChange={(v) => {
                        setLotBounds({ apronX: Math.min(v, lotState.kerbMaxX) })
                        bump((n) => n + 1)
                      }}
                    />
                    <DevSlider
                      label="Apron far Z"
                      value={lotState.apronFarZ}
                      min={-90}
                      max={-40}
                      step={0.2}
                      onChange={(v) => {
                        setLotBounds({ apronFarZ: Math.min(v, lotState.apronKneeZ) })
                        bump((n) => n + 1)
                      }}
                    />
                    <DevSlider
                      label="Apron knee Z"
                      value={lotState.apronKneeZ}
                      min={-90}
                      max={-40}
                      step={0.2}
                      onChange={(v) => {
                        setLotBounds({
                          apronKneeZ: Math.min(
                            Math.max(v, lotState.apronFarZ),
                            lotState.apronNearZ,
                          ),
                        })
                        bump((n) => n + 1)
                      }}
                    />
                    <DevSlider
                      label="Apron near Z"
                      value={lotState.apronNearZ}
                      min={-90}
                      max={-30}
                      step={0.2}
                      onChange={(v) => {
                        setLotBounds({ apronNearZ: Math.max(v, lotState.apronKneeZ) })
                        bump((n) => n + 1)
                      }}
                    />
                  </DevGroup>

                  <DevGroup title="Pavement detail">
                    <DevSlider
                      label="Joint ink"
                      value={lotState.jointInk}
                      min={0}
                      max={1}
                      step={0.02}
                      onChange={(v) => {
                        setLotBounds({ jointInk: v })
                        bump((n) => n + 1)
                      }}
                    />
                    <DevSlider
                      label="Wing shade"
                      value={lotState.wingShade}
                      min={0.5}
                      max={1}
                      step={0.01}
                      onChange={(v) => {
                        setLotBounds({ wingShade: v })
                        bump((n) => n + 1)
                      }}
                    />
                  </DevGroup>

                  <DevGroup title="Mown lawn">
                    <DevSlider
                      label="Mow height"
                      value={lotState.mowHeight}
                      min={0.12}
                      max={0.9}
                      step={0.02}
                      onChange={(v) => {
                        setLotBounds({ mowHeight: v })
                        bump((n) => n + 1)
                      }}
                    />
                    <DevSlider
                      label="Stripe ±"
                      value={lotState.mowStripe}
                      min={0}
                      max={0.35}
                      step={0.01}
                      onChange={(v) => {
                        setLotBounds({ mowStripe: v })
                        bump((n) => n + 1)
                      }}
                    />
                    <DevSlider
                      label="Stripe w"
                      value={lotState.mowStripeW}
                      min={1}
                      max={10}
                      step={0.25}
                      onChange={(v) => {
                        setLotBounds({ mowStripeW: v })
                        bump((n) => n + 1)
                      }}
                    />
                    <DevSlider
                      label="Mow lay"
                      value={lotState.mowLay}
                      min={0}
                      max={1.6}
                      step={0.05}
                      onChange={(v) => {
                        setLotBounds({ mowLay: v })
                        bump((n) => n + 1)
                      }}
                    />
                    <DevSlider
                      label="Turf lift"
                      value={lotState.mowTurf}
                      min={1}
                      max={5}
                      step={0.1}
                      onChange={(v) => {
                        setLotBounds({ mowTurf: v })
                        bump((n) => n + 1)
                      }}
                    />
                  </DevGroup>
                </div>
                <div className="mt-1 font-mono text-[8px] text-muted-foreground/70">
                  {`sw ${lotState.sidewalkMinX}→${lotState.sidewalkMaxX} · verge→${lotState.vergeMaxX} · kerb ${lotState.kerbMaxX} · drv ${lotState.driveMinZ}→${lotState.driveMaxZ}`}
                </div>
                <div className="font-mono text-[8px] text-muted-foreground/70">
                  {`apron (${lotState.kerbMaxX},${lotState.apronFarZ}) → (${lotState.apronX},${lotState.apronKneeZ}) → (${lotState.apronX},${lotState.apronNearZ})`}
                </div>
                <div className="font-mono text-[8px] text-muted-foreground/70">
                  {`wing (${lotState.sidewalkMaxX},${lotState.driveMinZ}) → (${lotState.apronX - (lotState.kerbMaxX - lotState.vergeMaxX)},${lotState.apronKneeZ})`}
                </div>
                <div className="font-mono text-[8px] text-muted-foreground/70">
                  {`mow ${lotState.mowHeight}u · ${lotState.mowStripeW}u bands ±${lotState.mowStripe} · lay ${lotState.mowLay} · turf ${lotState.mowTurf}`}
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </Card>
  )
}
