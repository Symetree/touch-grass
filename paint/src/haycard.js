// The haymaking card, at the bottom right: the energy so far, the grass that is drying, and the hay with what each species of
// it would give. And what can be done with them: dry the grass over a fire of hay, burn the hay, all of it or one species. It
// only shows and asks: the rules are hay.js's, and the furnace in the field shows the same (furnace.js).
import { icon } from './ui.js'
import { RARITY, SP, SPECIES } from './species.js'

const STOPS = { night: 'Waiting for the sun to rise', rain: "Can't dry in the rain", snow: "Can't dry while it snows" }
const whole = (n) => (n > 0 && n < 1 ? '<1' : Math.round(n).toLocaleString('en-US'))
const put = (el, text) => { if (el.textContent !== text) el.textContent = text }
const can = (button, on) => { if (button.disabled === on) button.disabled = !on }

// a species' rarity, in a word of its colour
export const rarityOf = (s) => `<em class="rarity ${RARITY[s.rarity]}">${RARITY[s.rarity]}</em>`

// air(): how well the sun dries now (sun: drySun), what stops it (stop: dryStop), and how fast the world runs (speed)
export function createHayCard(root, hay, air) {
  const el = document.createElement('section')
  el.className = 'haymaking'
  el.setAttribute('aria-label', 'hay and energy')
  el.innerHTML = `
  <button class="sum" title="What the hay you burnt has given: the ship's fuel. Click to fold this card or open it">${icon('energy')}<span>Energy</span><b></b>${icon('chevron', 14)}</button>
  <div class="grass">
    <h3>Grass<b></b></h3>
    <i class="dryness"></i>
    <p></p>
    <button data-act="dry" title="G: dry the grass in a few seconds over a fire of hay, by night and in the rain too. It takes the poorest hay first">${icon('fire', 16)}<span></span><b></b></button>
  </div>
  <div class="hay">
    <h3>Hay<b></b></h3>
    <p>Grass turns to hay as it dries</p>
    <div class="kinds"></div>
    <button data-act="burn" title="B, or a click on the furnace: burn all the hay for energy">${icon('fire', 16)}<span>Burn all</span><b></b></button>
  </div>`
  root.append(el)
  const at = (q) => el.querySelector(q)
  const sum = at('.sum'), grass = at('.grass'), bar = at('.dryness'), how = at('.grass p'), dry = at('[data-act=dry]')
  const none = at('.hay p'), kinds = at('.kinds'), burn = at('[data-act=burn]'), rows = new Map()

  // (small windows start with it folded)
  const fold = (shut) => { el.classList.toggle('shut', shut); sum.setAttribute('aria-expanded', String(!shut)) }
  fold(window.innerWidth < 734 || window.innerHeight < 560)

  el.addEventListener('click', (e) => {
    const b = e.target.closest('button')
    if (!b) return
    if (b === sum) fold(!el.classList.contains('shut'))
    if (b === dry) hay.dry()
    if (b === burn) hay.burn()
    if (b.dataset.burn) hay.burn(b.dataset.burn)
    if (e.detail) b.blur() // (clicked, not chosen with the keys: the space bar pauses the game, and would press it again)
    update()
  })

  // the hay by species, the richest first: a row each, which burns that one
  function list(stock) {
    const keys = stock.map((h) => h.key).join()
    if (kinds.dataset.keys !== keys) {
      kinds.dataset.keys = keys
      for (const [key, b] of rows) if (!stock.some((h) => h.key === key)) { b.remove(); rows.delete(key) }
      for (const { key, fuel, rarity } of stock) {
        if (!rows.has(key)) {
          const b = document.createElement('button'), { name } = SPECIES[SP[key]]
          b.dataset.burn = key
          b.title = `Burn the ${name} hay: ${RARITY[rarity]}, ${fuel} energy each`
          b.innerHTML = `<i class="rarity ${RARITY[rarity]}"></i><span>${name}</span><u></u><b></b>`
          rows.set(key, b)
        }
        kinds.append(rows.get(key))
      }
    }
    for (const { key, amount, fuel } of stock) {
      const b = rows.get(key)
      put(b.children[2], whole(amount))
      put(b.children[3], whole(amount * fuel))
    }
  }

  // how the grass is getting on
  function drying(g, { sun, stop, speed }) {
    if (g.amount <= 0) return 'Mow to gather some'
    if (g.fire > 0) return 'Drying over the fire'
    if (stop) return STOPS[stop]
    const s = g.left(sun) / speed
    return s > 600 ? 'Barely drying in this light' : s > 90 ? `Dry in ${Math.round(s / 60)} min` : `Dry in ${Math.ceil(s)} s`
  }

  function update() {
    const g = hay.drying(), q = hay.quote(), stock = hay.stock(), waits = g.amount - g.fire > 0
    put(sum.children[2], whole(hay.energy))
    if (el.classList.contains('shut')) return
    put(grass.querySelector('h3 b'), whole(g.amount))
    bar.style.setProperty('--at', g.amount > 0 ? (1 - g.wet).toFixed(3) : '0')
    put(how, drying(g, air()))
    put(dry.children[1], q.heat > 0 && !q.all ? 'Dry part over hay' : 'Dry over hay')
    put(dry.children[2], !waits ? '' : q.heat > 0 ? `${whole(q.hay)} hay` : 'no hay yet')
    can(dry, q.heat > 0)
    put(at('.hay h3 b'), whole(stock.reduce((n, h) => n + h.amount, 0)))
    none.hidden = stock.length > 0
    list(stock)
    put(burn.children[2], stock.length ? whole(stock.reduce((n, h) => n + h.amount * h.fuel, 0)) : '')
    can(burn, stock.length > 0)
  }
  update()
  return { el, update }
}
