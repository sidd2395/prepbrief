// Layout, tap-target, input-size, console-error and taps-to-result audit.
// AI endpoints are replayed from the real AI responses saved in baseline/ai-runs/
// (so result pages have realistic length) and cost nothing. Everything else hits the real app.
// Usage: NODE_PATH=<dir with playwright>/node_modules node layout-audit.js <outDir>
const { chromium } = require('playwright')
const fs = require('fs')
const path = require('path')

const BASE = process.env.APP_URL || 'http://localhost:3000'
const EXE = process.env.CHROME_EXE ||
  process.env.HOME + '/Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell'
const OUT = process.argv[2]
const RUNS = path.join(__dirname, '..', 'baseline', 'ai-runs')
fs.mkdirSync(OUT, { recursive: true })
const body = (n) => JSON.parse(fs.readFileSync(path.join(RUNS, `${n}.json`), 'utf8')).response.body
const REPLAY = { 'fit-score': body('fit-match-1'), 'tailor-resume': body('tailor-match'), 'generate-brief': body('brief-match') }

const WIDTHS = [375, 390, 768, 1440]

async function audit(page) {
  return page.evaluate(() => {
    const vw = window.innerWidth
    const overflow = document.documentElement.scrollWidth - vw
    const small = []
    document.querySelectorAll('button, a[href], input:not([type=hidden]), select, textarea, [role=button], [role=tab]').forEach((el) => {
      const r = el.getBoundingClientRect()
      const cs = getComputedStyle(el)
      if (!r.width || !r.height || cs.visibility === 'hidden' || cs.display === 'none' || el.type === 'file') return
      if (Math.round(r.height) < 44 || Math.round(r.width) < 44) {
        small.push(`${el.tagName.toLowerCase()} "${(el.innerText || el.getAttribute('aria-label') || el.placeholder || '').trim().replace(/\s+/g, ' ').slice(0, 40)}" ${Math.round(r.width)}x${Math.round(r.height)}`)
      }
    })
    const smallInputs = []
    document.querySelectorAll('input:not([type=file]):not([type=hidden]), textarea, select').forEach((el) => {
      const fsz = parseFloat(getComputedStyle(el).fontSize)
      if (el.getBoundingClientRect().width && fsz < 16) smallInputs.push(`${el.tagName.toLowerCase()}#${el.id || '?'} ${fsz}px`)
    })
    // Smallest visible text and any element wider than the viewport (readability without pinch zoom)
    let minFont = 99; const tiny = {}; const wide = []
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    while (walker.nextNode()) {
      const n = walker.currentNode
      if (!n.textContent.trim()) continue
      const el = n.parentElement
      const cs = getComputedStyle(el)
      if (cs.display === 'none' || cs.visibility === 'hidden' || !el.getBoundingClientRect().width) continue
      if (el.closest('.sr-only, .prepbrief-print-header')) continue
      const fsz = parseFloat(cs.fontSize)
      minFont = Math.min(minFont, fsz)
      if (fsz < 12) tiny[fsz] = (tiny[fsz] || 0) + 1
    }
    document.querySelectorAll('main *').forEach((el) => {
      const r = el.getBoundingClientRect()
      if (r.right > vw + 1 && getComputedStyle(el).position !== 'fixed') wide.push(el.tagName.toLowerCase() + '.' + String(el.className).slice(0, 40))
    })
    return { overflow, small, smallInputs, minFont, tinyText: tiny, wideElements: wide.slice(0, 5), pageHeight: document.documentElement.scrollHeight }
  })
}

async function newPage(browser, w, consoleErrors) {
  const mobile = w < 768
  const ctx = await browser.newContext({ viewport: { width: w, height: mobile ? 844 : 900 }, hasTouch: w < 1024, isMobile: mobile, deviceScaleFactor: 2 })
  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('i')) { localStorage.clear(); sessionStorage.setItem('i', '1') } } catch {} })
  const page = await ctx.newPage()
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()) })
  page.on('pageerror', (e) => consoleErrors.push(String(e)))
  await page.route(/\/api\/v1\/(fit-score|tailor-resume|generate-brief)/, async (route) => {
    const key = Object.keys(REPLAY).find((k) => route.request().url().includes(k))
    await new Promise((r) => setTimeout(r, 400))
    route.fulfill({ json: REPLAY[key] })
  })
  return { ctx, page, mobile }
}

const DONE = { Fit: 'Why this score', Tailor: 'Wording swaps', Brief: 'Likely Interview Questions' }

;(async () => {
  const browser = await chromium.launch({ executablePath: EXE })
  const report = {}
  for (const w of WIDTHS) {
    const consoleErrors = []
    const r = (report[w] = { states: {} })

    // 1) Taps from landing to first result, per mode, using only the in-app sample job + demo resume
    r.tapsToFirstResult = {}
    for (const mode of ['Fit', 'Tailor', 'Brief']) {
      const { ctx, page, mobile } = await newPage(browser, w, consoleErrors)
      const tap = (loc) => (mobile ? loc.tap() : loc.click())
      await page.goto(BASE)
      const steps = []
      if (mode !== 'Fit') { await tap(page.getByRole('tab', { name: new RegExp(mode) }).first()); steps.push(`tab ${mode}`) }
      await tap(page.getByRole('button', { name: /use a sample job posting/i })); steps.push('Use a sample job posting')
      await tap(page.getByRole('button', { name: /try with demo resume/i })); steps.push('Try with demo resume')
      await tap(page.locator('button[type=submit]')); steps.push('submit')
      await page.getByText(DONE[mode]).first().waitFor({ timeout: 15000 })
      r.tapsToFirstResult[mode] = { taps: steps.length, steps }
      await ctx.close()
    }

    // 2) Measurements on each state
    const { ctx, page } = await newPage(browser, w, consoleErrors)
    await page.goto(BASE)
    await page.waitForTimeout(500)
    await page.screenshot({ path: path.join(OUT, `${w}-landing-viewport.png`) })
    await page.screenshot({ path: path.join(OUT, `${w}-landing-full.png`), fullPage: true })
    r.states.landing = await audit(page)
    // Above the fold: is a primary action visible in the first viewport?
    r.aboveFold = await page.evaluate(() => {
      const vh = window.innerHeight
      const inView = (el) => { const b = el.getBoundingClientRect(); return b.top >= 0 && b.bottom <= vh && b.width > 0 }
      const names = [...document.querySelectorAll('button, a[href], [role=tab], textarea, input')].filter(inView)
        .map((el) => (el.innerText || el.getAttribute('aria-label') || el.placeholder || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 40))
      const submit = document.querySelector('button[type=submit]')
      return { interactiveInFirstViewport: names, submitTop: Math.round(submit.getBoundingClientRect().top + window.scrollY), viewportHeight: vh }
    })

    await page.getByRole('button', { name: /use a sample job posting/i }).click()
    await page.getByRole('button', { name: /try with demo resume/i }).click()
    for (const mode of ['Fit', 'Tailor', 'Brief']) {
      await page.getByRole('tab', { name: new RegExp(mode) }).first().click()
      await page.locator('button[type=submit]').click()
      await page.getByText(DONE[mode]).first().waitFor({ timeout: 15000 })
      await page.waitForTimeout(800)
      await page.screenshot({ path: path.join(OUT, `${w}-result-${mode.toLowerCase()}-full.png`), fullPage: true })
      r.states[`result-${mode}`] = await audit(page)
    }
    await page.getByRole('tab', { name: /Track/ }).first().click()
    await page.waitForTimeout(400)
    await page.screenshot({ path: path.join(OUT, `${w}-tracker-full.png`), fullPage: true })
    r.states.tracker = await audit(page)
    await ctx.close()
    r.consoleErrors = consoleErrors
  }
  await browser.close()
  fs.writeFileSync(path.join(OUT, 'layout-audit.json'), JSON.stringify(report, null, 2))
  for (const [w, r] of Object.entries(report)) {
    console.log(`\n${w}px  taps: ${Object.entries(r.tapsToFirstResult).map(([m, v]) => `${m}=${v.taps}`).join(' ')}  consoleErrors=${r.consoleErrors.length}  submitTop=${r.aboveFold.submitTop}/${r.aboveFold.viewportHeight}`)
    for (const [s, v] of Object.entries(r.states)) {
      console.log(`  ${s}: overflow=${v.overflow} small=${v.small.length} smallInputs=${v.smallInputs.length} minFont=${v.minFont} tiny=${JSON.stringify(v.tinyText)} wide=${v.wideElements.length} h=${v.pageHeight}`)
    }
  }
})().catch((e) => { console.error(e); process.exit(1) })
