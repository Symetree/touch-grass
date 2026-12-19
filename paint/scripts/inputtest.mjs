// Real input on the game camera: only the wheel (zoom) and A / D (turn) move it; drags must not.
import puppeteer from 'puppeteer-core'
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'], defaultViewport: { width: 1920, height: 1080, deviceScaleFactor: 1 } })
const page = await browser.newPage()
page.on('pageerror', (e) => console.log('pageerror:', e.message))
await page.goto('http://localhost:5190/?clean', { waitUntil: 'networkidle0' })
const cam = () => page.evaluate(() => { const c = window.__paint.G.goal; return Object.fromEntries(Object.entries(c).map(([k, v]) => [k, +v.toFixed(2)])) })
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
console.log('start       ', await cam())
for (const button of ['left', 'right', 'middle']) {
  await page.mouse.move(960, 540); await page.mouse.down({ button }); for (let i = 1; i <= 10; i++) await page.mouse.move(960 - i * 30, 540 + i * 20); await page.mouse.up({ button })
}
console.log('3 drags     ', await cam(), '(must be unchanged)')
for (const k of ['w', 's', 'q', 'e']) { await page.keyboard.down(k); await wait(300); await page.keyboard.up(k) }
console.log('W S Q E     ', await cam(), '(must be unchanged)')
await page.keyboard.down('d'); await wait(500); await page.keyboard.up('d')
console.log('D 0.5 s     ', await cam(), '(yaw up ~35)')
await page.keyboard.down('a'); await wait(1000); await page.keyboard.up('a')
console.log('A 1 s       ', await cam(), '(yaw down ~70)')
await page.mouse.wheel({ deltaY: 300 })
console.log('wheel out   ', await cam())
await page.mouse.wheel({ deltaY: -2000 })
console.log('wheel in    ', await cam(), '(clamped at the closest zoom)')
await browser.close()
