// Every song in music/, under its file name: put one there with `npm run music`, or delete one, and the game
// follows. (A # or % cannot be in a web address: a file with one is left out, where it would stop the game.)
const files = import.meta.glob(['../music/*.mp3', '!../music/*[#%]*'], { query: '?url', import: 'default', eager: true })
export const SONGS = Object.entries(files)
  .map(([file, url]) => ({ title: file.slice(file.lastIndexOf('/') + 1, -4), url }))
  .sort((a, b) => a.title.localeCompare(b.title, 'en', { numeric: true })) // (2 before 10)
