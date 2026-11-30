// Device suite: every flow on laptop and phone emulation, $0 (never calls the real AI).
//   AI source: MOCK=1 (default) fulfils the AI endpoints in the browser with saved real responses
//   ("fake AI step"); MOCK=0 expects the backend to run with REPLAY_MODE=1 (cached real outputs).
// Usage: NODE_PATH=<dir with playwright>/node_modules node suite.js <outDir> [--screens <dir>] [--devices a,b]
// Writes <outDir>/suite.json and prints one line per check. Exit code 1 if any hard check fails.
const { chromium, webkit, devices } = require('playwright')
const fs = require('fs')
const path = require('path')

const BASE = process.env.APP_URL || 'http://localhost:3010'
const MOCK = process.env.MOCK !== '0'
const args = process.argv.slice(2)
const OUT = args[0]
const SCREENS = args.includes('--screens') ? args[args.indexOf('--screens') + 1] : null
const ONLY = args.includes('--devices') ? args[args.indexOf('--devices') + 1].split(',') : null
const FIX = path.join(__dirname, '..', 'fixtures')
const RUNS = path.join(__dirname, '..', 'baseline', 'ai-runs')
fs.mkdirSync(OUT, { recursive: true })
if (SCREENS) fs.mkdirSync(SCREENS, { recursive: true })

const body = (n) => JSON.parse(fs.readFileSync(path.join(RUNS, `${n}.json`), 'utf8')).response.body
const MOCKS = {
  'fit-score': process.env.FIT_MOCK ? body(process.env.FIT_MOCK) : body('fit-match-1'),
  'tailor-resume': body('tailor-match'),
  'generate-brief': body('brief-match'),
}
const P2 = path.join(__dirname, '..', 'grounding', 'personas', 'p2', 'resume.txt')
const PASTED_RESUME = fs.existsSync(P2) ? fs.readFileSync(P2, 'utf8')
  : 'Jordan Testcase\nBackend Engineer | Singapore\nEXPERIENCE\nBackend Engineer, Lion City Fakepay (2022 - Present)\n- Built payment APIs in Java and Spring Boot\n- Contributed to a MySQL to PostgreSQL migration\n'.repeat(2)
const launched = new Map()
async function browserFor(type) {
  if (!launched.has(type)) launched.set(type, await type.launch())
  return launched.get(type)
}

const DEVICES = {
  'laptop-1440': { browser: chromium, ctx: { viewport: { width: 1440, height: 900 } } },
  'laptop-1024': { browser: chromium, ctx: { viewport: { width: 1024, height: 768 } } },
  'iphone-se': { browser: webkit, ctx: devices['iPhone SE'] },
  'iphone-14': { browser: webkit, ctx: devices['iPhone 14'] },
  'pixel-7': { browser: chromium, ctx: devices['Pixel 7'] },
}
const DONE = { fit: /Why this score/i, tailor: /Wording swaps|No wording changes to suggest/i, brief: /Likely Interview Questions/i }
const TAB = { fit: /Fit/, tailor: /Tailor/, brief: /Brief/, tracker: /Track/ }

const results = { base: BASE, aiSource: MOCK ? 'mock (saved real responses)' : 'REPLAY_MODE backend', devices: {} }
let hardFailures = 0
function check(dev, name, ok, detail = '', hard = true) {
  const r = (results.devices[dev].checks[name] = { ok: !!ok, detail })
  if (!ok && hard) hardFailures++
  console.log(`${ok ? 'PASS' : hard ? 'FAIL' : 'WARN'}  ${dev.padEnd(12)} ${name}${detail ? ' :: ' + detail : ''}`)
  return r
}

async function audit(page) {
  return page.evaluate(() => {
    const vw = window.innerWidth
    const small = []
    document.querySelectorAll('button, a[href], input:not([type=hidden]), select, textarea, [role=button], [role=tab]').forEach((el) => {
      const r = el.getBoundingClientRect()
      const cs = getComputedStyle(el)
      if (!r.width || !r.height || cs.visibility === 'hidden' || cs.display === 'none' || el.type === 'file') return
      if (el.closest('.sr-only')) return
      if (Math.round(r.height) < 44 || Math.round(r.width) < 44) small.push(`${el.tagName.toLowerCase()} "${(el.innerText || el.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 30)}" ${Math.round(r.width)}x${Math.round(r.height)}`)
    })
    const smallInputs = []
    document.querySelectorAll('input:not([type=file]):not([type=hidden]):not([type=checkbox]), textarea, select').forEach((el) => {
      const f = parseFloat(getComputedStyle(el).fontSize)
      if (el.getBoundingClientRect().width && f < 16) smallInputs.push(`${el.tagName.toLowerCase()}#${el.id || '?'} ${f}px`)
    })
    let minFont = 99
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    while (w.nextNode()) {
      const n = w.currentNode
      if (!n.textContent.trim()) continue
      const el = n.parentElement
      const cs = getComputedStyle(el)
      if (cs.display === 'none' || cs.visibility === 'hidden' || !el.getBoundingClientRect().width || el.closest('.sr-only, .prepbrief-print-header')) continue
      minFont = Math.min(minFont, parseFloat(cs.fontSize))
    }
    const wide = [...document.querySelectorAll('main *')].filter((el) => el.getBoundingClientRect().right > vw + 1 && getComputedStyle(el).position !== 'fixed').length
    return { overflow: document.documentElement.scrollWidth - vw, small, smallInputs, minFont, wide, height: document.documentElement.scrollHeight }
  })
}

async function newPage(dev, { mock = MOCK } = {}) {
  const d = DEVICES[dev]
  const ctx = await (await browserFor(d.browser)).newContext({ ...d.ctx })
  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('i')) { localStorage.clear(); sessionStorage.setItem('i', '1') } } catch {} })
  const page = await ctx.newPage()
  const errors = (results.devices[dev].consoleErrors ||= [])
  page.on('console', (m) => { if (m.type() === 'error' && !/status of 4(09|22|29)|status of 500|ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(m.text())) errors.push(m.text()) })
  page.on('pageerror', (e) => errors.push(String(e)))
  if (mock) {
    await page.route(/\/api\/v1\/(fit-score|tailor-resume|generate-brief)/, async (route) => {
      const key = Object.keys(MOCKS).find((k) => route.request().url().includes(k))
      await new Promise((r) => setTimeout(r, 300))
      route.fulfill({ json: MOCKS[key] })
    })
  }
  const mobile = !!d.ctx.isMobile
  const tap = (loc) => (mobile ? loc.tap() : loc.click())
  return { ctx, page, tap, mobile }
}

// hero shortcut (loads sample job + demo resume) vs the form link (sample job only)
const heroBtn = (page) => page.getByRole('button', { name: /try it with a sample job/i }).first()
const sampleBtn = (page) => page.getByRole('button', { name: /use a sample job posting/i }).first()
const firstSampleBtn = (page) => page.getByRole('button', { name: /sample job/i }).first()
const demoBtn = (page) => page.getByRole('button', { name: /try (it )?with (the )?demo resume|use (the )?demo resume/i }).first()
const submitBtn = (page) => page.locator('form button[type=submit]').first()

async function loadDemoInputs(page, tap) {
  await tap(sampleBtn(page))
  if (await demoBtn(page).isVisible().catch(() => false)) await tap(demoBtn(page))
}

async function runMode(page, tap, mode) {
  if (mode !== 'fit') await tap(page.getByRole('tab', { name: TAB[mode] }).first())
  const submit = submitBtn(page)
  if (await submit.isVisible().catch(() => false)) {
    await submit.scrollIntoViewIfNeeded()
    await tap(submit)
  }
  await page.getByText(DONE[mode]).first().waitFor({ timeout: 20000 })
  await page.waitForTimeout(700)
}

async function shot(page, dev, name, fullPage = true) {
  if (!SCREENS) return
  await page.screenshot({ path: path.join(SCREENS, `${dev}-${name}.png`), fullPage })
}

async function deviceRun(dev) {
  results.devices[dev] = { checks: {}, audits: {} }
  const R = results.devices[dev]

  // 1. Landing
  {
    const { ctx, page, tap, mobile } = await newPage(dev)
    await page.goto(BASE)
    await page.waitForTimeout(600)
    await shot(page, dev, 'landing-viewport', false)
    await shot(page, dev, 'landing-full')
    const a = (R.audits.landing = await audit(page))
    check(dev, 'landing: no horizontal scroll', a.overflow <= 0, `overflow=${a.overflow}`)
    check(dev, 'landing: tap targets >= 44px', !mobile || a.small.length === 0, a.small.slice(0, 3).join('; '))
    check(dev, 'landing: inputs >= 16px', !mobile || a.smallInputs.length === 0, a.smallInputs.join('; '))
    const vh = page.viewportSize().height
    const sb = await firstSampleBtn(page).boundingBox()
    check(dev, 'landing: sample job button visible without scrolling', sb && sb.y >= 0 && sb.y + sb.height <= vh, sb ? `y=${Math.round(sb.y)} vh=${vh}` : 'not found')
    // Tooltip opens on tap / click
    const tip = page.locator('button[aria-expanded]').filter({ has: page.locator('svg') }).first()
    if (await tip.count()) {
      await tip.scrollIntoViewIfNeeded()
      await tap(tip)
      const vis = await page.getByRole('tooltip').first().isVisible().catch(() => false)
      check(dev, 'tooltip opens on tap', vis)
    }
    // Keyboard coverage (emulated): focus the job textarea, shrink the viewport like an on-screen keyboard, check the
    // field is visible and not under the sticky header.
    if (mobile) {
      const ta = page.locator('#jd-text')
      await tap(ta)
      const full = page.viewportSize()
      await page.setViewportSize({ width: full.width, height: Math.round(full.height * 0.55) })
      await page.waitForTimeout(250)
      const ok = await page.evaluate(() => {
        const el = document.activeElement
        el.scrollIntoView({ block: 'nearest' })
        const r = el.getBoundingClientRect()
        const hdr = document.querySelector('header')
        const hb = hdr ? hdr.getBoundingClientRect().bottom : 0
        return { top: Math.round(r.top), headerBottom: Math.round(hb), vh: window.innerHeight, ok: r.top >= hb - 1 && r.top < window.innerHeight - 40 }
      })
      check(dev, 'keyboard does not cover active input (emulated)', ok.ok, JSON.stringify(ok))
      await page.setViewportSize(full)
    }
    await ctx.close()
  }

  // 2. All three modes with the sample job + demo resume, then Tracker, then Start over
  {
    const { ctx, page, tap } = await newPage(dev)
    await page.goto(BASE)
    await loadDemoInputs(page, tap)
    for (const mode of ['fit', 'tailor', 'brief']) {
      try {
        await runMode(page, tap, mode)
        const a = (R.audits[`result-${mode}`] = await audit(page))
        check(dev, `${mode}: result shown`, true)
        check(dev, `${mode}: no horizontal scroll`, a.overflow <= 0 && a.wide === 0, `overflow=${a.overflow} wide=${a.wide}`)
        check(dev, `${mode}: readable (min text >= 12px)`, a.minFont >= 12, `min=${a.minFont} height=${a.height}`)
        await shot(page, dev, `result-${mode}`)
        const startY = await page.evaluate(() => {
          const el = document.getElementById('results')
          return Math.round(el.getBoundingClientRect().top + window.scrollY)
        })
        check(dev, `${mode}: result starts near the top (hero collapsed)`, startY < page.viewportSize().height, `y=${startY}`)
        const chip = page.getByRole('navigation', { name: 'Jump to section' }).getByRole('button').last()
        if (await chip.count()) {
          const target = await chip.getAttribute('data-target')
          const truncated = await page.evaluate(() => [...document.querySelectorAll('[aria-label="Jump to section"] button')].some((b) => b.scrollWidth > b.clientWidth + 1))
          check(dev, `${mode}: chip labels fit (not cut off)`, !truncated)
          await tap(chip)
          await page.waitForTimeout(900)
          const inView = await page.evaluate((t) => { const r = document.getElementById(t).getBoundingClientRect(); return r.top >= 0 && r.top < window.innerHeight }, target)
          check(dev, `${mode}: section chips jump to the section`, inView)
        } else check(dev, `${mode}: section chips shown`, false)
        if (mode === 'fit') {
          const verdict = (await page.locator('text=/strong fit|moderate fit|weak fit/i').first().innerText()).toLowerCase()
          const primary = await page.locator('#next-steps-title').locator('xpath=..').locator('button').first().innerText()
          const ok = /weak/.test(verdict) ? !/tailor/i.test(primary) : /tailor/i.test(primary)
          check(dev, 'fit: next step matches verdict', ok, `verdict="${verdict}" primary="${primary.trim()}"`)
        }
      } catch (e) { check(dev, `${mode}: result shown`, false, String(e.message).split('\n')[0]) }
    }
    await tap(page.getByRole('tab', { name: TAB.tracker }).first())
    await page.waitForTimeout(500)
    R.audits.tracker = await audit(page)
    await shot(page, dev, 'tracker')
    const rows = await page.evaluate(() => {
      const txt = document.querySelector('main').innerText
      return (txt.match(/PaySprint/g) || []).length
    })
    check(dev, 'tracker: one row per job (no Unknown split)', !(await page.getByText(/Unknown Role/).count()), `PaySprint mentions=${rows}`)
    check(dev, 'tracker: no horizontal scroll', R.audits.tracker.overflow <= 0)
    // Start over from the Brief result must clear every tab
    await tap(page.getByRole('tab', { name: TAB.brief }).first())
    await page.waitForTimeout(300)
    const so = page.getByRole('button', { name: /start over/i }).first()
    await so.scrollIntoViewIfNeeded()
    await tap(so)
    await page.waitForTimeout(500)
    const leftovers = []
    for (const mode of ['fit', 'tailor', 'brief']) {
      await tap(page.getByRole('tab', { name: TAB[mode] }).first())
      await page.waitForTimeout(250)
      if (await page.getByText(DONE[mode]).first().isVisible().catch(() => false)) leftovers.push(mode)
    }
    check(dev, 'start over clears every tab', leftovers.length === 0, leftovers.length ? `still showing: ${leftovers.join(',')}` : '')
    // ...and doesn't put the sample job back (a remounted form used to re-run the sample request)
    await tap(page.getByRole('tab', { name: TAB.fit }).first())
    await page.waitForTimeout(300)
    const jdLeft = await page.locator('#jd-text').inputValue().catch(() => '')
    const sampleBanner = await page.getByText(/Sample job loaded/).first().isVisible().catch(() => false)
    check(dev, 'start over: sample job is not loaded again', !jdLeft && !sampleBanner, `jd chars=${jdLeft.length} banner=${sampleBanner}`)
    await ctx.close()
  }

  // 3. Pasted resume (not the demo). With MOCK=0 the backend has no cached answer, so the replay error is expected.
  {
    const { ctx, page, tap } = await newPage(dev)
    await page.goto(BASE)
    await tap(sampleBtn(page))
    await page.locator('#resume-text').fill(PASTED_RESUME)
    await submitBtn(page).scrollIntoViewIfNeeded()
    await tap(submitBtn(page))
    if (MOCK) {
      const ok = await page.getByText(DONE.fit).first().waitFor({ timeout: 15000 }).then(() => true).catch(() => false)
      check(dev, 'pasted resume: fit result shown', ok)
    } else {
      const ok = await page.getByRole('alert').getByText(/replay mode/i).first().waitFor({ timeout: 15000 }).then(() => true).catch(() => false)
      check(dev, 'pasted resume: clear "not cached in replay mode" error', ok)
    }
    await shot(page, dev, 'pasted-resume', false)
    await ctx.close()
  }

  // 4. Error states: message + what to do + a way to recover
  const ERRORS = [
    { name: 'unreadable-file', setup: async (page) => {
      await page.locator('input[type=file][accept=".pdf,.docx"]').last().setInputFiles(path.join(FIX, 'resume-scanned-no-text.pdf'))
      await page.waitForTimeout(800) // checked on upload, before any run
    }, expect: /couldn.t read text|scanned/i, noSubmit: true },
    { name: 'jd-too-short', jd: 'Product designer, Singapore.', expect: /job (description|post)/i, inline: true },
    { name: 'rate-limit', route: { status: 429, json: { error: { code: 'RATE_LIMITED', message: "You've hit the limit of 10 fit scores per hour. Please try again in about an hour." } } }, expect: /limit/i },
    { name: 'ai-failure', route: { status: 500, json: { error: { code: 'LLM_ERROR', message: 'Failed to generate fit score. Please try again.' } } }, expect: /try again/i },
    { name: 'network-down', offline: true, expect: /reach our servers|connection/i },
  ]
  for (const e of ERRORS) {
    // no AI mock here: each case sets up only the failure it tests (unreadable file hits the real backend)
    const { ctx, page, tap } = await newPage(dev, { mock: false })
    if (e.route) await page.route(/\/api\/v1\/fit-score/, (r) => r.fulfill(e.route))
    await page.goto(BASE)
    if (e.jd) { await page.locator('#jd-text').fill(e.jd); await tap(demoBtn(page)) }
    else if (e.setup) { await tap(sampleBtn(page)); await e.setup(page) }
    else await loadDemoInputs(page, tap)
    if (e.offline) await ctx.setOffline(true)
    if (!e.noSubmit) {
      await submitBtn(page).scrollIntoViewIfNeeded()
      await tap(submitBtn(page))
      await page.waitForTimeout(2000)
    }
    const txt = (await page.getByRole('alert').allInnerTexts().catch(() => [])).join(' ') + ' ' + (await page.locator('p.text-red-400').allInnerTexts()).join(' ')
    const retry = await page.getByRole('alert').getByRole('button', { name: /try again/i }).count()
    check(dev, `error ${e.name}: message shown`, e.expect.test(txt), txt.trim().slice(0, 90))
    // retrying doesn't help for a rate limit (wait) or an unreadable file (paste instead), so no button there
    if (!e.inline && !['rate-limit', 'unreadable-file'].includes(e.name)) check(dev, `error ${e.name}: "Try again" inside the message`, retry > 0)
    if (e.name === 'unreadable-file') {
      const ta = page.locator('#resume-text')
      const editable = await ta.isEditable().catch(() => false)
      const focused = await page.evaluate(() => document.activeElement?.id === 'resume-text')
      check(dev, 'error unreadable-file: file removed, paste box editable and focused', editable && focused)
    }
    await shot(page, dev, `error-${e.name}`, false)
    if (e.offline) await ctx.setOffline(false)
    await ctx.close()
  }

  // 4b. Next steps: weak fit leads with "Try a different job"; "Next: tailor" runs Tailor with no extra tap
  {
    const { ctx, page, tap } = await newPage(dev, { mock: false })
    await page.route(/\/api\/v1\/fit-score/, (r) => r.fulfill({ json: body('fit-mismatch') }))
    await page.goto(BASE)
    await loadDemoInputs(page, tap)
    await submitBtn(page).scrollIntoViewIfNeeded()
    await tap(submitBtn(page))
    await page.getByText(DONE.fit).first().waitFor({ timeout: 15000 })
    const primary = (await page.locator('#next-steps-title').locator('xpath=..').locator('button').first().innerText()).trim()
    check(dev, 'weak fit: primary next step is "Try a different job"', /different job/i.test(primary), primary)
    await ctx.close()
  }
  {
    const { ctx, page, tap } = await newPage(dev)
    await page.goto(BASE)
    await loadDemoInputs(page, tap)
    await runMode(page, tap, 'fit')
    const next = page.getByRole('button', { name: /next: tailor/i }).first()
    await next.scrollIntoViewIfNeeded()
    await tap(next)
    const ok = await page.getByText(DONE.tailor).first().waitFor({ timeout: 15000 }).then(() => true).catch(() => false)
    check(dev, '"Next: tailor" runs Tailor directly', ok)
    // One tap = one run in the Tracker (the dev server runs effects twice, which used to submit twice)
    await tap(page.getByRole('tab', { name: TAB.tracker }).first())
    await page.waitForTimeout(400)
    const runsLine = ((await page.locator('main').innerText()).match(/(\d+) roles?, (\d+) runs?/) || [])[0] || ''
    check(dev, 'tracker: one Fit + one "Next: tailor" = 2 runs', /^1 role, 2 runs/.test(runsLine), runsLine)
    await ctx.close()
  }

  // 4b2. Hero sample -> result -> "Start over" must not load the sample again (persona review, round 2)
  {
    const { ctx, page, tap } = await newPage(dev)
    await page.goto(BASE)
    await tap(heroBtn(page))
    await page.waitForTimeout(500)
    await tap(submitBtn(page))
    await page.getByText(DONE.fit).first().waitFor({ timeout: 15000 }).catch(() => {})
    const so = page.getByRole('button', { name: /start over/i }).first()
    await so.scrollIntoViewIfNeeded()
    await tap(so)
    await page.waitForTimeout(600)
    const jdLeft = await page.locator('#jd-text').inputValue().catch(() => '')
    const banner = await page.getByText(/Sample job loaded/).first().isVisible().catch(() => false)
    check(dev, 'start over after the hero sample: job post is cleared', !jdLeft && !banner, `jd chars=${jdLeft.length} banner=${banner}`)
    await ctx.close()
  }

  // 4c. Tracker: Fit without a company name, then Brief with one, for the same job post = one row
  if (dev === 'iphone-14' || dev === 'laptop-1440') {
    const { ctx, page, tap } = await newPage(dev, { mock: true }) // UI logic with inputs that aren't in the replay cache
    await page.goto(BASE)
    await page.locator('#jd-text').fill('Operations Associate at a made-up logistics startup in Singapore. You will improve warehouse processes, run vendor reviews and roll out new tools to frontline teams.')
    await tap(demoBtn(page))
    await runMode(page, tap, 'fit')
    await tap(page.getByRole('tab', { name: TAB.brief }).first())
    await page.locator('#company-name').fill('Made-up Logistics')
    await page.locator('#company-location').fill('Singapore')
    await page.locator('#company-url').fill('https://made-up-logistics.example')
    await runMode(page, tap, 'brief')
    await tap(page.getByRole('tab', { name: TAB.tracker }).first())
    await page.waitForTimeout(400)
    const txt = await page.locator('main').innerText()
    const rolesLine = (txt.match(/(\d+) roles?, (\d+) runs?/) || [])[0] || ''
    check(dev, 'tracker: same job with and without company = one row', /^1 role, 2 runs/.test(rolesLine) && !/Unknown/.test(txt), rolesLine)
    await ctx.close()
  }

  // 4d. Trust: reminder on results; "Clear my data" empties the Tracker and saved inputs
  if (dev === 'iphone-14' || dev === 'laptop-1440') {
    const { ctx, page, tap } = await newPage(dev, { mock: true }) // UI logic with inputs that aren't in the replay cache
    await page.goto(BASE)
    await page.locator('#resume-text').fill(PASTED_RESUME)
    await tap(sampleBtn(page))
    await runMode(page, tap, 'fit')
    check(dev, 'result shows "AI can be wrong" reminder', await page.getByText(/AI can be wrong/).first().isVisible())
    page.once('dialog', (d) => d.accept())
    const clear = page.getByRole('button', { name: /clear my data/i })
    await clear.scrollIntoViewIfNeeded()
    await tap(clear)
    await page.waitForTimeout(400)
    const left = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('prepbrief_')))
    await tap(page.getByRole('tab', { name: TAB.tracker }).first())
    await page.waitForTimeout(300)
    const trackerEmpty = !(await page.getByText(/\d+ roles?, \d+ runs?/).count())
    check(dev, 'clear my data removes saved resume, job and Tracker', left.length === 0 && trackerEmpty, `left=${left.join(',')}`)
    await ctx.close()
  }

  // 5. Prep Brief: job-post-only fallback is labelled; a slow run shows a progress message after 30s
  {
    const fb = { ...MOCKS['generate-brief'], hard_questions: [], culture_signals: [], fallback: true, fallback_reason: 'ValueError',
      interview_questions: MOCKS['generate-brief'].interview_questions.map((q) => ({ ...q, talking_points: [] })) }
    const { ctx, page, tap } = await newPage(dev, { mock: false })
    await page.route(/\/api\/v1\/generate-brief/, (r) => r.fulfill({ json: fb }))
    await page.goto(BASE)
    await tap(page.getByRole('tab', { name: TAB.brief }).first())
    await loadDemoInputs(page, tap)
    await submitBtn(page).scrollIntoViewIfNeeded()
    await tap(submitBtn(page))
    const ok = await page.getByText(/Short brief from the job post only/).first().waitFor({ timeout: 15000 }).then(() => true).catch(() => false)
    check(dev, 'brief fallback is clearly labelled', ok)
    await shot(page, dev, 'brief-fallback', false)
    await ctx.close()
  }
  if (!DEVICES[dev].ctx.isMobile) {
    const { ctx, page, tap } = await newPage(dev, { mock: false })
    await page.clock.install()
    await page.route(/\/api\/v1\/generate-brief/, () => {}) // never answers
    await page.goto(BASE)
    await tap(page.getByRole('tab', { name: TAB.brief }).first())
    await loadDemoInputs(page, tap)
    await tap(submitBtn(page))
    await page.clock.runFor(31000)
    const ok = await page.getByText(/Still working \(3\ds\)/).first().isVisible().catch(() => false)
    check(dev, 'progress message after 30s', ok)
    await ctx.close()
  }

  R.consoleErrorCount = (R.consoleErrors || []).length
  check(dev, 'no console errors', R.consoleErrorCount === 0, (R.consoleErrors || []).slice(0, 2).join(' | '))
}

;(async () => {
  for (const dev of Object.keys(DEVICES)) {
    if (ONLY && !ONLY.includes(dev)) continue
    try { await deviceRun(dev) } catch (e) { hardFailures++; console.log(`FAIL  ${dev} crashed: ${e.message.split('\n')[0]}`) }
  }
  for (const b of launched.values()) await b.close()
  fs.writeFileSync(path.join(OUT, 'suite.json'), JSON.stringify(results, null, 2))
  console.log(`\nhard failures: ${hardFailures}`)
  process.exit(hardFailures ? 1 : 0)
})()
