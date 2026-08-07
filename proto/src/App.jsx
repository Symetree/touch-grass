import { useEffect, useRef, useState, useCallback } from 'react'
import { createGame } from '@/game/core'
import { SPECIES, CFG, PLOTS } from '@/game/config'
import { GrassCanvas } from '@/components/GrassCanvas'
import { Hud } from '@/components/Hud'
import { Shop } from '@/components/Shop'
import { Research } from '@/components/Research'
import { CellInspector } from '@/components/CellInspector'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { toast } from 'sonner'
import { fmt, fmtDur } from '@/lib/fmt'
import { ShoppingBag, FlaskConical, RotateCcw, ChevronUp, ChevronDown, Coins } from 'lucide-react'
import { DevCheats } from '@/components/DevCheats'
import { isUiHidden, subscribeUiHidden, toggleUiHidden } from '@/lib/uiHide'

// Three.js grass is the default field view. `?dev` still gates TOD/weather
// and perf panels inside the scene.
const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null
const SCENE_DEV_MODE = params?.has('dev') ?? false

export default function App() {
  const gameRef = useRef(null)
  const inspectRef = useRef(null)
  const grassCanvasRef = useRef(null)
  const [snap, setSnap] = useState(null)
  const [shopOpen, setShopOpen] = useState(false)
  const [researchOpen, setResearchOpen] = useState(false)
  const [resetArmed, setResetArmed] = useState(false)
  const [uiHidden, setUiHidden] = useState(() => isUiHidden())

  useEffect(() => subscribeUiHidden(setUiHidden), [])

  // Backtick hide-UI works even when SceneDevPanel isn't mounted (non-?dev).
  useEffect(() => {
    if (SCENE_DEV_MODE) return undefined // SceneDevPanel owns the shortcut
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

  const sync = useCallback(() => {
    if (gameRef.current) setSnap(gameRef.current.snapshot())
  }, [])

  const onBuyField = useCallback(() => {
    const G = gameRef.current
    if (!G) return false
    if (G.actions.buyField()) {
      toast(`${PLOTS[G.S.run.view].name} is yours.`, { description: PLOTS[G.S.run.view].blurb })
      sync()
      return true
    }
    toast('Not enough coins')
    sync()
    return false
  }, [sync])

  useEffect(() => {
    const G = createGame({ storage: window.localStorage, width: innerWidth, height: innerHeight })
    gameRef.current = G
    window.__G = G
    // Field brush is owned by the 3D UV path — never set mouse.down for cuts.
    G.setUVBrush(true)
    const away = G.load()
    G.resize(innerWidth, innerHeight)
    setSnap(G.snapshot())

    if (away) {
      toast(`Away ${fmtDur(away.secs)}`, { description: `Machines banked ${fmt(away.gained)} — scroll to your plots to collect.` })
    } else if (G.S.meta.firstRun) {
      G.S.meta.firstRun = false
      toast('Drag to cut grass', { description: 'Brighter grass is worth more. Press Tab to sow, E for the shop.' })
    }

    // Step 2: sim on wall-clock so companion mode keeps running in a hidden tab
    // (§14 / §30.5). rAF is render + UI only.
    const SIM_MS = 40
    let lastSim = Date.now()
    const simIv = setInterval(() => {
      const now = Date.now()
      const dt = Math.min((now - lastSim) / 1000, 0.1)
      lastSim = now
      G.step(dt)

      for (const i of G.checkDiscoveries()) {
        const sp = SPECIES[i]
        toast(`Found — ${sp.name}`, { description: sp.role, duration: 9000 })
      }
      if (!G.S.meta.taughtSow && G.S.meta.totalCut > 320) {
        G.S.meta.taughtSow = true
        toast('Cutting keeps the plant', {
          description:
            'Grass grows back as itself, free — you never have to re-sow. Sowing is only for changing what a patch grows. ' +
            'Tab to sow; seed is spent as you drag.',
          duration: 10000,
        })
      }
    }, SIM_MS)

    let raf, snapAcc = 0, lastDraw = performance.now()
    let onResizeMotes = null
    const motesCanvas = document.createElement('canvas')
    motesCanvas.className = 'pointer-events-none absolute inset-0 z-30'
    motesCanvas.style.width = '100%'
    motesCanvas.style.height = '100%'
    const motesHost = document.getElementById('motes-host')
    const mctx = motesCanvas.getContext('2d')
    if (motesHost) {
      motesHost.appendChild(motesCanvas)
      onResizeMotes = () => {
        const dpr = Math.min(devicePixelRatio || 1, 2)
        motesCanvas.width = Math.floor(innerWidth * dpr)
        motesCanvas.height = Math.floor(innerHeight * dpr)
        mctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      }
      onResizeMotes()
      addEventListener('resize', onResizeMotes)
    }

    const loop = (t) => {
      raf = requestAnimationFrame(loop)
      if (document.hidden) return

      const dt = Math.min((t - lastDraw) / 1000, 0.1)
      lastDraw = t
      grassCanvasRef.current?.tick(G)

      // Coin motes — wall-clock pop → hold → fly to the coin chip
      if (motesHost && mctx) {
        mctx.clearRect(0, 0, innerWidth, innerHeight)
        const nowMs = performance.now()
        for (const m of G.motes) {
          const { x, y, a, r } = G.moteFrame(m, nowMs)
          if (a <= 0.02) continue
          mctx.fillStyle = `rgba(242,217,139,${a})`
          mctx.beginPath(); mctx.arc(x, y, r, 0, Math.PI * 2); mctx.fill()
        }
      }

      const el = inspectRef.current
      if (el) {
        const w = 214, h = 190, pad = 18
        const x = G.mouse.x + pad + w > innerWidth ? G.mouse.x - w - pad : G.mouse.x + pad
        const y = G.mouse.y + pad + h > innerHeight ? G.mouse.y - h - pad : G.mouse.y + pad
        el.style.transform = `translate3d(${Math.max(4, x)}px, ${Math.max(4, y)}px, 0)`
        el.style.opacity = G.isBrushing() || G.turn > 0 ? '0' : '1'
      }

      snapAcc += dt
      if (snapAcc > 0.1) { snapAcc = 0; setSnap(G.snapshot()) }
    }
    raf = requestAnimationFrame(loop)

    const saveIv = setInterval(() => G.save(), 5000)
    const onResize = () => G.resize(innerWidth, innerHeight)
    onResize()
    addEventListener('resize', onResize)
    addEventListener('beforeunload', G.save)
    return () => {
      cancelAnimationFrame(raf)
      clearInterval(simIv)
      clearInterval(saveIv)
      removeEventListener('resize', onResize); removeEventListener('beforeunload', G.save)
      if (onResizeMotes) removeEventListener('resize', onResizeMotes)
      motesCanvas.remove()
      G.save()
    }
  }, [])

  useEffect(() => {
    const onKey = (e) => {
      const G = gameRef.current
      if (!G) return
      const k = e.key.toLowerCase()
      if (e.key === 'Tab') { e.preventDefault(); G.actions.cycleMode() }
      else if (k === 'e') { e.preventDefault(); setShopOpen((v) => !v) }
      else if (k === 'r') { e.preventDefault(); setResearchOpen((v) => !v) }
      else if (k === 'w' || e.key === 'ArrowUp') { e.preventDefault(); G.actions.gotoField(G.S.run.view - 1) }
      else if (k === 's' || e.key === 'ArrowDown') { e.preventDefault(); G.actions.gotoField(G.S.run.view + 1) }
      else if (e.key >= '1' && e.key <= '9') G.actions.armSeedNth(+e.key)
      else return
      sync()
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [sync])

  useEffect(() => {
    let lock = 0
    const onWheel = (e) => {
      const G = gameRef.current
      if (!G || shopOpen || researchOpen || Math.abs(e.deltaY) < 8) return
      if (e.target instanceof Element && e.target.closest('[data-slot=scroll-area-viewport]')) return
      if (performance.now() < lock) return
      lock = performance.now() + CFG.scrollSec * 1000 * 0.9
      G.actions.gotoField(G.S.run.view + (e.deltaY > 0 ? 1 : -1))
      sync()
    }
    addEventListener('wheel', onWheel, { passive: true })
    return () => removeEventListener('wheel', onWheel)
  }, [shopOpen, researchOpen, sync])

  const act = gameRef.current?.actions
  const wrap = (fn) => (...a) => { const r = fn?.(...a); sync(); return r }
  const actions = act && {
    buyUpgrade: wrap(act.buyUpgrade), buySeed: wrap(act.buySeed),
    buyTrunk: wrap(act.buyTrunk), buyNode: wrap(act.buyNode), buyCrown: wrap(act.buyCrown),
    buySpecies: wrap(act.buySpecies), buyMachine: wrap(act.buyMachine),
    buyCounter: wrap(act.buyCounter),
    setCfg: wrap(act.setCfg),
    forcePhase: wrap(act.forcePhase),
    forceWeather: wrap(act.forceWeather),
    clearForceClock: wrap(act.clearForceClock),
    addCoins: wrap(act.addCoins),
    unlockAllSpecies: wrap(act.unlockAllSpecies),
  }
  const cursor = snap?.mode === 'sow' ? 'cursor-cell' : 'cursor-crosshair'

  return (
    <TooltipProvider delayDuration={200}>
      <div className="relative h-screen w-screen overflow-hidden bg-[#080b08]">
        <GrassCanvas
          ref={grassCanvasRef}
          devMode={SCENE_DEV_MODE}
          className={cursor}
          onBuyField={onBuyField}
        />
        <div id="motes-host" className="pointer-events-none absolute inset-0 z-30" />

        {snap && !uiHidden && (
          <>
            <Hud snap={snap}
              onArm={(i) => { act.armSeed(i); sync() }}
              onMode={(m) => { act.setMode(m); sync() }}
              onPauseAll={(p) => { act.pauseAllHere(p); sync() }}
              onGather={() => { act.gatherMachinesHere(); sync() }} />

            <div className="absolute right-4 top-4 z-20 flex items-center gap-1 rounded-lg border border-border/60 bg-card/90 p-1 shadow-lg backdrop-blur-md">
              <Button size="sm" variant="default" className="h-7 gap-1.5 px-2.5" onClick={() => setShopOpen(true)}>
                <ShoppingBag className="size-3.5" /> Shop
                <kbd className="ml-0.5 rounded bg-black/25 px-1 text-[9px] opacity-70">E</kbd>
              </Button>
              <Button size="sm" variant="secondary" className="h-7 gap-1.5 px-2.5" onClick={() => setResearchOpen(true)}>
                <FlaskConical className="size-3.5" /> Research
                <kbd className="ml-0.5 rounded bg-black/25 px-1 text-[9px] opacity-70">R</kbd>
              </Button>
              <Separator orientation="vertical" className="mx-0.5 !h-5" />
              <Button size="sm" variant={resetArmed ? 'destructive' : 'ghost'} className="h-7 gap-1.5 px-2.5"
                onClick={() => {
                  if (!resetArmed) { setResetArmed(true); setTimeout(() => setResetArmed(false), 3000); return }
                  act.reset(); setResetArmed(false); sync()
                  toast('Reset', { description: 'Back to the Backyard.' })
                }}>
                <RotateCcw className="size-3.5" /> {resetArmed ? 'Sure?' : 'Reset'}
              </Button>
            </div>

            <div className="absolute right-4 top-1/2 z-20 flex -translate-y-1/2 flex-col items-center gap-1.5 rounded-full border border-border/50 bg-card/70 px-2 py-2.5 backdrop-blur-md">
              <button
                type="button"
                className={`p-0.5 ${snap.view > 0 ? 'opacity-60 hover:opacity-100' : 'opacity-15'}`}
                disabled={snap.view <= 0}
                onClick={() => { act.gotoField(snap.view - 1); sync() }}
                aria-label="Previous plot"
              >
                <ChevronUp className="size-3.5" />
              </button>
              {Array.from({ length: Math.min(snap.ownedCount + 1, snap.maxPlots) }, (_, i) => (
                <button
                  key={i}
                  type="button"
                  className={['size-2 rounded-full border',
                    i === snap.view ? 'border-lime-200 bg-lime-200' : '',
                    i < snap.ownedCount ? 'border-white/45' : 'border-dashed border-white/25'].join(' ')}
                  onClick={() => { act.gotoField(i); sync() }}
                  aria-label={`Plot ${i + 1}`}
                />
              ))}
              <button
                type="button"
                className={`p-0.5 ${snap.view < snap.ownedCount && snap.view < snap.maxPlots - 1 ? 'opacity-60 hover:opacity-100' : 'opacity-15'}`}
                disabled={!(snap.view < snap.ownedCount && snap.view < snap.maxPlots - 1)}
                onClick={() => { act.gotoField(snap.view + 1); sync() }}
                aria-label="Next plot"
              >
                <ChevronDown className="size-3.5" />
              </button>
              <span className="mt-1 text-[10px] opacity-60">{snap.view + 1}/{snap.maxPlots}</span>
            </div>

            {snap.view >= snap.ownedCount && snap.turn === 0 && snap.nextPlot && (
              <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
                <div className="flex max-w-sm flex-col items-center gap-3 rounded-xl border border-border/60 bg-card/90 px-10 py-7 text-center shadow-xl backdrop-blur-md">
                  <div className="text-[10px] uppercase tracking-widest text-muted-foreground">Unclaimed</div>
                  <div className="text-xl font-medium">{snap.nextPlot.name}</div>
                  <div className="text-[11px] italic text-muted-foreground">{snap.nextPlot.blurb}</div>
                  <div className="flex items-center gap-1.5 text-lg tabular-nums text-amber-200">
                    <Coins className="size-4 text-amber-300" />{fmt(snap.costs.land)}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {snap.coins >= snap.costs.land ? 'click anywhere to buy' : `you have ${fmt(snap.coins)}`}
                  </div>
                </div>
              </div>
            )}

            <CellInspector ref={inspectRef} hover={snap.hover} mode={snap.mode} />
            <Shop open={shopOpen} onOpenChange={setShopOpen} snap={snap} actions={actions} />
            <Research open={researchOpen} onOpenChange={setResearchOpen} snap={snap} actions={actions} />
            {SCENE_DEV_MODE && <DevCheats snap={snap} actions={actions} />}
          </>
        )}
        {!uiHidden && <Toaster position="top-center" />}
      </div>
    </TooltipProvider>
  )
}
