// Error states (5) and keyboard-only flow. No real AI calls:
// - unreadable file: real backend (rejected before the AI is called)
// - JD too short: real frontend validation
// - rate limit / AI failure: response bodies copied from the backend's real error handlers
// - network down: browser set offline
// Usage: NODE_PATH=<dir with playwright>/node_modules node errors-and-keyboard.js <outDir>
const { chromium } = require('playwright')
const fs = require('fs')
const path = require('path')

const BASE = process.env.APP_URL || 'http://localhost:3000'
const EXE = process.env.CHROME_EXE ||
  process.env.HOME + '/Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell'
const OUT = process.argv[2]
const FIX = path.join(__dirname, '..', 'fixtures')
const RUNS = path.join(__dirname, '..', 'baseline', 'ai-runs')
fs.mkdirSync(OUT, { recursive: true })
const FIT = JSON.parse(fs.readFileSync(path.join(RUNS, 'fit-match-1.json'), 'utf8')).response.body
const TAILOR = JSON.parse(fs.readFileSync(path.join(RUNS, 'tailor-match.json'), 'utf8')).response.body

async function ctxPage(browser, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, ...opts })
  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('i')) { localStorage.clear(); sessionStorage.setItem('i', '1') } } catch {} })
  const page = await ctx.newPage()
  return { ctx, page }
}

const ERRORS = [
  {
    name: 'unreadable-file',
    setup: async (page) => {
      await page.getByRole('button', { name: /use a sample job posting/i }).click()
      const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: /upload pdf or docx/i }).click()])
      await chooser.setFiles(path.join(FIX, 'resume-scanned-no-text.pdf'))
    },
  },
  {
    name: 'jd-too-short',
    setup: async (page) => {
      await page.locator('#jd-text').fill('Product designer, Singapore.')
      await page.getByRole('button', { name: /try with demo resume/i }).click()
    },
  },
  {
    name: 'rate-limit',
    route: { status: 429, json: { error: { code: 'RATE_LIMITED', message: "You've hit the limit of 10 fit scores per hour. Please try again a little later." } } },
  },
  {
    name: 'ai-failure',
    route: { status: 500, json: { error: { code: 'LLM_ERROR', message: 'Failed to generate fit score. Please try again.' } } },
  },
  { name: 'network-down', offline: true },
]

;(async () => {
  const browser = await chromium.launch({ executablePath: EXE })
  const results = { errors: [], keyboard: {} }

  for (const e of ERRORS) {
    const { ctx, page } = await ctxPage(browser)
    if (e.route) await page.route(/\/api\/v1\/fit-score/, (r) => r.fulfill(e.route))
    await page.goto(BASE)
    if (e.setup) await e.setup(page)
    else {
      await page.getByRole('button', { name: /use a sample job posting/i }).click()
      await page.getByRole('button', { name: /try with demo resume/i }).click()
    }
    if (e.offline) await ctx.setOffline(true)
    await page.locator('button[type=submit]').click()
    await page.waitForTimeout(2500)
    const alert = await page.getByRole('alert').allInnerTexts().catch(() => [])
    const inline = await page.locator('p.text-red-400').allInnerTexts()
    await page.screenshot({ path: path.join(OUT, `error-${e.name}.png`) })
    // what recovery controls are visible near the message?
    const controls = await page.evaluate(() => {
      const a = document.querySelector('[role=alert]')
      return a ? [...a.querySelectorAll('button, a')].map((b) => b.innerText.trim()) : []
    })
    const rec = { name: e.name, alert, inlineFieldErrors: inline, controlsInsideMessage: controls }
    results.errors.push(rec)
    console.log(JSON.stringify(rec))
    await ctx.close()
  }

  // ---------- Keyboard-only flow (desktop, no mouse) ----------
  {
    const { ctx, page } = await ctxPage(browser, { viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false })
    await page.route(/\/api\/v1\/fit-score/, (r) => r.fulfill({ json: FIT }))
    await page.route(/\/api\/v1\/tailor-resume/, (r) => r.fulfill({ json: TAILOR }))
    await page.goto(BASE)
    const stops = []
    let tabs = 0
    const focusInfo = () => page.evaluate(() => {
      const el = document.activeElement
      if (!el || el === document.body) return null
      const cs = getComputedStyle(el)
      const visible = (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0) || (cs.boxShadow && cs.boxShadow !== 'none')
      return { label: (el.innerText || el.getAttribute('aria-label') || el.placeholder || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 40), tag: el.tagName.toLowerCase(), visibleFocus: visible, outline: `${cs.outlineStyle} ${cs.outlineWidth}`, boxShadow: cs.boxShadow.slice(0, 40) }
    })
    async function tabTo(re, max = 40) {
      for (let i = 0; i < max; i++) {
        await page.keyboard.press('Tab'); tabs++
        const f = await focusInfo()
        if (f) stops.push(f)
        if (f && re.test(f.label)) return f
      }
      throw new Error('could not reach ' + re)
    }
    const flow = []
    try {
      await tabTo(/use a sample job posting/i); await page.keyboard.press('Enter'); flow.push('sample job: ok')
      await tabTo(/preview demo resume/i); await page.keyboard.press('Enter'); await page.waitForTimeout(500)
      const dialogOpen = await page.getByRole('dialog').isVisible()
      await page.screenshot({ path: path.join(OUT, 'keyboard-modal-open.png') })
      await page.keyboard.press('Escape'); await page.waitForTimeout(300)
      const dialogClosed = !(await page.getByRole('dialog').isVisible().catch(() => false))
      const focusAfterClose = await focusInfo()
      flow.push(`demo preview: opened=${dialogOpen} closedWithEsc=${dialogClosed} focusReturnedTo="${focusAfterClose?.label}"`)
      // the demo button is before the preview link; go back with Shift+Tab
      for (let i = 0; i < 5; i++) {
        await page.keyboard.press('Shift+Tab'); tabs++
        const f = await focusInfo()
        if (f && /try with demo resume/i.test(f.label)) break
      }
      await page.keyboard.press('Enter'); flow.push('try demo: ok')
      await tabTo(/score my fit/i); await page.screenshot({ path: path.join(OUT, 'keyboard-focus-submit.png') })
      await page.keyboard.press('Enter')
      await page.getByText('Why this score').first().waitFor({ timeout: 10000 }); flow.push('fit result: ok')
      await tabTo(/next: tailor/i); await page.screenshot({ path: path.join(OUT, 'keyboard-focus-next-step.png') })
      await page.keyboard.press('Enter'); await page.waitForTimeout(400)
      await tabTo(/tailor my resume/i); await page.keyboard.press('Enter')
      await page.getByText('Wording swaps').first().waitFor({ timeout: 10000 }); flow.push('tailor result via next-step: ok')
    } catch (err) { flow.push('FAILED: ' + err.message) }
    const noFocusRing = stops.filter((s) => !s.visibleFocus)
    results.keyboard = { totalTabPresses: tabs, flow, focusStops: stops.length, stopsWithoutVisibleFocus: noFocusRing }
    console.log(JSON.stringify({ tabs, flow, focusStops: stops.length, noFocusRing }, null, 1))
    await ctx.close()
  }

  await browser.close()
  fs.writeFileSync(path.join(OUT, 'errors-and-keyboard.json'), JSON.stringify(results, null, 2))
})().catch((e) => { console.error(e); process.exit(1) })
