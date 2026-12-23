// Readies songs for the game:
//   npm run music                      every song put in music/ that has no copy yet, or is newer than it
//   npm run music -- <song> [<song>]   songs from anywhere else
// A song becomes music/<its file name>.mp3, and that file name is the title the game shows. One fixed
// change of level brings each to the same loudness, so none comes in louder or softer than the last;
// nothing within a song is altered, save for peaks that leave no room for it. Silence at its ends is cut,
// since it would lengthen the pause between songs. The files given are only read. Needs ffmpeg.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync } from 'node:fs'
import { extname, join, parse, resolve } from 'node:path'

const MUSIC = resolve(import.meta.dirname, '../music')
const KINDS = ['.wav', '.flac', '.aif', '.aiff', '.m4a', '.ogg', '.opus'] // (an mp3 in music/ is a readied song)
const LOUDNESS = -18 // LUFS: easy on the ears, and leaves room for most songs' peaks
const PEAK = -1 // dB: no peak goes over this; in a soft song the sharpest may have to be held back for it
const SILENT = 40 // dB under a song's own loudness counts as silence at its ends

// the title a song gets, from its file name; a # or % cannot be in a web address, so those are spelled out
const titled = (file) => parse(file).name.replace(/#(?=\d)/g, 'No. ').replace(/(?<=\d)%/g, ' percent').replace(/[#%]/g, '')

function ffmpeg(file, ...args) {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-y', '-i', file, '-map', '0:a:0', ...args], { encoding: 'utf8', maxBuffer: 1 << 28 })
  if (r.error) throw r.error.code === 'ENOENT' ? new Error('ffmpeg is needed: winget install ffmpeg, or brew install ffmpeg') : r.error
  if (r.status) throw new Error(`${file} could not be read as a song: ${r.stderr.trim().split('\n').pop()}`)
  return r.stderr
}

export function ready(file, dir = MUSIC) {
  const title = titled(file), out = join(dir, title + '.mp3'), part = out + '.part'
  const log = ffmpeg(file, '-af', 'ebur128=peak=true', '-f', 'null', '-')
  const [loudness, peak] = log.match(/Summary:[^]*?I:\s*(\S+) LUFS[^]*?Peak:\s*(\S+) dBFS/).slice(1).map(Number)
  // the moments it can be heard at, each by the loudness of the 0.4 s before it (so a little is left at both ends)
  const heard = [...log.matchAll(/ t:\s*([\d.]+) .*? M:\s*(-?[\d.]+)/g)].filter((m) => m[2] > loudness - SILENT).map((m) => +m[1])
  if (!heard.length) throw new Error(`${file} is silent`)
  const from = Math.max(0, heard[0] - 0.4), to = heard.at(-1)
  const gain = LOUDNESS - loudness, held = Math.max(0, peak + gain - PEAK), rate = +log.match(/Audio:.*? (\d+) Hz/)[1]
  // the limiter works at four times the rate, where it sees the peaks that lie between two samples
  const limit = held ? `,aresample=${rate * 4},alimiter=limit=${10 ** (PEAK / 20)}:attack=5:release=50:level=0:latency=1,aresample=${rate}` : ''
  mkdirSync(dir, { recursive: true })
  try {
    ffmpeg(file, '-af', `atrim=${from}:${to},asetpts=PTS-STARTPTS,volume=${gain}dB${limit}`, '-map_metadata', '-1', '-metadata', `title=${title}`, '-c:a', 'libmp3lame', '-q:a', '2', '-f', 'mp3', part)
    renameSync(part, out)
  } finally {
    rmSync(part, { force: true })
  }
  return { title, out, peak, gain, held, from, to }
}

// the songs in `dir` that have no readied copy yet, or have been replaced since
export function waiting(dir = MUSIC) {
  if (!existsSync(dir)) return []
  const time = (f) => (existsSync(f) ? statSync(f).mtimeMs : 0)
  return readdirSync(dir)
    .filter((f) => KINDS.includes(extname(f).toLowerCase()))
    .map((f) => join(dir, f))
    .filter((f) => time(f) > time(join(dir, titled(f) + '.mp3')))
}

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) {
  const given = process.argv.slice(2).map((f) => resolve(process.env.INIT_CWD || '.', f))
  const songs = given.length ? given : waiting()
  if (!songs.length) console.log('No new songs in music/. Put some there, or name them: npm run music -- "path/to/song.wav"')
  for (const file of songs) {
    try {
      const s = ready(file), len = Math.round(s.to - s.from), dB = (x) => (x > 0 ? '+' : '') + x.toFixed(1) + ' dB'
      console.log(`${s.title}: ${Math.floor(len / 60)}:${String(len % 60).padStart(2, '0')}, ${dB(s.gain)}, ${(statSync(s.out).size / 1e6).toFixed(1)} MB`)
      if (s.held > 0.05) console.log(`  (its sharpest peak is held back by ${s.held.toFixed(1)} dB, to make it as loud as the others)`)
      if (s.peak > 0) console.log(`  (the file given peaks ${s.peak.toFixed(1)} dB over full scale, which can distort where it is played as it is)`)
    } catch (e) {
      console.error(e.message)
      process.exitCode = 1
    }
  }
}
