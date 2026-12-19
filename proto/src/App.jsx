import { useEffect, useRef, useState, useCallback } from 'react'
import { createGame } from '@/game/core'
import { SPECIES, PLOTS, CFG } from '@/game/config'
import { GrassCanvas } from '@/components/GrassCanvas'
import { Hud } from '@/components/Hud'
import { Shop } from '@/components/Shop'
import { CellInspector } from '@/components/CellInspector'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { toast } from 'sonner'
import { fmt, fmtDur } from '@/lib/fmt'
import { Coins } from 'lucide-react'
import { DevCheats } from '@/components/DevCheats'
import { ModeBar } from '@/components/ModeBar'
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
  const [shopTab, setShopTab] = useState('seed')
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
    const G = createGame({
      storage: window.localStorage,
      width: innerWidth,
      height: innerHeight,
      devMode: SCENE_DEV_MODE,
    })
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
      else if (k === 'e') {
        e.preventDefault()
        if (shopOpen && shopTab === 'research') {
          setShopTab('seed')
        } else {
          setShopTab('seed')
          setShopOpen((v) => !v)
        }
      }
      else if (k === 'r') {
        e.preventDefault()
        if (shopOpen && shopTab === 'research') {
          setShopOpen(false)
        } else {
          setShopTab('research')
          setShopOpen(true)
        }
      }
      else return
      sync()
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [sync, shopOpen, shopTab])

  // Silent plot scroll — no rail UI; wheel still steps owned/unclaimed views.
  useEffect(() => {
    let lock = 0
    const onWheel = (e) => {
      const G = gameRef.current
      if (!G || shopOpen || Math.abs(e.deltaY) < 8) return
      if (e.target instanceof Element) {
        // Don't steal scroll from shop lists, seed picker, plot menu, or panels.
        if (e.target.closest([
          '[data-slot=scroll-area-viewport]',
          '[data-slot=dropdown-menu-content]',
          '[data-slot=popover-content]',
          '[data-slot=dialog-content]',
          '[role=listbox]',
        ].join(','))) return
      }
      if (performance.now() < lock) return
      lock = performance.now() + CFG.scrollSec * 1000 * 0.9
      G.actions.gotoField(G.S.run.view + (e.deltaY > 0 ? 1 : -1))
      sync()
    }
    addEventListener('wheel', onWheel, { passive: true })
    return () => removeEventListener('wheel', onWheel)
  }, [shopOpen, sync])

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
    setTimeScale: wrap(act.setTimeScale),
    addCoins: wrap(act.addCoins),
    unlockAllSpecies: wrap(act.unlockAllSpecies),
    reset: wrap(act.reset),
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
              onPauseAll={(p) => { act.pauseAllHere(p); sync() }}
              onGather={() => { act.gatherMachinesHere(); sync() }}
              onGotoField={(i) => { act.gotoField(i); sync() }} />

            <ModeBar
              mode={snap.mode}
              snap={snap}
              onArm={(i) => { act.armSeed(i); sync() }}
              onMode={(m) => { act.setMode(m); sync() }}
              onOpenShop={(tab = 'seed') => { setShopTab(tab); setShopOpen(true) }}
            />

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
            <Shop open={shopOpen} onOpenChange={setShopOpen} snap={snap} actions={actions} initialTab={shopTab} />
            {SCENE_DEV_MODE && <DevCheats snap={snap} actions={actions} />}
          </>
        )}
        {!uiHidden && <Toaster position="top-center" />}
      </div>
    </TooltipProvider>
  )
}
