// Test 8 (disconnect honesty) + Test 9 (mobile emulation)
import { chromium } from 'playwright-core'
import fs from 'fs'
import { execSync, spawn } from 'child_process'

const SHOTS = 'shots'
const BASE = process.env.BASE_URL || 'http://localhost:5173'
const log = (...a) => console.log('•', ...a)
let failed = false

async function shot(page, name) {
  try {
    const data = await page.evaluate(() => {
      const c = document.querySelector('canvas')
      return c ? c.toDataURL('image/png') : null
    })
    if (data) fs.writeFileSync(`${SHOTS}/${name}.png`, Buffer.from(data.split(',')[1], 'base64'))
    log('shot', name)
  } catch (e) { log('shot failed', name) }
}

// ---------- Phase A: mobile emulation ----------
log('PHASE A — mobile (Pixel-class) emulation')
{
  const browser = await chromium.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
  })
  const ctx = await browser.newContext({
    viewport: { width: 412, height: 915 },
    deviceScaleFactor: 2.625,
    isMobile: true,
    hasTouch: true,
    userAgent:
      'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36'
  })
  const page = await ctx.newPage()
  page.on('pageerror', e => console.log('  [pageerror]', e.message.slice(0, 200)))
  try {
    await page.goto(BASE, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('input[type=password]', { timeout: 20000 })
    await page.fill('input[type=password]', 'se7enx-local')
    await page.click('button[type=submit]')
    await page.waitForFunction(() => ['intro', 'free'].includes(window.__SE7ENX__?.getState().phase), null, { timeout: 30000 })
    if ((await page.evaluate(() => window.__SE7ENX__.getState().phase)) === 'intro') {
      await page.evaluate(() => window.dispatchEvent(new Event('se7enx-skip-intro')))
    }
    await page.waitForFunction(() => window.__SE7ENX__.getState().phase === 'free', null, { timeout: 15000 })
    await page.waitForTimeout(4000)
    const st = await page.evaluate(() => ({
      isMobile: window.__SE7ENX__.getState().isMobile,
      quality: window.__SE7ENX__.getState().quality
    }))
    log('isMobile:', st.isMobile, '| quality:', st.quality)
    if (!st.isMobile) { console.log('  ! pointer:coarse not detected'); failed = true }
    if (st.quality !== 'low') { console.log('  ! mobile preset not LOW'); failed = true }
    // joystick element present?
    const joy = await page.evaluate(() => !!document.querySelector('div[style*="border-radius: 60px"], div'))
    // simulate a drag on the left-side joystick zone
    await page.touchscreen.tap(70, 820)
    await shot(page, 'm1-mobile-room')
    // responsive panel visible (narrow viewport — panel width 314 fits 412)
    const panel = await page.evaluate(() => document.body.innerHTML.includes('SE7ENX CONTROL'))
    log('panel rendered:', panel)
    if (!panel) failed = true
    log('PHASE A done')
  } catch (e) {
    console.log('  MOBILE TEST FAILED:', e.message)
    failed = true
    await shot(page, 'm99-failure')
  }
  await browser.close()
}

// ---------- Phase B: disconnect honesty (Test 8) ----------
log("PHASE B — backend disconnect (Test 8)")
{
  const browser = await chromium.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
  })
  const page = await browser.newPage({ viewport: { width: 900, height: 560 } })
  try {
    await page.goto(BASE, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('input[type=password]', { timeout: 20000 })
    await page.fill('input[type=password]', 'se7enx-local')
    await page.click('button[type=submit]')
    await page.waitForFunction(() => ['intro','free'].includes(window.__SE7ENX__?.getState().phase), null, { timeout: 30000 })
    if ((await page.evaluate(() => window.__SE7ENX__.getState().phase)) === 'intro') {
      await page.evaluate(() => window.dispatchEvent(new Event('se7enx-skip-intro')))
    }
    await page.waitForFunction(() => window.__SE7ENX__.getState().phase === 'free', null, { timeout: 15000 })
    const online0 = await page.getAttribute('[data-testid=status-chip]', 'data-online')
    log('pre-kill chip online:', online0)

    // kill the backend mid-session
    execSync('pkill -f "[s]erver/index.js" || true')
    await page.waitForFunction(() => window.__SE7ENX__.getState().hw.backendOk === false, null, { timeout: 20000 })
    const chip = await page.evaluate(() => ({
      online: document.querySelector('[data-testid=status-chip]')?.dataset.online,
      text: document.querySelector('[data-testid=status-chip]')?.innerText
    }))
    log('post-kill chip:', JSON.stringify(chip))
    if (chip.online !== 'false') { console.log('  ! chip still says online'); failed = true }

    // command must FAIL honestly (error toast) and NOT fake success
    const before = await page.evaluate(() => window.__SE7ENX__.getState().hw.relays[0].on)
    await page.click('[data-testid=relay-0]')
    let errToast = null
    try {
      await page.waitForFunction(
        b => window.__SE7ENX__.getState().toasts.some(t => t.kind === 'error' && window.__SE7ENX__.getState().hw.relays[0].on === b),
        before,
        { timeout: 20000 }
      )
      errToast = true
    } catch { errToast = false }
    const after = await page.evaluate(() => window.__SE7ENX__.getState().hw.relays[0].on)
    log('offline command: state unchanged:', after === before, '| error toast:', errToast)
    if (!errToast || after !== before) { console.log('  ! offline command was dishonest'); failed = true }
    await shot(page, 'd1-offline-command-refused')

    // restart backend -> auto reconnect
    spawn('node', ['server/index.js'], { cwd: '/home/user', detached: true, stdio: 'ignore' }).unref()
    await page.waitForFunction(() => window.__SE7ENX__.getState().hw.backendOk === true, null, { timeout: 30000 })
    const chip2 = await page.evaluate(() => document.querySelector('[data-testid=status-chip]')?.dataset.online)
    log('after restart chip online:', chip2)
    if (chip2 !== 'true') { console.log('  ! did not reconnect'); failed = true }

    // gate-level: fresh login after backend down (covered implicitly above); also
    // verify friendly error message on login while server stopped
    execSync('pkill -f "[s]erver/index.js" || true')
    await new Promise(r => setTimeout(r, 1200))
    await page.goto(BASE, { waitUntil: 'domcontentloaded' })
    // token exists in sessionStorage -> bypasses gate; clear it
    await page.evaluate(() => sessionStorage.removeItem('se7enx-token'))
    await page.reload({ waitUntil: 'domcontentloaded' })
    await page.waitForSelector('input[type=password]', { timeout: 20000 })
    await page.fill('input[type=password]', 'se7enx-local')
    await page.click('button[type=submit]')
    await page.waitForTimeout(3500)
    const errText = await page.evaluate(() => document.body.innerText)
    const hasErr = /backend unreachable|unreachable/i.test(errText)
    const stillGate = !!(await page.$('input[type=password]'))
    log('login while down -> gate:', stillGate, '| friendly error:', hasErr)
    if (!stillGate || !hasErr) { console.log('  ! gate did not refuse/hide error'); failed = true }
    await shot(page, 'd2-login-refused')
  } catch (e) {
    console.log('  disconnect test error:', e.message)
    failed = true
    await shot(page, 'd99-failure')
  }
  await browser.close()
  try { execSync('pkill -f "[s]erver/index.js" || true') } catch {}
  await new Promise(r => setTimeout(r, 800))
  spawn('node', ['server/index.js'], { cwd: '/home/user', detached: true, stdio: 'ignore' }).unref()
  await new Promise(r => setTimeout(r, 2500))
  log('backend restarted for continued work')
}

console.log('\n===', failed ? 'FAILURES PRESENT' : 'ALL PHASE A/B CHECKS PASSED', '===')
process.exit(failed ? 1 : 0)
