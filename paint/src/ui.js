// The HUD's look: pixel-art icons and cursors (and the favicon's cat, from ref5), drawn from character maps so they stay crisp
// at any scale. One character per pixel; a palette maps characters to colours ('.' is clear, 'o' is
// the ink, which follows the button's text colour).

const INK = 'currentColor'
const PAL = {
  o: INK,
  a: '#c65a32', // rust: the carriage's benches
  A: '#8f3b20',
  y: '#e8a23a', // sun
  Y: '#f9dc6a',
  l: '#9cc456', // leaf light
  L: '#4f8a3a', // leaf dark
  s: '#8a5a34', // soil
  S: '#b07a48',
  w: '#fbf7ee', // the cat's white
  g: '#cdd6e0', // and its blue-grey shade
  G: '#a9b6c6',
  k: '#3b4652', // its outline
  p: '#eea49c', // pink: nose, inner ear
  e: '#4c8a5c', // its eyes: green, like the light through the leaves
  b: '#8cc4e0', // rain
  r: '#b78a3a', // the ribbon's gold
  R: '#dcb362', // its upper edge, in the light
  q: '#936a28', // its lower edge
  Q: '#523612', // and where it folds behind
}

export const ICONS = {
  // scissors: the mower
  mow: [
    'o..........o',
    'oo........oo',
    '.oo......oo.',
    '..oo....oo..',
    '...oo..oo...',
    '....oaao....',
    '....oaao....',
    '...oo..oo...',
    '.oooo..oooo.',
    'o...o..o...o',
    'o...o..o...o',
    '.ooo....ooo.',
  ],
  // a sprout in a mound of soil: sowing
  sow: [
    '........ll..',
    '.......lLLl.',
    '..ll..lLLl..',
    '.lLLl.lLl...',
    '.lLLLlLl....',
    '..lLLLl.....',
    '....lL......',
    '.....L......',
    '.....L......',
    '..SSSLSSS...',
    '.SssssssssS.',
    'SssssssssssS',
  ],
  // a broom: clear the mowing, sowing and hand paint
  clear: [
    '..........oo',
    '.........oo.',
    '........oo..',
    '.......oo...',
    '......oo....',
    '.....aa.....',
    '....aYYa....',
    '...yYYYYy...',
    '..yYYYYYy...',
    '.yYYYYYy....',
    '.yyYyYy.....',
    '..y.y.y.....',
  ],
  // a camera: game view or the low orbit view
  cam: [
    '............',
    '..ooo.......',
    '.oooooooooo.',
    '.o........o.',
    '.o..oooo..o.',
    '.o.o.lL.o.o.',
    '.o.o.LL.o.o.',
    '.o..oooo..o.',
    '.o........o.',
    '.oooooooooo.',
    '............',
    '............',
  ],
  // fast forward: the world's speed
  speed: [
    '............',
    '............',
    '.o....o.....',
    '.oo...oo....',
    '.ooo..ooo...',
    '.oooo.oooo..',
    '.oooo.oooo..',
    '.ooo..ooo...',
    '.oo...oo....',
    '.o....o.....',
    '............',
    '............',
  ],
  // play: let the day run
  play: [
    '............',
    '....o.......',
    '....oo......',
    '....ooo.....',
    '....oooo....',
    '....ooooo...',
    '....ooooo...',
    '....oooo....',
    '....ooo.....',
    '....oo......',
    '....o.......',
    '............',
  ],
  // a map pin: which map
  map: [
    '....oooo....',
    '...oaaaao...',
    '..oaaaaaao..',
    '..oaawwaao..',
    '..oaawwaao..',
    '..oaaaaaao..',
    '...oaaaao...',
    '...oaaaao...',
    '....oaao....',
    '....oaao....',
    '.....oo.....',
    '............',
  ],
  // a rain cloud: the weather
  weather: [
    '............',
    '....oooo....',
    '..oogggggo..',
    '.oggggggggoo',
    'oggggggggggo',
    'oggggggggggo',
    '.oooooooooo.',
    '............',
    '..b..b..b...',
    '.b..b..b....',
    '............',
    '............',
  ],
  // a closed hand: turning the view
  grab: [
    '............',
    '..oo.oo.oo..',
    '.owwowwowwo.',
    '.owwowwowwoo',
    'oowwwwwwwwwo',
    'owowwwwwwwwo',
    'owwwwwwwwwwo',
    '.owwwwwwwwwo',
    '..owwwwwwwo.',
    '...owwwwwwo.',
    '...owwwwwo..',
    '....ooooo...',
  ],
  // on to the next song (and, turned round, back)
  next: [
    '............',
    '..o.....oo..',
    '..oo....oo..',
    '..ooo...oo..',
    '..oooo..oo..',
    '..ooooo.oo..',
    '..ooooo.oo..',
    '..oooo..oo..',
    '..ooo...oo..',
    '..oo....oo..',
    '..o.....oo..',
    '............',
  ],
  // a note with a leaf for its flag: the song that is playing
  note: [
    '.....o......',
    '.....olll...',
    '.....olLLl..',
    '.....o.lLLl.',
    '.....o..lLl.',
    '.....o...ll.',
    '.....o....l.',
    '..oooo......',
    '.ooooo......',
    '.ooooo......',
    '..ooo.......',
    '............',
  ],
  // the left end of the banner's ribbon: it hangs a little lower than the face, and folds behind it
  ribbon: [
    '.............',
    '.............',
    '.............',
    'RRRRRRRRR....',
    '.rrrrrrrq....',
    '.rrrrrrrq....',
    '..rrrrrrq....',
    '..rrrrrrq....',
    '...rrrrrq....',
    '...rrrrrq....',
    '....rrrrq....',
    '....rrrrq....',
    '....rrrrq....',
    '...rrrrrq....',
    '...rrrrrq....',
    '..rrrrrrq....',
    '..rrrrrrq....',
    '.rrrrrrrqQQQQ',
    '.rrrrrrrrrQQQ',
    'qqqqqqqqqqqQQ',
  ],
  // hold the day
  pause: [
    '............',
    '..ooo..ooo..',
    '..ooo..ooo..',
    '..ooo..ooo..',
    '..ooo..ooo..',
    '..ooo..ooo..',
    '..ooo..ooo..',
    '..ooo..ooo..',
    '..ooo..ooo..',
    '..ooo..ooo..',
    '..ooo..ooo..',
    '............',
  ],
}

function rects(rows, x0 = 0, y0 = 0, over = null) {
  const pal = over ? { ...PAL, ...over } : PAL
  let out = ''
  rows.forEach((row, y) => {
    let x = 0
    while (x < row.length) {
      const ch = row[x]
      if (ch === '.' || ch === ' ') { x++; continue }
      let n = 1
      while (row[x + n] === ch) n++
      out += `<rect x="${x0 + x}" y="${y0 + y}" width="${n}" height="1" fill="${pal[ch] || INK}"/>`
      x += n
    }
  })
  return out
}

// an icon as inline SVG, `scale` screen pixels per art pixel
export function icon(name, scale = 2) {
  const rows = ICONS[name]
  const w = rows[0].length, h = rows.length
  return `<svg class="px" viewBox="0 0 ${w} ${h}" width="${w * scale}" height="${h * scale}" shape-rendering="crispEdges" aria-hidden="true">${rects(rows)}</svg>`
}

// the day as a band under the time slider: night, blue hour, morning gold, the lime midday, evening
// gold, sunset, blue hour, night (the colour keys of daylight.js, as their light reads)
export const DAY_BAND = [
  [0, '#1d2742'], [4.8, '#1d2742'], [5.6, '#4a5a86'], [6.7, '#efd27a'], [10, '#d6e57a'], [15, '#d6e57a'],
  [17.5, '#f2bb5e'], [18.5, '#e9946e'], [19.4, '#46507e'], [20.6, '#1d2742'], [24, '#1d2742'],
].map(([h, c]) => `${c} ${((h / 24) * 100).toFixed(2)}%`).join(', ')

// A cursor from an icon: ink in deep green and a cream outline around it, so it reads on light grass
// and on shade alike; (hx, hy) is the hot spot in the icon's own pixels
function outlined(rows) {
  const h = rows.length, w = rows[0].length
  const solid = (x, y) => y >= 0 && y < h && x >= 0 && x < w && rows[y][x] !== '.'
  const out = []
  for (let y = -1; y <= h; y++) {
    let row = ''
    for (let x = -1; x <= w; x++) {
      if (solid(x, y)) { row += rows[y][x]; continue }
      let edge = false
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (solid(x + dx, y + dy)) edge = true
      row += edge ? '_' : '.'
    }
    out.push(row)
  }
  return out
}
export function cursor(name, hx, hy, scale = 2) {
  const rows = outlined(ICONS[name])
  const w = rows[0].length, h = rows.length
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w * scale}" height="${h * scale}" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges">${rects(rows, 0, 0, { o: '#1d3328', _: '#fbf7ee' })}</svg>`
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") ${(hx + 1) * scale} ${(hy + 1) * scale}, crosshair`
}

// the favicon: the carriage cat's face
const CAT_FACE = [
  '................',
  '.kk..........kk.',
  '.kpk........kpk.',
  '.kppk......kppk.',
  '.kwwwkkkkkkwwwk.',
  'kwwwwwwwwwwwwwwk',
  'kwwwwwwwwwwwwwwk',
  'kwweewwwwwweewwk',
  'kwweewwwwwweewwk',
  'kwwwwwwppwwwwwwk',
  'kgwwwwkwwkwwwwgk',
  '.kgwwwwkkwwwwgk.',
  '..kggwwwwwwggk..',
  '...kkkkkkkkkk...',
  '................',
  '................',
]
export const faviconSvg = () =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 16 16" shape-rendering="crispEdges">${rects(CAT_FACE, 0, 1)}</svg>`
