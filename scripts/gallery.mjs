// Capture gallery screenshots across angles / times / relay states.
// All waits are frame-synchronized: SwiftShader runs at ~1-2 fps.
import { chromium } from 'playwright-core'
import fs from 'fs'

const SHOTS = 'shots'
fs.mkdirSync(SHOTS, { recursive: true })
const BASE = process.env.BASE_URL || 'http://localhost:5173'

const browser = await chromium.launch({
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
})
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
page.on('pageerror', e => console.log('[pageerror]', e.message.slice(0, 300)))

async function frames(n = 3) {
  await page.evaluate(k => { window.__SHOTMARK__ = (window.__RAF__ || 0) + k }, n)
  await page.waitForFunction(() => (window.__RAF__ || 0) >= window.__SHOTMARK__, null, { timeout: 180000 })
}

async function waitFirstFrame() {
  await page.waitForFunction(() => (window.__RAF__ || 0) > 0, null, { timeout: 240000 })
}

async function shot(name) {
  await wait(1100)
  try {
    const data = await page.evaluate(() => {
      const c = document.querySelector('canvas')
      return c ? c.toDataURL('image/png') : null
    })
    if (data) {
      fs.writeFileSync(`${SHOTS}/${name}.png`, Buffer.from(data.split(',')[1], 'base64'))
      console.log('✓', name)
    }
  } catch (e) {
    console.log('✗', name, e.message)
  }
}

async function setLook(y, p) {
  await page.evaluate(([y, p]) => window.__LOOK__(y, p), [y, p])
  await page.waitForFunction(
    t => Math.abs(window.__CAM__.rotation.y - t) < 0.06,
    y,
    { timeout: 20000 }
  )
  await frames(2)
}

async function setPos(x, y, z) {
  await page.evaluate(([x, y, z]) => window.__POS__(x, y, z), [x, y, z])
  await page.waitForFunction(
    ([x, z]) => Math.hypot(window.__CAM__.position.x - x, window.__CAM__.position.z - z) < 0.1,
    [x, z],
    { timeout: 20000 }
  )
  await frames(2)
}

const wait = ms => page.waitForTimeout(ms)

await page.goto(BASE, { waitUntil: 'domcontentloaded' })
await page.waitForSelector('input[type=password]', { timeout: 15000 })
await page.fill('input[type=password]', 'se7enx-local')
await page.click('button[type=submit]')
await page.waitForFunction(() => ['intro', 'free'].includes(window.__SE7ENX__?.getState().phase), null, { timeout: 25000 })
if ((await page.evaluate(() => window.__SE7ENX__.getState().phase)) === 'intro') {
  await waitFirstFrame() // shader compile can take a while under SwiftShader
  await frames(14) // a few seconds of flight
  await shot('g0-intro-flight')
  await page.evaluate(() => window.dispatchEvent(new Event('se7enx-skip-intro')))
}
await page.waitForFunction(() => window.__SE7ENX__.getState().phase === 'free', null, { timeout: 12000 })
await frames(3)

// both lamps ON for interior shots
await page.evaluate(async () => {
  const s = window.__SE7ENX__.getState()
  const t = s.token
  for (const id of [0, 1]) {
    if (!s.hw.relays[id].on) {
      await fetch('/api/relay', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t },
        body: JSON.stringify({ id, on: true })
      })
    }
  }
})
await frames(4)

await setPos(0.6, 1.62, 0.9)
await setLook(Math.PI / 2 * 0.97, -0.03)
await shot('g1-spawn-switchwall')

await setPos(1.7, 1.62, 1.5)
await setLook(0.75, -0.05)
await shot('g2-bed')

await setPos(0.0, 1.62, -0.3)
await setLook(Math.PI, -0.02)
await shot('g3-window-view')

await setPos(0.3, 1.62, 0.3)
await setLook(-Math.PI / 2 * 0.88, -0.1)
await shot('g4-desk')

await setPos(-2.0, 1.62, 1.053)
await setLook(Math.PI / 2, -0.343)
await shot('g5-switch-closeup')

await page.evaluate(() => window.__SE7ENX__.getState().setTime(18.6))
await setPos(1.8, 1.62, -1.4)
await setLook(Math.PI * 0.6, -0.04)
await frames(6)
await shot('g6-sunset')

await page.evaluate(() => window.__SE7ENX__.getState().setTime(21.5))
await frames(6)
await shot('g7-night-lamps')

await setPos(0.3, 1.6, -0.15)
await setLook(Math.PI - 0.07, -0.03)
await shot('g8-night-window')

await page.evaluate(() => {
  const s = window.__SE7ENX__.getState()
  s.setTime(14)
  s.setWeather('rain')
})
await frames(5)
await shot('g9-rain')

await browser.close()
console.log('gallery done')
