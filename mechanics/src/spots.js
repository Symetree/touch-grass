// Which of the three windows stands where: the large spot, then the two beside it (or under it, where the page is narrow).
export const WINDOWS = ['planet', 'ship', 'map']
// an arrangement as it was saved, or the usual one where there is none, or none that can be used
export function arranged(text) {
  try { const all = JSON.parse(text); if (Array.isArray(all) && all.length === WINDOWS.length && WINDOWS.every((id) => all.includes(id))) return all } catch { /* (then the usual one) */ }
  return [...WINDOWS]
}
export const swap = (all, a, b) => all.map((id) => (id === a ? b : id === b ? a : id))
// how high the two beside the large one are, as rows of the grid. Beside a planet they are wide: the map is then as high as a whole fleet needs, and
// your ship gets all the rest, to be drawn as large as it can. Else your ship needs the least
const HIGH = { planet: 16, ship: 9, map: 16 }
export const heights = ([large, top, low]) => [top, low].map((id) => (large === 'planet' && id === 'map' ? 'min(156px, 54%)' : `minmax(0, ${HIGH[id]}fr)`))
// how wide the large one is, in a room of w by h: a planet's plan only as wide as it gets at that height, so that the rest goes to the other two,
// but with room for the buttons of its store. The other windows use all the width they can get
const LEAST = 470
export const width = ([large], [w, h], [planW, planH]) => {
  const most = (w * 5) / 8
  return Math.round(large === 'planet' ? Math.min(most, Math.max(LEAST, ((h - (h < 270 ? 57 : 67)) * planW) / planH + 8)) : most) // (less the line on top and the planets below)
}
// the window whose spot a point is in, other than the one being dragged. rects: { id: { left, top, right, bottom } }
export const under = (rects, [x, y], own) => WINDOWS.find((id) => id !== own && x >= rects[id].left && x <= rects[id].right && y >= rects[id].top && y <= rects[id].bottom) ?? null
