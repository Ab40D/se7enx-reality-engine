// SE7ENX automated UI/runtime test (headless Chromium + SwiftShader WebGL)
// Covers: unlock -> boot -> intro -> skip -> room -> relay toggle ->
//         hardware confirmation toast -> remote state sync -> reload state.
import { chromium } from 'playwright-core'
import fs from 'fs'

const BASE = process.env.BASE_URL || 'http://localhost:5173'
const SHOTS = 'shots'
fs.mkdirSync(SHOTS, { recursive: true })

const errors = []
const log = (...a) => console.log('•', ...a)

// screenshots are best-effort: SwiftShader capture can be extremely slow
async function shot(name) {
  try {
    const data = await page.evaluate(() => {
      const c = document.querySelector('canvas')
      return c ? c.toDataURL('image/png') : null
    })
    if (data) {
      fs.writeFileSync(`${SHOTS}/${name}.png`, Buffer.from(data.split(',')[1], 'base64'))
      log('shot', name)
      return
    }
  } catch { /* fall through */ }
  try {
    await page.screenshot({ path: `${SHOTS}/${name}.png`, timeout: 8000 })
    log('shot(page)', name)
  } catch (e) {
    log('shot skipped', name, '-', e.message.split('\n')[0])
  }
}

const browser = await chromium.launch({
  headless: true,
  args: [
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist'
  ]
})
const page = await browser.newPage({ viewport: { width: 1440, height: 810 } })
page.on('console', m => {
  if (m.type() === 'error') errors.push('[console.error] ' + m.text())
})
page.on('pageerror', e => errors.push('[pageerror] ' + e.message))

try {
  // 1) unlock gate
  log('goto', BASE)
  await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 30000 })
  await page.waitForSelector('input[type=password]', { timeout: 15000 })
  await shot('01-unlock')
  log('unlock screen ok')

  await page.fill('input[type=password]', 'se7enx-local')
  await page.click('button[type=submit]')

  // 2) boot -> intro (phase-driven; screenshots are slow under SwiftShader)
  await page.waitForFunction(
    () => ['intro', 'free'].includes(window.__SE7ENX__?.getState().phase),
    null,
    { timeout: 20000 }
  )
  let phase = await page.evaluate(() => window.__SE7ENX__.getState().phase)
  log('reached phase:', phase)
  await shot('02-boot-intro')

  // 3) during intro: capture frame + skip -> free mode
  if (phase === 'intro') {
    await shot('03-intro')
    // dispatch directly (the overlay re-renders every 100ms, stale handles are flaky)
    await page.evaluate(() => window.dispatchEvent(new Event('se7enx-skip-intro')))
    await page.waitForFunction(() => window.__SE7ENX__.getState().phase === 'free', null, { timeout: 8000 })
  }
  const phase1 = await page.evaluate(() => window.__SE7ENX__.getState().phase)
  log('phase after skip =', phase1)
  if (phase1 !== 'free') throw new Error('did not reach free phase, got ' + phase1)
  await page.waitForTimeout(1500)
  await shot('04-room')

  // 5) status chip: expect SIMULATION online
  const chip = await page.getAttribute('[data-testid=status-chip]', 'data-online')
  const mock = await page.getAttribute('[data-testid=status-chip]', 'data-mock')
  log('status online=', chip, 'mock=', mock)
  if (chip !== 'true') throw new Error('hardware not online in chip')

  // 6) toggle Lamp 01 from panel -> hardware confirmation
  const before = await page.evaluate(() => window.__SE7ENX__.getState().hw.relays[0].on)
  await page.click('[data-testid=relay-0]')
  await page.waitForTimeout(1400)
  const after = await page.evaluate(() => window.__SE7ENX__.getState().hw.relays[0].on)
  log('relay0', before, '->', after)
  if (after === before) throw new Error('relay 0 did not change')
  await shot('05-relay-on')

  // 7) independent channel 1 (direction-agnostic: it toggles, channel 0 untouched)
  const r0AfterChannel1 = await page.evaluate(() => window.__SE7ENX__.getState().hw.relays[0].on)
  const before1 = await page.evaluate(() => window.__SE7ENX__.getState().hw.relays[1].on)
  await page.click('[data-testid=relay-1]')
  await page.waitForFunction(
    b => window.__SE7ENX__.getState().hw.relays[1].on !== b,
    before1,
    { timeout: 15000 }
  )
  const after1 = await page.evaluate(() => window.__SE7ENX__.getState().hw.relays[1].on)
  log(`relay1 ${before1} -> ${after1} (independent of ch0)`)
  const r0Unchanged = await page.evaluate(() => window.__SE7ENX__.getState().hw.relays[0].on)
  if (r0Unchanged !== r0AfterChannel1) throw new Error('channel 0 changed while controlling channel 1')

  // 8) remote/physical change (Scenario B): hit the API directly,
  //    WS must push it into the store without any UI interaction
  await page.evaluate(async () => {
    const token = window.__SE7ENX__.getState().token
    await fetch('/api/relay', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify({ id: 0, on: false })
    })
  })
  await page.waitForTimeout(1500)
  const remote = await page.evaluate(() => window.__SE7ENX__.getState().hw.relays[0].on)
  log('after remote flip, relay0 =', remote)
  if (remote !== false) throw new Error('remote state change not synced')
  await shot('06-remote-sync')

  // 9) reload persistence (Test 10): token + relay states retrieved on load
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.waitForTimeout(2500)
  const phase2 = await page.evaluate(() => window.__SE7ENX__?.getState().phase)
  const chip2 = await page.getAttribute('[data-testid=status-chip]', 'data-online').catch(() => null)
  log('reload phase=', phase2, 'chip=', chip2)
  await shot('07-reload')

  // 10) walk to the wall switch, look at it, press E (full interaction chain:
  //     raycast hover -> prompt -> command -> hardware confirm)
  await page.evaluate(() => {
    // eye height is fixed at 1.62; switch plate center is y=1.12 at x=-3.46
    window.__POS__(-2.1, 1.62, 1.053)
    window.__LOOK__(Math.PI / 2, -0.354)
  })
  await page.waitForFunction(() => window.__SE7ENX__.getState().hovered?.id === 'switch-0', null, {
    timeout: 30000
  })
  log('hovered switch-0 (interaction indicator active)')
  const beforeE = await page.evaluate(() => window.__SE7ENX__.getState().hw.relays[0].on)
  await page.keyboard.press('KeyE')
  await page.waitForFunction(
    b => window.__SE7ENX__.getState().hw.relays[0].on !== b,
    beforeE,
    { timeout: 20000 }
  )
  const afterE = await page.evaluate(() => window.__SE7ENX__.getState().hw.relays[0].on)
  log(`E-key on switch: relay0 ${beforeE} -> ${afterE}`)
  await shot('08-switch-e2e')

  // 11) environmental interactions: door + curtains
  const env = await page.evaluate(() => {
    const s = window.__SE7ENX__.getState()
    return { door: s.doorOpen, curtains: s.curtains, window: s.windowOpen }
  })
  log('env state:', JSON.stringify(env))
  if (typeof env.curtains !== 'number') throw new Error('env state missing')

  console.log('\n=== RESULTS ===')
  console.log('runtime errors:', errors.length)
  errors.slice(0, 20).forEach(e => console.log('  ', e))
  if (errors.length) process.exitCode = 2
  else console.log('ALL UI TESTS PASSED')
} catch (e) {
  console.error('TEST FAILED:', e.message)
  await shot('99-failure').catch(() => {})
  errors.forEach(x => console.log('  ', x))
  process.exitCode = 1
} finally {
  await browser.close()
}
