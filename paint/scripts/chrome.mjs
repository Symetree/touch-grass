// Launches the installed Chrome for the scripts on macOS, Windows or Linux.
// CHROME=<path to the Chrome executable> overrides the search.
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import puppeteer from 'puppeteer-core'

const CANDIDATES = {
  darwin: ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'],
  win32: [process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA]
    .filter(Boolean)
    .map((root) => join(root, 'Google', 'Chrome', 'Application', 'chrome.exe')),
  linux: ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser'],
}

function findChrome() {
  if (process.env.CHROME) return process.env.CHROME
  const found = (CANDIDATES[process.platform] || []).find((p) => existsSync(p))
  if (!found) throw new Error(`Chrome not found for ${process.platform}; set CHROME to its executable path`)
  return found
}

// ANGLE backend for WebGL: Metal on macOS, Direct3D 11 on Windows, Chrome's default elsewhere.
const ANGLE = { darwin: ['--use-angle=metal'], win32: ['--use-angle=d3d11'] }[process.platform] || []

export function launch({ args = [], ...options } = {}) {
  return puppeteer.launch({ executablePath: findChrome(), headless: 'new', args: [...ANGLE, ...args], ...options })
}
