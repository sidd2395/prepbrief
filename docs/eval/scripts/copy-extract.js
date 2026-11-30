// Extract all UI copy a user can see (excluding AI output, the sample job text and the demo resume),
// including tooltip and modal text, for readability and jargon checks.
// AI responses are replayed with every string replaced by "@@" so only the interface's own words remain.
// Usage: NODE_PATH=<dir with playwright>/node_modules node copy-extract.js <outFile.json>
const { chromium } = require('playwright')
const fs = require('fs')
const path = require('path')

const BASE = process.env.APP_URL || 'http://localhost:3000'
const EXE = process.env.CHROME_EXE ||
  process.env.HOME + '/Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell'
const RUNS = path.join(__dirname, '..', 'baseline', 'ai-runs')
const blank = (v) => (typeof v === 'string' ? '@@' : Array.isArray(v) ? v.map(blank) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, ['verdict', 'gap_type', 'news_recency'].includes(k) ? x : blank(x)])) : v)
const body = (n) => blank(JSON.parse(fs.readFileSync(path.join(RUNS, `${n}.json`), 'utf8')).response.body)
const REPLAY = { 'fit-score': body('fit-match-1'), 'tailor-resume': body('tailor-match'), 'generate-brief': body('brief-match') }

;(async () => {
  const browser = await chromium.launch({ executablePath: EXE })
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const page = await ctx.newPage()
  await page.route(/\/api\/v1\/(fit-score|tailor-resume|generate-brief)/, (r) => r.fulfill({ json: REPLAY[Object.keys(REPLAY).find((k) => r.request().url().includes(k))] }))
  await page.goto(BASE)
  await page.evaluate(() => localStorage.clear())
  await page.reload()

  const chunks = new Set()
  const grab = async (label) => {
    const text = await page.evaluate(() => {
      const out = []
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
      while (walker.nextNode()) {
        const n = walker.currentNode
        const el = n.parentElement
        if (!n.textContent.trim() || el.closest('textarea, pre, style, script, .sr-only')) continue
        const cs = getComputedStyle(el)
        if (cs.display === 'none' || cs.visibility === 'hidden') continue
        out.push(n.textContent.trim())
      }
      document.querySelectorAll('textarea[placeholder], input[placeholder]').forEach((i) => out.push(i.placeholder))
      return out
    })
    text.forEach((t) => { if (!t.includes('@@') && t.length > 1) chunks.add(t) })
  }
  const openTips = async () => {
    const tips = page.locator('button[aria-label^="About"], button[aria-label^="What"]')
    for (let i = 0; i < (await tips.count()); i++) {
      await tips.nth(i).click(); await page.waitForTimeout(80)
      const t = await page.getByRole('tooltip').allInnerTexts()
      t.forEach((x) => chunks.add(x.trim()))
      await page.mouse.click(2, 2); await page.mouse.move(2, 2)
    }
  }

  for (const mode of ['Fit', 'Tailor', 'Brief', 'Track']) {
    await page.getByRole('tab', { name: new RegExp(mode) }).first().click()
    await grab(mode); await openTips()
  }
  await page.getByRole('tab', { name: /Fit/ }).first().click()
  await page.getByRole('button', { name: /Show/ }).click(); await grab('why-section')
  await page.getByRole('button', { name: /preview demo resume/i }).click(); await page.waitForTimeout(800); await grab('modal'); await page.keyboard.press('Escape')
  await page.getByRole('button', { name: /use a sample job posting/i }).click()
  await page.getByRole('button', { name: /try with demo resume/i }).click(); await grab('demo-banner')
  for (const [mode, done] of [['Fit', 'Why this score'], ['Tailor', 'Wording swaps'], ['Brief', 'Likely Interview Questions']]) {
    await page.getByRole('tab', { name: new RegExp(mode) }).first().click()
    await page.locator('button[type=submit]').click()
    await page.getByText(done).first().waitFor({ timeout: 10000 })
    await grab(`result-${mode}`); await openTips()
  }
  await page.getByRole('tab', { name: /Track/ }).first().click(); await grab('tracker')
  await browser.close()
  fs.writeFileSync(process.argv[2], JSON.stringify([...chunks], null, 2))
  console.log(`${chunks.size} unique UI strings`)
})().catch((e) => { console.error(e); process.exit(1) })
