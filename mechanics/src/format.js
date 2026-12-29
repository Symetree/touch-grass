// How the page writes numbers and times.
export const num = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(2)}M` : n >= 1e4 ? `${(n / 1e3).toFixed(1)}k` : String(Math.floor(n + 1e-6)))
export const small = (n) => (n < 1 ? String(Math.round(n * 100) / 100) : n < 10 ? String(Math.round(n * 10) / 10) : num(n))
export const rate = (n) => `${n < 0 ? '−' : '+'}${Math.abs(n) >= 100 ? num(Math.abs(n)) : Math.abs(n).toFixed(1)}`
export const clock = (t, s = Math.ceil(t - 1e-6)) => (s < 60 ? `${s} s` : s < 3600 ? `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60} s` : ''}` : `${(s / 3600).toFixed(1)} h`)
export const short = (t, s = Math.ceil(t - 1e-6)) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` // (where there is little room)
export const total = (o) => Object.values(o).reduce((a, b) => a + b, 0)
export const many = (n, one, more = `${one}s`) => `${num(n)} ${n === 1 ? one : more}`
export const and = (all) => (all.length < 2 ? all.join('') : `${all.slice(0, -1).join(', ')} and ${all.at(-1)}`)
export const first = (text) => text[0].toUpperCase() + text.slice(1)
