// Every sound in sounds/, by its folder and its name: 'cut/fescue' is sounds/cut/fescue.wav. Files that differ only in a
// number at the end (fescue-1.wav, fescue-2.wav) are takes of one sound, and the game picks among them. Put another file in
// one's place, add a take or delete one, and the game follows: sounds/README.md says what each is for.
// (A # or % cannot be in a web address: a file with one is left out, where it would stop the game.)
const files = import.meta.glob(['../sounds/*/*.{wav,mp3,ogg,opus,m4a,aac,flac,webm}', '!../sounds/*/*[#%]*'], { query: '?url', import: 'default', eager: true, caseSensitive: false })
const nameOf = (file) => file.toLowerCase().replace(/[-_ ]*\(?\d*\)?\.\w+$/, '')

export const SOUNDS = {} // { name: [{ file, url }] }
for (const [path, url] of Object.entries(files)) {
  const file = path.split('/').slice(-2).join('/')
  ;(SOUNDS[nameOf(file)] ??= []).push({ file, url })
}
