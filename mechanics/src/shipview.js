// The drop-down with the ship in it, open for as long as the Ship tab is. ship.js has the drawings and the words; this puts
// them on the page, keeps them up to date, and has the parts pointed at and clicked.
import { PLANETS } from './data.js'
import { VIEW, drawing, racks, route, fleet, there, about, glow, dark } from './ship.js'

const NS = 'http://www.w3.org/2000/svg'
const groups = (...names) => names.map((n) => `<g data-group="${n}"></g>`).join('')
// a part that can be pointed at: hit is where, as [x, y, width, height], for what is not solid
const part = (id, inside, ...hit) => `<g class="part" role="button" tabindex="0" data-part="${id}">${hit.map(([x, y, w, h]) => `<rect class="hit" x="${x}" y="${y}" width="${w}" height="${h}"/>`).join('')}${inside}</g>`
const words = (name, more = '') => `<p class="${name}" ${more}><b></b> <span></span></p>`
const pane = (id, name, inside, size = '') => `<div class="pane ${id}" data-pane="${id}">${words('about')}<svg ${size} role="group" aria-label="${name}">${inside}</svg></div>`
const y = VIEW[1] / 2
const HANGAR = `<section class="hangar" aria-label="Ship" hidden>${[
  pane('ship', 'The ship from above', [
    part('dock', groups('dock'), [508, y - 84, 120, 50], [508, y + 34, 120, 50]), part('panels', groups('wings', 'rails', 'tiles')), groups('hull', 'flame'),
    part('furnace', groups('engine', 'fire'), [92, y - 30, 148, 60]), part('composter', groups('drum', 'blades'), [260, y - 28, 82, 56]),
    part('control', groups('control'), [350, y - 28, 112, 56]), part('extractor', groups('funnel', 'drips'), [480, y - 28, 48, 56]), part('cockpit', groups('cockpit'), [566, y - 28, 58, 56]),
  ].join(''), `viewBox="0 0 ${VIEW.join(' ')}"`),
  pane('bots', 'Bots on their planets', PLANETS.map((_, p) => part(`pods-${p}`, groups(`rack${p}`))).join('')),
  pane('flights', 'Conveyor ships on their way', groups('route', 'crafts')),
  words('tip', 'aria-hidden="true" hidden'),
].join('')}</section>`

// draws pieces into their groups: touches only what has changed, and what is new since the last time pops in
function drawn(svg) {
  const had = new Map()
  let first = true
  return (pieces) => {
    const now = new Set(), fresh = []
    for (const { group, key, svg: look } of pieces) {
      const name = `${group}/${key}`
      now.add(name)
      let g = had.get(name)
      if (!g) {
        g = svg.querySelector(`[data-group="${group}"]`).appendChild(document.createElementNS(NS, 'g'))
        had.set(name, g)
        if (!first) fresh.push(g)
      }
      if (g.look !== look) g.innerHTML = g.look = look
    }
    for (const [name, g] of had) if (!now.has(name)) { g.remove(); had.delete(name) }
    for (const g of fresh) { g.classList.add('new'); setTimeout(() => g.classList.remove('new'), 400) }
    first = false
  }
}

// open: whether to show it; go: opens a tab at a row, as about().to has them
export function createShipView({ sim, open, paused, go }) {
  const box = document.createElement('template')
  box.innerHTML = HANGAR
  const el = box.content.firstChild, svgs = [...el.querySelectorAll('svg')], draw = svgs.map(drawn), crafts = svgs[2].querySelector('[data-group="crafts"]'), tip = el.lastChild
  const say = (p, { name, more }) => [name, more].forEach((text, i) => { if (p.children[i].textContent !== text) p.children[i].textContent = text })
  const partOf = (e) => e.target.closest?.('.part') ?? null
  // the label over what is pointed at, or over the part that the keyboard is on. Where there is no room above, it goes below
  let pointer = [0, 0]
  function tell() {
    const hover = el.querySelector('.part:hover'), over = hover ?? el.querySelector('.part:focus-visible')
    tip.hidden = !over
    if (!over) return
    say(tip, about(sim(), over.dataset.part))
    const all = el.getBoundingClientRect(), r = over.getBoundingClientRect(), [x, y, under] = hover ? [...pointer, pointer[1] + 20] : [r.x + r.width / 2, r.y, r.bottom]
    const left = Math.max(4, Math.min(x - all.x - tip.offsetWidth / 2, all.width - tip.offsetWidth - 4)), top = y - all.y - tip.offsetHeight - 14
    tip.style.transform = `translate(${Math.round(left)}px, ${Math.round(top < 4 ? under - all.y + 8 : top)}px)`
  }
  el.addEventListener('pointermove', (e) => { pointer = [e.clientX, e.clientY]; tell() })
  for (const e of ['pointerleave', 'focusin', 'focusout']) el.addEventListener(e, tell)
  const follow = (p) => p && go(...about(sim(), p.dataset.part).to)
  el.addEventListener('click', (e) => follow(partOf(e)))
  el.addEventListener('keydown', (e) => {
    if ((e.key !== 'Enter' && e.key !== ' ') || !partOf(e)) return
    e.preventDefault()
    e.stopPropagation() // (space is pause everywhere else)
    follow(partOf(e))
  })

  const lanes = [] // (of the conveyor ships)
  function fly(s, size) {
    const old = new Set(crafts.children)
    for (const { id, x, y, back, svg: look } of fleet(s, size, lanes)) {
      let g = crafts.querySelector(`[data-part="${id}"]`)
      if (!g) {
        const t = document.createElementNS(NS, 'g')
        t.innerHTML = part(id, '<g></g>', [-16, -10, 32, 20])
        g = crafts.appendChild(t.firstChild)
        g.classList.add('craft')
      }
      old.delete(g)
      g.style.transform = `translate(${x.toFixed(1)}px, ${y}px)`
      if (g.look !== look) g.lastChild.innerHTML = g.look = look
      g.lastChild.setAttribute('transform', back ? 'scale(-1 1)' : '')
    }
    for (const g of old) g.remove()
  }
  function refresh() {
    const s = sim()
    el.hidden = !open()
    if (el.hidden) return
    const size = [svgs[1].clientWidth, svgs[1].clientHeight] // (the lower two are the same size)
    ;[drawing, racks, route].forEach((look, i) => draw[i](look(s, size)))
    fly(s, size)
    el.style.setProperty('--glow', glow(s).toFixed(2))
    const moves = { paused: paused(), dark: dark(s), turning: s.S.composter.length > 0, dripping: s.S.extractor.length > 0 && !dark(s) }, seen = there(s)
    for (const name in moves) el.classList.toggle(name, moves[name])
    for (const p of el.querySelectorAll('.part')) {
      const id = p.dataset.part, off = !id.includes('-') && !seen.includes(id) // (the ship's own parts have no number)
      p.toggleAttribute('hidden', off)
      if (off) continue
      const { name, more } = about(s, id), label = `${name}. ${more}`
      if (p.getAttribute('aria-label') !== label) p.setAttribute('aria-label', label)
    }
    for (const pane of el.querySelectorAll('.pane')) {
      const what = about(s, pane.dataset.pane)
      say(pane.firstChild, what)
      pane.classList.toggle('none', !!what.none)
    }
    tell()
  }
  return { el, refresh }
}
