import { resolve } from 'node:path'
import { defineConfig } from 'vite'

// Two pages: the tool, and the field in it, which is the paint game (../paint, with its own node_modules)
const page = (name) => resolve(import.meta.dirname, name)
export default defineConfig({
  publicDir: '../paint/public', // (its reference pictures)
  server: { fs: { allow: ['..'] } },
  build: { rolldownOptions: { input: { main: page('index.html'), field: page('field.html') } } },
})
