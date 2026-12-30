// Field notes: the panel that tunes the game live. Its settings are listed in settings.js, by tab and section; this
// draws them, finds them, marks what has been changed and puts it back. Shut, it is a chip in the corner.
import { icon } from './ui.js'
import { DEFAULTS, SHELVED, clone, merged } from './params.js'
import { TABS, VOLUME } from './settings.js'
import { createPlayer } from './player.js'

const stored = (key) => { try { return JSON.parse(localStorage.getItem(key)) || {} } catch { return {} } }
const store = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)) } catch {} }
const LOOKS = 'paint-presets-v1', PLACE = 'paint-panel-v1' // the saved looks; the tab and the sections left open
const MAP_NAMES = { meadow: 'Meadow', snow: 'Snowfield', desert: 'Dunes', marsh: 'Marsh', stream: 'Stream', volcano: 'Volcano', exotic: 'Exotic Dunes', pink: 'Exotic Stream', beach: 'Beach', basalt: 'Exotic Beach', ice: 'Exotic Ice', crag: 'Rocky Meadow', scree: 'Rocky Highland', falls: 'Rocky Falls', mesa: 'Rocky Dunes', frost: 'Rocky Snow' }
const named = (maps) => maps.filter((m) => !SHELVED.includes(m)).map((m) => MAP_NAMES[m])

function make(tag, cls = '', html = '') {
  const el = document.createElement(tag)
  if (cls) el.className = cls
  if (tag === 'button') el.type = 'button'
  el.innerHTML = html
  return el
}
const same = (a, b) => (Array.isArray(a) ? a.every((v, i) => v === b[i]) : a === b)
const clamp = (v, r) => Math.min(r.max, Math.max(r.min, v))

// Every change calls onChange(kind) with what must be redone (`redo` in settings.js; 'all' for a whole look).
// tools: { clear, cam } what the two buttons at its top do, map(): the map you are on, like(): the one whose settings it goes by (its own, or for a rocky map the one it
// is kin to), and grass(): on a map with a grass of its own, { here: that, elsewhere: what grows on the others }
export function createPanel(P, onChange, music, tools = {}) {
  const place = { tab: 'map', open: ['Wildflowers', 'Field', 'Colours', 'Game camera', 'Ambience and effects'], ...stored(PLACE) }
  const get = (r, from = P) => r.key.split('.').reduce((o, k) => o[k], from)
  const set = (r, v) => {
    const path = r.key.split('.'), last = path.pop(), at = path.reduce((o, k) => o[k], P)
    if (Array.isArray(v)) v.forEach((c, i) => { at[last][i] = c })
    else at[last] = v
    onChange(r.redo)
    if (r.type === 'pick' || r.type === 'flip') arrange() // (it may bring other rows)
    refresh()
  }

  const root = make('aside', 'panel', `
    <button class="head" aria-expanded="false" title="\` opens and shuts it">${icon('notes')}<b>Field notes</b>${icon('chevron', 16)}</button>
    <div class="inside">
      <div class="devtools">
        <button data-do="clear" title="clear the mowing, sowing and painting">${icon('clear', 16)}Clear field</button>
        <button data-do="cam" title="C: game camera / low orbit camera">${icon('cam', 16)}Switch camera</button>
      </div>
      <label class="find">${icon('find', 16)}<input type="text" placeholder="Find a setting" aria-label="find a setting" spellcheck="false" autocomplete="off"><button aria-label="clear the search" hidden>${icon('close', 14)}</button></label>
      <div class="tabs" role="tablist" aria-label="settings">${TABS.map((t) => `<button role="tab" data-tab="${t.id}">${icon(t.icon, 17)}<span>${t.name}</span></button>`).join('')}</div>
      <div class="body" role="tabpanel"></div>
    </div>`)
  const head = root.querySelector('.head'), body = root.querySelector('.body'), find = root.querySelector('.find input'), wipe = root.querySelector('.find button')
  root.setAttribute('aria-label', 'Field notes')

  // ---- a row: its name, what sets it, and once it is changed a button before the name that puts it back ----
  const rows = [], sections = []
  function row(r) {
    const el = make('div', `row of-${r.type}`), name = make('span', 'name'), undo = make('button', 'undo', icon('reset', 12)), first = clone(get(r, DEFAULTS))
    el.dataset.key = r.key
    name.textContent = r.name
    if (r.tip) name.title = r.tip
    undo.title = 'put it back as it was'
    undo.setAttribute('aria-label', `reset ${r.name}`)
    const was = () => (r.key === 'species.field' && tools.grass?.()?.here) || first
    undo.onclick = () => set(r, clone(was()))
    el.append(undo, name)
    const show = FIELDS[r.type](r, el, (v) => set(r, v))
    const it = {
      r, el,
      get changed() { return !same(get(r), was()) },
      reset: () => { if (it.changed) set(r, clone(was())) },
      show() { el.classList.toggle('changed', it.changed); show(get(r)) },
    }
    rows.push(it)
    return it
  }
  const FIELDS = {
    num(r, el, put) {
      const bar = make('input'), text = make('input', 'value'), places = (String(r.step).split('.')[1] || '').length
      Object.assign(bar, { type: 'range', min: r.min, max: r.max, step: r.step, ariaLabel: r.name })
      Object.assign(text, { type: 'text', inputMode: 'decimal', ariaLabel: r.name, spellcheck: false })
      const plain = (v) => String(+v.toFixed(places + 1))
      bar.oninput = () => put(+bar.value)
      // typed: taken with Enter or on leaving; Escape leaves it as it was; the arrows go a step (Shift: ten)
      let typing = false
      text.onfocus = () => { typing = true; text.value = plain(get(r)); text.select() }
      text.onblur = () => {
        const v = parseFloat(text.value.replace(',', '.'))
        if (typing && Number.isFinite(v) && text.value !== plain(get(r))) put(clamp(v, r))
        typing = false
        refresh()
      }
      text.onkeydown = (e) => {
        if (e.key === 'Enter') text.blur()
        if (e.key === 'Escape') { typing = false; text.blur() }
        const by = { ArrowUp: 1, ArrowDown: -1 }[e.key]
        if (!by) return
        e.preventDefault()
        put(clamp(+(get(r) + by * r.step * (e.shiftKey ? 10 : 1)).toFixed(places + 1), r))
        text.value = plain(get(r))
      }
      el.append(bar, text)
      return (v) => {
        bar.value = v
        bar.style.setProperty('--at', (clamp(v, r) - r.min) / (r.max - r.min))
        if (document.activeElement !== text) text.value = v.toFixed(places) + (/^[°×/]/.test(r.unit) || !r.unit ? r.unit : ` ${r.unit}`)
      }
    },
    pick(r, el, put) {
      const box = make('label', 'pick'), select = make('select'), values = Object.values(r.options)
      select.append(...Object.keys(r.options).map((k) => new Option(k)))
      select.ariaLabel = r.name
      select.onchange = () => put(values[select.selectedIndex])
      box.append(select)
      el.append(box)
      return (v) => { select.selectedIndex = values.indexOf(v) }
    },
    flip(r, el, put) {
      const b = make('button', 'flip')
      b.setAttribute('role', 'switch')
      b.setAttribute('aria-label', r.name)
      b.onclick = () => put(!get(r))
      el.append(b)
      return (v) => b.setAttribute('aria-checked', !!v)
    },
    colour(r, el, put) {
      const c = make('input'), text = make('input', 'value')
      Object.assign(c, { type: 'color', ariaLabel: r.name })
      Object.assign(text, { type: 'text', ariaLabel: `${r.name} in hex`, spellcheck: false, maxLength: 7 })
      c.oninput = () => put(c.value)
      text.onfocus = () => text.select()
      text.onkeydown = (e) => { if (e.key === 'Enter') text.blur(); if (e.key === 'Escape') { text.value = get(r); text.blur() } }
      text.onblur = () => {
        const hex = `#${text.value.trim().replace(/^#/, '').toLowerCase()}`
        if (/^#[0-9a-f]{6}$/.test(hex) && hex !== get(r)) put(hex)
        else refresh()
      }
      el.append(c, text)
      return (v) => { c.value = v; if (document.activeElement !== text) text.value = v }
    },
    ramp(r, el, put) {
      const strip = make('div', 'strip'), all = get(r).map((_, i) => {
        const c = make('input')
        Object.assign(c, { type: 'color', title: `step ${i}`, ariaLabel: `${r.name}, step ${i}` })
        c.oninput = () => put(get(r).map((v, j) => (i === j ? c.value : v)))
        return c
      })
      strip.append(...all)
      el.append(strip)
      return (v) => v.forEach((c, i) => { all[i].value = c })
    },
  }

  // ---- a tab: its sections, one under the other; a section: its groups of rows ----
  const panes = Object.fromEntries(TABS.map((t) => [t.id, make('div', 'pane')]))
  const heading = make('div', 'here', '<b></b><span>only what is on this map</span>')
  panes.map.append(heading)
  function addSection(tab, s) {
    const el = make('section'), bar = make('div', 'bar'), fold = make('button', 'fold', `${icon('chevron', 14)}<span class="where"></span><b></b>`), undo = make('button', 'count'), list = make('div', 'rows')
    fold.querySelector('b').textContent = s.name
    if (s.tip) fold.title = s.tip
    fold.querySelector('.where').textContent = s.maps?.length < 4 ? named(s.maps).join(', ') : tab.name
    const it = { tab: tab.id, s, el, list, fold, undo, groups: [], rows: [] }
    let group
    for (const r of s.rows) {
      if (typeof r === 'string' || !group) {
        group = { el: make('div', 'group'), rows: [], name: typeof r === 'string' ? r : '' }
        if (group.name) group.el.append(Object.assign(make('h4'), { textContent: group.name }))
        it.groups.push(group)
        list.append(group.el)
        if (group.name) continue
      }
      const one = row(r)
      one.words = [tab.name, s.name, group.name, r.name, r.tip, ...named(s.maps ?? [])].join(' ').toLowerCase()
      group.el.append(one.el)
      group.rows.push(one)
      it.rows.push(one)
    }
    fold.onclick = () => {
      place.open = isOpen(it) ? place.open.filter((n) => n !== s.name) : [...place.open, s.name]
      store(PLACE, place)
      arrange()
    }
    undo.onclick = () => it.rows.forEach((x) => x.reset())
    bar.append(fold, undo)
    el.append(bar, list)
    sections.push(it)
    panes[tab.id].append(el)
  }

  const player = createPlayer(music), volume = row(VOLUME)
  volume.words = 'music volume'
  player.keys.after(volume.el)
  panes.music.append(player.el)
  for (const t of TABS) for (const s of t.sections) addSection(t, s)
  panes.looks.append(looks())
  const none = make('p', 'none')
  body.append(...Object.values(panes), none)

  // ---- what is to be seen: the tab's sections, those of this map; or, searching, what is found in all of them ----
  let map
  const words = () => find.value.toLowerCase().split(/\s+/).filter(Boolean)
  const isOpen = (it) => place.open.includes(it.s.name)
  function arrange() {
    const w = words(), searching = w.length > 0
    let found = 0, last // (the tab of the section before)
    root.classList.toggle('searching', searching)
    wipe.hidden = !find.value
    heading.firstChild.textContent = MAP_NAMES[map] ?? ''
    const kin = tools.like ? tools.like() : map
    for (const it of sections) {
      const away = it.s.maps?.every((m) => SHELVED.includes(m)) // (only of maps that are out of the game)
      const here = (x) => !x.maps || !map || x.maps.includes(kin)
      for (const x of it.rows) {
        x.shown = searching ? !away && w.every((q) => x.words.includes(q)) : here(x.r) && (!x.r.when || x.r.when(P, kin))
        x.el.hidden = !x.shown
      }
      for (const g of it.groups) g.el.hidden = !g.rows.some((x) => x.shown)
      it.shown = it.rows.some((x) => x.shown) && (searching || here(it.s))
      it.el.hidden = !it.shown
      it.el.classList.toggle('first', it.shown && it.tab !== last)
      if (it.shown) last = it.tab
      if (searching && it.shown) found++
      const open = searching || isOpen(it)
      it.list.hidden = !open
      it.fold.setAttribute('aria-expanded', open)
      it.fold.disabled = searching
    }
    const volumeToo = searching && w.every((q) => volume.words.includes(q))
    player.el.classList.toggle('only', volumeToo)
    for (const t of TABS) {
      const on = t.id === place.tab
      panes[t.id].hidden = searching ? !sections.some((it) => it.tab === t.id && it.shown) && !(t.id === 'music' && volumeToo) : !on
      const b = root.querySelector(`[data-tab=${t.id}]`)
      b.setAttribute('aria-selected', on && !searching)
      b.tabIndex = on ? 0 : -1
    }
    none.hidden = !searching || found > 0 || volumeToo
    none.textContent = none.hidden ? '' : `No setting called “${find.value.trim()}”`
  }
  // the values as they are now, of what can be seen
  function refresh() {
    if (!root.classList.contains('open')) return
    if (tools.map && tools.map() !== map) { map = tools.map(); arrange() }
    for (const it of sections) {
      if (!it.shown) continue
      const n = it.rows.filter((x) => x.changed).length
      it.undo.hidden = !n
      if (n && it.undo.dataset.n !== String(n)) {
        it.undo.dataset.n = n
        it.undo.innerHTML = `${icon('reset', 12)}${n}`
        it.undo.title = `put back the ${n} changed here`
        it.undo.setAttribute('aria-label', it.undo.title)
      }
      if (!it.list.hidden) for (const x of it.rows) if (x.shown) x.show()
    }
    if (!panes.music.hidden) { volume.show(); player.draw() }
  }

  // ---- looks: all the settings, kept under a name, or as text ----
  function looks() {
    const el = make('div', 'looks', `
      <form><input type="text" value="my look" aria-label="name of the look" maxlength="40" spellcheck="false"><button type="submit">${icon('save', 15)}Save</button></form>
      <ul></ul>
      <h4>As text</h4>
      <div class="pair"><button data-do="copy">${icon('copy', 15)}<span>Copy</span></button><button data-do="paste">${icon('paste', 15)}<span>Paste</span></button></div>
      <button class="wide" data-do="reset">${icon('reset', 15)}<span>Reset everything</span></button>`)
    const list = el.querySelector('ul'), name = el.querySelector('input')
    // asks once more before it does what cannot be undone
    const sure = (b, act) => {
      const says = b.innerHTML
      let back
      b.onclick = () => {
        clearTimeout(back)
        const again = b.classList.toggle('sure')
        b.innerHTML = again ? '<span>Sure?</span>' : says
        if (again) back = setTimeout(() => { b.classList.remove('sure'); b.innerHTML = says }, 3000)
        else act()
      }
    }
    const say = (b, text) => { const s = b.querySelector('span'), was = s.dataset.was ??= s.textContent; s.textContent = text; setTimeout(() => { s.textContent = was }, 1500) }
    // the look as it is now. (A map's own grass stays with the map)
    const now = () => { const look = clone(P), g = tools.grass?.(); if (g) look.species.field = g.elsewhere; return look }
    function draw() {
      const all = stored(LOOKS)
      list.replaceChildren(...Object.keys(all).map((k) => {
        const li = make('li'), load = make('button', 'load'), drop = make('button', 'drop', icon('trash', 14))
        load.textContent = k
        load.title = `take up “${k}”`
        load.onclick = () => { apply(merged(stored(LOOKS)[k])); name.value = k }
        drop.setAttribute('aria-label', drop.title = `delete “${k}”`)
        sure(drop, () => { const s = stored(LOOKS); delete s[k]; store(LOOKS, s); draw() })
        li.append(load, drop)
        return li
      }))
      if (!list.children.length) list.append(make('li', 'none', 'No saved looks yet'))
    }
    el.querySelector('form').onsubmit = (e) => {
      e.preventDefault()
      const k = name.value.trim()
      if (!k) return name.focus()
      store(LOOKS, { ...stored(LOOKS), [k]: now() })
      name.blur()
      draw()
    }
    const [copy, paste, reset] = ['copy', 'paste', 'reset'].map((k) => el.querySelector(`[data-do=${k}]`))
    copy.onclick = () => navigator.clipboard.writeText(JSON.stringify(now(), null, 2)).then(() => say(copy, 'Copied'), () => say(copy, 'Not allowed'))
    paste.onclick = async () => {
      try {
        const look = JSON.parse(await navigator.clipboard.readText())
        if (!look || typeof look !== 'object' || Array.isArray(look)) throw 0
        apply(merged(look))
        say(paste, 'Taken up')
      } catch { say(paste, 'Not a look') }
    }
    sure(reset, () => apply(clone(DEFAULTS)))
    draw()
    return el
  }
  function apply(next) {
    for (const k of Object.keys(next)) {
      if (Array.isArray(next[k])) next[k].forEach((v, i) => (P[k][i] = v))
      else if (typeof next[k] === 'object') Object.assign(P[k], next[k])
      else P[k] = next[k]
    }
    onChange('all')
    arrange()
    refresh()
  }

  // ---- opening it, its tabs, the search ----
  let ticking
  function toggle(on = !root.classList.contains('open')) {
    root.classList.toggle('open', on)
    head.setAttribute('aria-expanded', on)
    clearInterval(ticking)
    if (!on) return root.contains(document.activeElement) && document.activeElement.blur()
    ticking = setInterval(refresh, 200) // (the game changes some of it too)
    arrange()
    refresh()
  }
  head.onclick = () => toggle()
  function goTo(id) {
    place.tab = id
    store(PLACE, place)
    find.value = ''
    arrange()
    refresh()
    body.scrollTop = 0
  }
  const tabs = root.querySelector('.tabs')
  tabs.onclick = (e) => { const b = e.target.closest('button'); if (b) goTo(b.dataset.tab) }
  tabs.onkeydown = (e) => {
    const by = { ArrowRight: 1, ArrowLeft: -1 }[e.key]
    if (!by) return
    goTo(TABS[(TABS.findIndex((t) => t.id === place.tab) + by + TABS.length) % TABS.length].id)
    root.querySelector(`[data-tab=${place.tab}]`).focus()
  }
  find.oninput = () => { arrange(); refresh(); body.scrollTop = 0 }
  find.onkeydown = (e) => { if (e.key !== 'Escape') return; if (find.value) { find.value = ''; find.oninput() } else find.blur() }
  wipe.onclick = () => { find.value = ''; find.oninput() }
  for (const b of root.querySelectorAll('.devtools button')) b.onclick = () => tools[b.dataset.do]?.()

  // a click leaves the keyboard to the game, and so does a slider let go; keys pressed in here stay here
  root.addEventListener('mousedown', (e) => { if (e.target.closest('button')) e.preventDefault() })
  root.addEventListener('pointerup', (e) => { if (e.target.type === 'range') e.target.blur() })
  for (const type of ['keydown', 'keyup']) root.addEventListener(type, (e) => { if (e.key !== '`') e.stopPropagation() })

  arrange()
  document.body.append(root) // (shut: the meadow first, the numbers a click away)
  return { el: root, refresh, toggle, apply }
}
