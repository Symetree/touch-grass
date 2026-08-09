import { useEffect, useRef, useState } from 'react'

function isNightCond(cond) {
  return !cond.isDay && !cond.isDawn && !cond.isDusk
}

/**
 * Bottom-centre cut / sow bar — frosted pill from index.html's #sw-group.
 * TOD / weather readout stays in Hud (SkyChip); this is mode only + info.
 */
export function ModeBar({ mode, onMode, cond }) {
  const [infoOpen, setInfoOpen] = useState(false)
  const [infoAnim, setInfoAnim] = useState(null) // 'opening' | 'closing' | null
  const infoRef = useRef(null)

  useEffect(() => {
    if (cond) syncModeBarNight(cond)
  }, [cond])

  useEffect(() => {
    const onDocClick = (e) => {
      const card = infoRef.current
      const btn = document.getElementById('btn-info')
      if (!card || card.contains(e.target) || e.target === btn) return
      if (infoOpen || infoAnim === 'opening') closeInfo()
    }
    document.addEventListener('click', onDocClick)
    return () => document.removeEventListener('click', onDocClick)
  }, [infoOpen, infoAnim])

  function openInfo() {
    setInfoAnim('opening')
    setInfoOpen(true)
  }

  function closeInfo() {
    if (!infoOpen && infoAnim !== 'opening') return
    setInfoAnim('closing')
    setInfoOpen(false)
  }

  function onInfoClick(e) {
    e.stopPropagation()
    if (infoAnim === 'closing') {
      setInfoAnim('opening')
      setInfoOpen(true)
      return
    }
    if (infoOpen || infoAnim === 'opening') closeInfo()
    else openInfo()
  }

  function onInfoAnimEnd(e) {
    if (e.animationName === 'cardMorphIn') setInfoAnim(null)
    else if (e.animationName === 'cardMorphOut') setInfoAnim(null)
  }

  const cardVisible = infoOpen || infoAnim === 'opening' || infoAnim === 'closing'

  return (
    <div id="three-toy-ui-root" className="pointer-events-none">
      <div id="sw-group">
        <div
          id="sw-mode"
          className={`sw pointer-events-auto${mode === 'sow' ? ' on' : ''}`}
          role="switch"
          aria-checked={mode === 'sow'}
          aria-label="cut / sow"
          onClick={() => onMode(mode === 'cut' ? 'sow' : 'cut')}
        >
          <div className="sw-track" />
          <div className="sw-icons">
            <div className="sw-icon sw-icon-a" aria-hidden>
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="6" cy="6" r="3" />
                <circle cx="6" cy="18" r="3" />
                <line x1="20" y1="4" x2="8.12" y2="15.88" />
                <line x1="14.47" y1="14.48" x2="20" y2="20" />
                <line x1="8.12" y1="8.12" x2="12" y2="12" />
              </svg>
            </div>
            <div className="sw-icon sw-icon-b" aria-hidden>
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M14 9.536V7a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v11a2 2 0 0 0 4 0v-1a2 2 0 0 1 4 0v1a2 2 0 0 0 4 0V9.5a2.5 2.5 0 0 0-1-2" />
                <path d="M14 9.5V7a4 4 0 0 1 4-4" />
                <path d="M16 2v2" />
                <path d="M19 2v2" />
              </svg>
            </div>
          </div>
        </div>
        <button
          type="button"
          className="ui-btn pointer-events-auto"
          id="btn-info"
          aria-label="Information"
          onClick={onInfoClick}
        >
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none"
            stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10" />
            <path d="M12 16v-4" /><path d="M12 8h.01" />
          </svg>
        </button>
      </div>

      <div
        ref={infoRef}
        id="info-card"
        className={[
          cardVisible ? 'visible' : '',
          infoAnim === 'opening' ? 'opening' : '',
          infoAnim === 'closing' ? 'closing' : '',
        ].filter(Boolean).join(' ')}
        onAnimationEnd={onInfoAnimEnd}
      >
        <p><strong>Touch Grass</strong><br />
          Created by <a href="https://shrumezuo.com" target="_blank" rel="noreferrer">Shrume Zuo</a></p>
        <p>Hover to touch grass<br />
          LMB click to cut grass</p>
        <p>Ambient sound by:<br />
          <a href="https://pixabay.com/users/capaholiczsfx-52209270/" target="_blank" rel="noreferrer">Justyn Britton</a><br />
          <a href="https://pixabay.com/users/freesound_community-46691455/" target="_blank" rel="noreferrer">freesound_community</a><br />
          <a href="https://pixabay.com/users/boons_freak-39857343/" target="_blank" rel="noreferrer">Pig Bank - Mood</a></p>
      </div>
    </div>
  )
}

/** Sync #sw-group / info night styling from plot clock (not player toggles). */
export function syncModeBarNight(cond) {
  const night = isNightCond(cond)
  const swGroup = document.getElementById('sw-group')
  const btnInfo = document.getElementById('btn-info')
  const infoCard = document.getElementById('info-card')
  swGroup?.classList.toggle('night', night)
  btnInfo?.classList.toggle('night', night)
  infoCard?.classList.toggle('night', night)
}
