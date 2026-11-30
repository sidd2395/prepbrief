// Keyboard-only flow (desktop, no mouse), $0: AI endpoints are mocked with saved real responses.
// Hero "Try it with a sample job" -> submit -> Fit result -> "Next: tailor" -> Tailor result -> "Next: prep" -> Brief.
// Also checks every focus stop has a visible focus indicator.
// Usage: NODE_PATH=<dir with playwright>/node_modules node keyboard.js <outDir>
const { chromium } = require('playwright')
const fs = require('fs')
const path = require('path')

const BASE = process.env.APP_URL || 'http://localhost:3010'
const OUT = process.argv[2]
const RUNS = path.join(__dirname, '..', 'baseline', 'ai-runs')
fs.mkdirSync(OUT, { recursive: true })
const body = (n) => JSON.parse(fs.readFileSync(path.join(RUNS, `${n}.json`), 'utf8')).response.body

;(async () => {
  const browser = await chromium.launch()
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.route(/fit-score/, (r) => r.fulfill({ json: body('fit-match-1') }))
  await page.route(/tailor-resume/, (r) => r.fulfill({ json: body('tailor-match') }))
  await page.route(/generate-brief/, (r) => r.fulfill({ json: body('brief-match') }))
  await page.goto(BASE)
  await page.evaluate(() => localStorage.clear())
  await page.reload()

  let tabs = 0
  const stops = []
  const focusInfo = () => page.evaluate(() => {
    const el = document.activeElement
    if (!el || el === document.body) return null
    const cs = getComputedStyle(el)
    const visible = (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0) || (cs.boxShadow && cs.boxShadow !== 'none')
    return { label: (el.innerText || el.getAttribute('aria-label') || el.placeholder || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 40), visibleFocus: visible }
  })
  async function tabTo(re, max = 60) {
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
    await tabTo(/try it with a sample job/i); await page.keyboard.press('Enter'); await page.waitForTimeout(600)
    const f = await focusInfo()
    flow.push(`hero button -> focus on "${f?.label}"`)
    await page.keyboard.press('Enter')
    await page.getByText('Why this score').first().waitFor({ timeout: 10000 }); flow.push('fit result: ok')
    await tabTo(/next: tailor/i); await page.screenshot({ path: path.join(OUT, 'keyboard-focus-next-step.png') })
    await page.keyboard.press('Enter')
    await page.getByText('Wording swaps').first().waitFor({ timeout: 10000 }); flow.push('tailor result via Next (no extra step): ok')
    await tabTo(/next: prep/i); await page.keyboard.press('Enter')
    await page.getByText('Likely Interview Questions').first().waitFor({ timeout: 10000 }); flow.push('brief result via Next: ok')
  } catch (err) { flow.push('FAILED: ' + err.message) }
  const noRing = stops.filter((s) => !s.visibleFocus)
  const res = { totalTabPresses: tabs, flow, focusStops: stops.length, stopsWithoutVisibleFocus: noRing, pageErrors: errors }
  fs.writeFileSync(path.join(OUT, 'keyboard.json'), JSON.stringify(res, null, 2))
  console.log(JSON.stringify(res, null, 1))
  await browser.close()
  process.exit(flow.some((f) => f.startsWith('FAILED')) || noRing.length ? 1 : 0)
})()
