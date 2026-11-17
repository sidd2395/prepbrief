// Real AI runs through the UI (costs money). Usage:
//   NODE_PATH=<dir with playwright>/node_modules node real-ai-runs.js <outDir> [runName ...]
// Each run uses a fresh browser context, the demo resume, and a fixture JD.
const { chromium } = require('playwright')
const fs = require('fs')
const path = require('path')

const BASE = process.env.APP_URL || 'http://localhost:3000'
const EXE = process.env.CHROME_EXE ||
  process.env.HOME + '/Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell'
const FIX = path.join(__dirname, '..', 'fixtures')
const OUT = process.argv[2]
const ONLY = process.argv.slice(3)
fs.mkdirSync(OUT, { recursive: true })

const JD_MATCH = fs.readFileSync(path.join(FIX, 'jd-match-senior-ux-fintech.txt'), 'utf8')
const JD_MISMATCH = fs.readFileSync(path.join(FIX, 'jd-mismatch-senior-backend-go.txt'), 'utf8')

const RUNS = [
  { name: 'fit-match-1', mode: 'Fit', jd: JD_MATCH, done: 'Why this score' },
  { name: 'fit-match-2', mode: 'Fit', jd: JD_MATCH, done: 'Why this score' },
  { name: 'fit-mismatch', mode: 'Fit', jd: JD_MISMATCH, done: 'Why this score' },
  { name: 'tailor-match', mode: 'Tailor', jd: JD_MATCH, done: 'Wording swaps' },
  {
    name: 'brief-match', mode: 'Brief', jd: JD_MATCH, done: 'Likely Interview Questions',
    company: { name: 'Lumio Pay', location: 'Singapore', url: 'https://lumiopay.example' },
  },
]

;(async () => {
  const browser = await chromium.launch({ executablePath: EXE })
  const summary = []
  for (const run of RUNS.filter(r => !ONLY.length || ONLY.includes(r.name))) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })
    await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); sessionStorage.setItem('init', '1') } } catch {} })
    const page = await ctx.newPage()
    const consoleErrors = []
    page.on('console', m => { if (m.type() === 'error') consoleErrors.push(m.text()) })
    page.on('pageerror', e => consoleErrors.push(String(e)))
    let response = null
    page.on('response', async r => {
      if (/\/api\/v1\/(fit-score|tailor-resume|generate-brief)/.test(r.url())) {
        try { response = { status: r.status(), body: await r.json() } } catch { response = { status: r.status() } }
      }
    })

    await page.goto(BASE)
    await page.getByRole('tab', { name: new RegExp(run.mode) }).first().click()
    await page.locator('#jd-text').fill(run.jd)
    if (run.company) {
      await page.locator('#company-name').fill(run.company.name)
      await page.locator('#company-location').fill(run.company.location)
      await page.locator('#company-url').fill(run.company.url)
    }
    await page.getByRole('button', { name: /try with demo resume/i }).click()

    const t0 = Date.now()
    await page.locator('button[type=submit]').click()
    let outcome = 'ok'
    try {
      await Promise.race([
        page.getByText(run.done, { exact: false }).first().waitFor({ timeout: 240000 }),
        page.getByRole('alert').waitFor({ timeout: 240000 }).then(() => { outcome = 'error' }),
      ])
    } catch { outcome = 'timeout' }
    const seconds = (Date.now() - t0) / 1000
    await page.waitForTimeout(1500)
    await page.screenshot({ path: path.join(OUT, `${run.name}.png`), fullPage: true })
    const alert = outcome === 'error' ? await page.getByRole('alert').innerText() : null

    const rec = { name: run.name, mode: run.mode, seconds, outcome, alert, consoleErrors, response }
    fs.writeFileSync(path.join(OUT, `${run.name}.json`), JSON.stringify(rec, null, 2))
    const score = response?.body?.fit_score
    console.log(`${run.name}: ${outcome} in ${seconds.toFixed(1)}s${score != null ? ` score=${score}` : ''}${alert ? ` alert="${alert}"` : ''} consoleErrors=${consoleErrors.length}`)
    summary.push({ name: run.name, seconds, outcome, score })
    await ctx.close()
  }
  await browser.close()
  fs.writeFileSync(path.join(OUT, `summary-${Date.now()}.json`), JSON.stringify(summary, null, 2))
})().catch(e => { console.error(e); process.exit(1) })
