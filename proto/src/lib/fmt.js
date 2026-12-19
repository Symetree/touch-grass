export function fmt(n) {
  n = Math.floor(n)
  if (!Number.isFinite(n)) return '0'
  if (n < 1000) return String(n)
  if (n < 1e6) return (n / 1e3).toFixed(n < 1e4 ? 1 : 0) + 'k'
  return (n / 1e6).toFixed(2) + 'M'
}

export function fmtDur(s) {
  if (!Number.isFinite(s)) return '—'
  if (s < 90) return Math.round(s) + 's'
  if (s < 5400) return Math.round(s / 60) + 'min'
  if (s < 86400 * 2) return (s / 3600).toFixed(1) + 'h'
  return (s / 86400).toFixed(1) + ' days'
}
