// A tiny persistent browser that evaluator agents drive with curl, one step at a time,
// like a person using the app. Usage:
//   NODE_PATH=<dir with playwright>/node_modules node browser-server.js <port>
// Then: curl -s localhost:<port> -d '{"action":"open","width":390,"mobile":true}'
//
// Actions (JSON body):
//   open        {width, height?, mobile?}         new clean browser (cleared storage), returns nothing
//   goto        {url}
//   screenshot  {path, fullPage?}                 save PNG (view it with your image reader)
//   snapshot    {}                                accessibility tree of the page: roles + names you can tap
//   tap         {role, name, exact?, nth?}        tap/click element by role ("button","tab","link","textbox"...) and accessible name
//   tapText     {text, nth?}                      tap the first element containing visible text
//   fill        {label, value}                    type into a field found by its label (or placeholder)
//   press       {key}                             keyboard key, e.g. "Tab", "Enter", "Escape"
//   scroll      {dy}                              scroll by pixels (positive = down)
//   scrollTo    {text}                            scroll an element containing text into view
//   upload      {role, name, file}                tap a button that opens a file picker and choose `file` (absolute path)
//   offline     {on}                              simulate losing/regaining internet
//   wait        {ms}
//   console     {}                                console errors seen so far
const http = require('http')
const { chromium } = require('playwright')

const PORT = Number(process.argv[2] || 9333)
const EXE = process.env.CHROME_EXE ||
  process.env.HOME + '/Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell'

let browser, ctx, page, mobile = false
const consoleErrors = []

async function open({ width = 390, height, mobile: m = width < 768 }) {
  if (!browser) browser = await chromium.launch({ executablePath: EXE })
  if (ctx) await ctx.close()
  mobile = m
  ctx = await browser.newContext({
    viewport: { width, height: height || (m ? 844 : 900) },
    isMobile: m, hasTouch: m, deviceScaleFactor: 2,
  })
  page = await ctx.newPage()
  page.on('console', (msg) => { if (msg.type() === 'error') consoleErrors.push(msg.text()) })
  page.on('pageerror', (e) => consoleErrors.push(String(e)))
}

const act = (loc) => (mobile ? loc.tap() : loc.click())

const actions = {
  open,
  goto: async ({ url }) => { await page.goto(url); await page.evaluate(() => { try { localStorage.clear() } catch {} }); await page.reload() },
  screenshot: async ({ path, fullPage = false }) => { await page.screenshot({ path, fullPage }); return { saved: path } },
  snapshot: async () => ({ tree: await page.locator('body').ariaSnapshot() }),
  tap: async ({ role, name, exact = false, nth = 0 }) => { await act(page.getByRole(role, { name, exact }).nth(nth)) },
  tapText: async ({ text, nth = 0 }) => { await act(page.getByText(text).nth(nth)) },
  fill: async ({ label, value }) => {
    let loc = page.getByLabel(label)
    if (!(await loc.count())) loc = page.getByPlaceholder(label)
    await loc.first().fill(value)
  },
  press: async ({ key }) => { await page.keyboard.press(key) },
  scroll: async ({ dy }) => { await page.mouse.wheel(0, dy); await page.waitForTimeout(300) },
  scrollTo: async ({ text }) => { await page.getByText(text).first().scrollIntoViewIfNeeded() },
  upload: async ({ role = 'button', name, file }) => {
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), act(page.getByRole(role, { name }).first())])
    await chooser.setFiles(file)
  },
  offline: async ({ on }) => { await ctx.setOffline(!!on) },
  wait: async ({ ms }) => { await page.waitForTimeout(ms) },
  console: async () => ({ consoleErrors }),
}

http.createServer((req, res) => {
  let body = ''
  req.on('data', (c) => (body += c))
  req.on('end', async () => {
    let out
    try {
      const cmd = JSON.parse(body || '{}')
      const fn = actions[cmd.action]
      if (!fn) throw new Error(`unknown action ${cmd.action}`)
      if (cmd.action !== 'open' && !page) await open({})
      const r = await Promise.race([fn(cmd), new Promise((_, rej) => setTimeout(() => rej(new Error('timed out after 20s (element not found or not tappable?)')), 20000))])
      await page.waitForTimeout(150)
      out = { ok: true, url: page.url(), ...(r || {}) }
    } catch (e) {
      out = { ok: false, error: String(e.message || e).split('\n').slice(0, 4).join(' ') }
    }
    res.setHeader('Content-Type', 'application/json')
    res.end(JSON.stringify(out))
  })
}).listen(PORT, () => console.log(`browser-server on ${PORT}`))
