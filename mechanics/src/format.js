// How the page writes numbers and times.
export const num = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(2)}M` : n >= 1e4 ? `${(n / 1e3).toFixed(1)}k` : String(Math.floor(n + 1e-6)))
export const small = (n) => (n < 1 ? String(Math.round(n * 100) / 100) : n < 10 ? String(Math.round(n * 10) / 10) : num(n))
export const rate = (n) => `${n < 0 ? '−' : '+'}${Math.abs(n) >= 100 ? num(Math.abs(n)) : Math.abs(n).toFixed(1)}`
export const clock = (t, s = Math.ceil(t - 1e-6)) => (s < 60 ? `${s} s` : s < 3600 ? `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60} s` : ''}` : `${(s / 3600).toFixed(1)} h`)
