// The HUD's look: its icons and cursors, from Lucide's line icons, and the banner's ribbon. (The tab's icon, a
// tuft of grass in a low sun, is public/favicon.svg.)
import { Scissors, Sprout, Broom, Camera, MapPin, CloudRain, FastForward, Play, Pause, SkipBack, SkipForward, EighthNote, HandGrab, Check, NotebookPen, ChevronDown, Search, X, RotateCcw, Leaf, Sun, Eye, Bookmark, Save, Copy, ClipboardPaste, Trash2, Repeat, Shuffle, Flame, Zap } from 'lucide'

export const ICONS = {
  mow: Scissors,
  sow: Sprout,
  clear: Broom,
  cam: Camera,
  map: MapPin,
  weather: CloudRain,
  speed: FastForward,
  play: Play,
  pause: Pause,
  back: SkipBack,
  next: SkipForward,
  note: EighthNote,
  grab: HandGrab,
  check: Check,
  fire: Flame,
  energy: Zap,
  // the panel's
  notes: NotebookPen,
  chevron: ChevronDown,
  find: Search,
  close: X,
  reset: RotateCcw,
  grass: Leaf,
  light: Sun,
  view: Eye,
  looks: Bookmark,
  save: Save,
  copy: Copy,
  paste: ClipboardPaste,
  trash: Trash2,
  loop: Repeat,
  shuffle: Shuffle,
}

const LINE = 'stroke-linecap="round" stroke-linejoin="round"'
// a Lucide icon is a list of [tag, attributes], in a box 24 wide and high
const shapes = (name) => ICONS[name]
  .map(([tag, attrs]) => `<${tag} ${Object.entries(attrs).map(([k, v]) => `${k}="${v}"`).join(' ')}/>`).join('')

// an icon as inline SVG, `size` screen pixels wide and high, in the colour of the text around it
export const icon = (name, size = 18) =>
  `<svg class="ico" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" ${LINE} aria-hidden="true">${shapes(name)}</svg>`

// the left end of the banner's ribbon: it hangs a little lower than the face, and folds behind it
export const RIBBON = [
  '<svg class="ico" viewBox="0 0 26 40" width="26" height="40" aria-hidden="true">',
  '<path fill="#b78a3a" d="M0 6H18V34L26 40H0L9 23Z"/>',
  '<path fill="#dcb362" d="M0 6H18V7.5H.8Z"/>',
  '<path fill="#936a28" d="M0 40L.8 38.5H24L26 40Z"/>',
  '<path fill="#523612" d="M18 34H26V40Z"/>',
  '</svg>',
].join('')

// the day as a band under the time slider: night, blue hour, morning gold, the lime midday, evening
// gold, sunset, blue hour, night (the colour keys of daylight.js, as their light reads)
export const DAY_BAND = [
  [0, '#1d2742'], [4.8, '#1d2742'], [5.6, '#4a5a86'], [6.7, '#efd27a'], [10, '#d6e57a'], [15, '#d6e57a'],
  [17.5, '#f2bb5e'], [18.5, '#e9946e'], [19.4, '#46507e'], [20.6, '#1d2742'], [24, '#1d2742'],
].map(([h, c]) => `${c} ${((h / 24) * 100).toFixed(2)}%`).join(', ')

// A cursor from an icon: ink in deep green with a cream edge around it, so it reads on light grass and on
// shade alike. (hx, hy) is the hot spot, in the icon's own box; turn, degrees to turn it by; under, a path
// for what of its inside its own lines leave open
export function cursor(name, hx, hy, { turn = 0, under = '' } = {}) {
  const size = 32, pad = 2, box = 24 + 2 * pad, art = shapes(name)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="-${pad} -${pad} ${box} ${box}" fill="none" ${LINE}><g transform="rotate(${turn} 12 12)"><g fill="#fbf7ee" stroke="#fbf7ee" stroke-width="5">${art}<path d="${under}"/></g><g stroke="#1d3328" stroke-width="2">${art}</g></g></svg>`
  const at = (v) => Math.round((v + pad) * size / box)
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") ${at(hx)} ${at(hy)}, crosshair`
}
