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
  setCylRadius,
  setCylAxisY,
  setCylOpenZ,
  TIANGONG_CYL_RADIUS_DEFAULT,
  TIANGONG_CYL_AXIS_Y_DEFAULT,
  TIANGONG_CYL_OPEN_Z_DEFAULT,
} from '@/three/terrain.js'
import { lotState, setLotBounds, resetLotDefaults } from '@/game/lot.js'
import { trayState, setTrayBounds, resetTrayDefaults } from '@/game/tiangong.js'
import {
  earthState,
  setEarthBounds,
  resetEarthDefaults,
} from '@/three/earthWindow.js'
import { TIANGONG_VIEW, tiangongCamState } from '@/three/scene.js'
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

/** Collapsible slider section — keeps the scene panel short. */
function DevGroup({ title, open, onToggle, trailing, children }) {
  const Chev = open ? ChevronDown : ChevronUp
  return (
    <div>
      <button
        type="button"
        className="mb-1.5 flex w-full items-center justify-between gap-2 text-left text-[10px] text-muted-foreground hover:text-foreground"
        onClick={onToggle}
        aria-expanded={open}
      >
        <span className="font-medium uppercase tracking-wider">{title}</span>
        <div className="flex items-center gap-2">
          {trailing}
          <Chev className="size-3 shrink-0 opacity-70" />
        </div>
      </button>
      {open && children}
    </div>
  )
}

/**
 * Combined camera + terrain scene tuners (?dev). Mirrors DevCheats styling;
 * lives on the right so it does not stack on the left cheat panel.
 */
export function SceneDevPanel({ camera, lookAt, viewRef, perfRef }) {
  const [open, setOpen] = useState(true)
  const [uiHidden, setUiHiddenState] = useState(() => isUiHidden())
  const [, bump] = useState(0)
  // Accordion sections — only plot-relevant groups start open.
  const [camOpen, setCamOpen] = useState(false)
  const [terrainOpen, setTerrainOpen] = useState(false)
  const [labOpen, setLabOpen] = useState(true)
  const [lawnOpen, setLawnOpen] = useState(true)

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
  const isTiangong = view === TIANGONG_VIEW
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
  const perf = perfRef?.current ?? {}

  const setCam = (apply) => {
    apply()
    camera.lookAt(lookAt)
    bump((n) => n + 1)
  }

  const Chev = open ? ChevronDown : ChevronUp
  const fps = perf.instantFps ?? 0
  const avgFps = perf.avgFps ?? 0
  const fpsLabel = fps > 0 ? String(fps) : '—'
  const avgLabel = avgFps > 0 ? String(avgFps) : '—'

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
        <div className="flex items-center gap-2">
          <span className="font-mono text-[13px] font-semibold tabular-nums text-lime-200">
            {fpsLabel}
            <span className="ml-0.5 text-[10px] font-normal text-lime-200/70">fps</span>
          </span>
          <Chev className="size-3.5 shrink-0 text-muted-foreground" />
        </div>
      </button>

      <div className="mt-1.5 space-y-0.5 border-b border-border/40 pb-2 font-mono text-[10px] tabular-nums text-muted-foreground">
        <div className="flex justify-between gap-2">
          <span>frame {(perf.frameMs ?? 0).toFixed(1)}ms</span>
          <span>avg {avgLabel} fps</span>
        </div>
        <div className="text-muted-foreground/75">
          js {(perf.jsMs ?? 0).toFixed(1)}ms · gpu {(perf.gpuMs ?? 0).toFixed(1)}ms
        </div>
      </div>

      {open && (
        <div className="mt-2 max-h-[min(70vh,520px)] space-y-2 overflow-y-auto">
          <button
            type="button"
            className="flex w-full items-center justify-between rounded-md border border-border/60 bg-background/40 px-2 py-1.5 text-[10px] text-muted-foreground hover:bg-background/70 hover:text-foreground"
            onClick={() => toggleUiHidden()}
          >
            <span>Hide UI</span>
            <kbd className="rounded bg-black/30 px-1.5 py-0.5 font-mono text-[9px] text-amber-200/80">`</kbd>
          </button>

          <Separator />

          <DevGroup title="Camera" open={camOpen} onToggle={() => setCamOpen((v) => !v)}>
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
                  if (view === TIANGONG_VIEW) tiangongCamState.fov = v
                })}
              />
              <DevSlider
                label="Cam Y"
                value={camY}
                min={1}
                max={60}
                step={0.5}
                onChange={(v) => setCam(() => {
                  camera.position.y = v
                  if (view === TIANGONG_VIEW) tiangongCamState.camY = v
                })}
              />
              <DevSlider
                label="Cam Z"
                value={camZ}
                min={-40}
                max={30}
                step={0.5}
                onChange={(v) => setCam(() => {
                  camera.position.z = v
                  if (view === TIANGONG_VIEW) tiangongCamState.camZ = v
                })}
              />
              <DevSlider
                label="At Y"
                value={atY}
                min={-10}
                max={60}
                step={0.5}
                onChange={(v) => setCam(() => {
                  lookAt.y = v
                  if (view === TIANGONG_VIEW) tiangongCamState.lookY = v
                })}
              />
              <DevSlider
                label="At Z"
                value={atZ}
                min={-100}
                max={0}
                step={0.5}
                onChange={(v) => setCam(() => {
                  lookAt.z = v
                  if (view === TIANGONG_VIEW) tiangongCamState.lookZ = v
                })}
              />
            </div>
            <div className="mt-2 break-all font-mono text-[9px] leading-snug text-muted-foreground/80">
              {`pos(${camera.position.x.toFixed(1)}, ${camY.toFixed(1)}, ${camZ.toFixed(1)}) `}
              {`lookAt(${lookAt.x.toFixed(1)}, ${atY.toFixed(1)}, ${atZ.toFixed(1)}) `}
              {`fov:${fov.toFixed(1)}`}
            </div>
          </DevGroup>

          <Separator />

          <DevGroup
            title={`Terrain · ${plotLabel}`}
            open={terrainOpen}
            onToggle={() => setTerrainOpen((v) => !v)}
          >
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
          </DevGroup>

          {isTiangong && (
            <>
              <Separator />
              <DevGroup
                title="Lab · cylinder"
                open={labOpen}
                onToggle={() => setLabOpen((v) => !v)}
                trailing={(
                  <button
                    type="button"
                    className="text-[9px] text-amber-200/80 hover:text-amber-100"
                    onClick={(e) => {
                      e.stopPropagation()
                      resetTrayDefaults()
                      resetEarthDefaults()
                      setCylRadius(TIANGONG_CYL_RADIUS_DEFAULT)
                      setCylAxisY(TIANGONG_CYL_AXIS_Y_DEFAULT)
                      setCylOpenZ(TIANGONG_CYL_OPEN_Z_DEFAULT)
                      bump((n) => n + 1)
                    }}
                  >
                    reset
                  </button>
                )}
              >
                <div className="space-y-2">
                  <DevSlider
                    label="Cyl R"
                    value={terrainState.cylRadius}
                    min={8}
                    max={45}
                    step={0.1}
                    onChange={(v) => { setCylRadius(v); bump((n) => n + 1) }}
                  />
                  <DevSlider
                    label="Axis Y"
                    value={terrainState.cylAxisY}
                    min={2}
                    max={40}
                    step={0.1}
                    onChange={(v) => { setCylAxisY(v); bump((n) => n + 1) }}
                  />
                  <DevSlider
                    label="Open Z"
                    value={terrainState.cylOpenZ}
                    min={-55}
                    max={-12}
                    step={0.1}
                    onChange={(v) => { setCylOpenZ(v); bump((n) => n + 1) }}
                  />
                  <DevSlider
                    label="Spin"
                    value={trayState.spinSpeed}
                    min={0}
                    max={0.8}
                    step={0.01}
                    onChange={(v) => { setTrayBounds({ spinSpeed: v }); bump((n) => n + 1) }}
                  />
                  <label className="flex items-center gap-2 text-[10px] text-muted-foreground">
                    <span className="w-10 shrink-0">Align</span>
                    <button
                      type="button"
                      className="rounded-md border border-border/60 bg-background/40 px-2 py-1 text-[10px] hover:bg-background/70"
                      onClick={() => {
                        setTrayBounds({ alignToTerrain: trayState.alignToTerrain ? 0 : 1 })
                        bump((n) => n + 1)
                      }}
                    >
                      {trayState.alignToTerrain ? 'surface' : 'world-up'}
                    </button>
                  </label>
                  <DevSlider
                    label="Lean"
                    value={trayState.leanScale}
                    min={1}
                    max={5}
                    step={0.1}
                    onChange={(v) => { setTrayBounds({ leanScale: v }); bump((n) => n + 1) }}
                  />
                  <DevSlider
                    label="Pitch X"
                    value={trayState.pitchX}
                    min={2}
                    max={16}
                    step={0.25}
                    onChange={(v) => { setTrayBounds({ pitchX: v }); bump((n) => n + 1) }}
                  />
                  <DevSlider
                    label="Gap X"
                    value={trayState.gapX}
                    min={0.2}
                    max={4}
                    step={0.1}
                    onChange={(v) => { setTrayBounds({ gapX: v }); bump((n) => n + 1) }}
                  />
                  <DevSlider
                    label="Pitch Z"
                    value={trayState.pitchZ}
                    min={2}
                    max={16}
                    step={0.25}
                    onChange={(v) => { setTrayBounds({ pitchZ: v }); bump((n) => n + 1) }}
                  />
                  <DevSlider
                    label="Gap Z"
                    value={trayState.gapZ}
                    min={0}
                    max={4}
                    step={0.1}
                    onChange={(v) => { setTrayBounds({ gapZ: v }); bump((n) => n + 1) }}
                  />
                  <DevSlider
                    label="Earth Z"
                    value={earthState.z}
                    min={-180}
                    max={-55}
                    step={1}
                    onChange={(v) => { setEarthBounds({ z: v }); bump((n) => n + 1) }}
                  />
                  <DevSlider
                    label="Earth R"
                    value={earthState.radius}
                    min={8}
                    max={100}
                    step={1}
                    onChange={(v) => { setEarthBounds({ radius: v }); bump((n) => n + 1) }}
                  />
                  <DevSlider
                    label="Off X"
                    value={earthState.offsetX}
                    min={-40}
                    max={40}
                    step={1}
                    onChange={(v) => { setEarthBounds({ offsetX: v }); bump((n) => n + 1) }}
                  />
                  <DevSlider
                    label="Off Y"
                    value={earthState.offsetY}
                    min={-40}
                    max={40}
                    step={1}
                    onChange={(v) => { setEarthBounds({ offsetY: v }); bump((n) => n + 1) }}
                  />
                  <DevSlider
                    label="E.spin"
                    value={earthState.spin}
                    min={0}
                    max={0.008}
                    step={0.0001}
                    format={(v) => v.toFixed(4)}
                    onChange={(v) => { setEarthBounds({ spin: v }); bump((n) => n + 1) }}
                  />
                </div>
              </DevGroup>
            </>
          )}

          {isBackyard && (
            <>
              <Separator />
              <DevGroup
                title="Mown lawn"
                open={lawnOpen}
                onToggle={() => setLawnOpen((v) => !v)}
                trailing={(
                  <button
                    type="button"
                    className="text-[9px] text-amber-200/80 hover:text-amber-100"
                    onClick={(e) => {
                      e.stopPropagation()
                      resetLotDefaults()
                      bump((n) => n + 1)
                    }}
                  >
                    reset
                  </button>
                )}
              >
                <div className="space-y-2">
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
                </div>
                <div className="mt-1 font-mono text-[8px] text-muted-foreground/70">
                  {`mow ${lotState.mowHeight}u · ${lotState.mowStripeW}u bands ±${lotState.mowStripe} · lay ${lotState.mowLay} · turf ${lotState.mowTurf}`}
                </div>
              </DevGroup>
            </>
          )}
        </div>
      )}
    </Card>
  )
}
