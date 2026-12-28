// Serve two isolated builds via Playwright routes. Traffic never reaches GitHub or Cloudflare.
import { launch } from './engine.mjs'
import { build } from 'vite'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

const out = mkdtempSync(join(tmpdir(), 'folio-fallback-')),
  stage = join(out, 'candidate'),
  previous = join(out, 'public')
const pages = 'https://example.github.io',
  base = pages + '/folio/',
  api = 'https://workspace.example.test'
let browser,
  mode = 'timeout',
  active = previous
const apiLog = [],
  errors = []
const buildSite = async (dir, backend) => {
  process.env.VITE_FOLIO_API = backend
  await build({ build: { outDir: dir }, logLevel: 'silent' })
}
try {
  await buildSite(previous, '')
  const known = readFileSync(join(previous, 'index.html'))
  const saved = process.env.FOLIO_RELEASE_ARCHIVE
  const broken = join(out, 'rejected.zip')
  writeFileSync(broken, 'not an approved archive')
  process.env.FOLIO_RELEASE_ARCHIVE = broken
  await assert.rejects(() => buildSite(stage, api), /checksum mismatch/)
  assert(known.equals(readFileSync(join(previous, 'index.html'))))
  if (saved) process.env.FOLIO_RELEASE_ARCHIVE = saved
  else delete process.env.FOLIO_RELEASE_ARCHIVE
  await buildSite(stage, api)
  browser = await launch()
  const page = await browser.newPage({
    locale: 'zh-CN',
    viewport: { width: 390, height: 844 },
    serviceWorkers: 'block',
  })
  page.setDefaultTimeout(15500)
  page.on('pageerror', (e) => errors.push(e.message))
  await page.route('**/*', async (r) => {
    const req = r.request(),
      url = new URL(req.url())
    if (![api, pages].includes(url.origin)) return r.abort()
    if (url.pathname.startsWith('/api/')) {
      apiLog.push({
        path: url.pathname,
        origin: req.headers().origin,
        method: req.method(),
        cookie: !!req.headers().cookie,
      })
      if (url.origin !== api || req.method() !== 'GET') return r.abort()
      const headers = { 'Access-Control-Allow-Origin': pages, 'Cache-Control': 'no-store' }
      if (url.pathname === '/api/member') return r.fulfill({ headers, json: { user: null } })
      if (url.pathname !== '/api/catalog') return r.abort()
      if (mode === 'timeout') {
        await new Promise((ok) => setTimeout(ok, 10700))
        await r.abort().catch(() => {})
        return
      }
      if (mode === 'broken') return r.fulfill({ headers, json: { projects: [] } })
      return r.fulfill({
        headers,
        json: {
          projects: [],
          files: [],
          posts: [],
          news: [],
          contributors: [],
          access: { email: true, github: false, posting: true, uploads: true },
        },
      })
    }
    const asset = url.origin === pages ? url.pathname.replace(/^\/folio\//, '') : url.pathname.slice(1)
    if (asset && !/^(?:assets\/[\w.-]+|folio\.svg|downloads\/[\w.-]+\/[\w.-]+)$/.test(asset))
      return r.abort()
    return r.fulfill({ path: join(active, asset || 'index.html') })
  })
  const button = (name) => page.getByRole('button', { name, exact: true }).first()
  const heading = (name) => page.getByRole('heading', { name, exact: true }).first()
  await page.goto(base + '#/install', { waitUntil: 'domcontentloaded' })
  await heading('安装 LD Skill').waitFor()
  assert.equal(apiLog.length, 0)
  console.log('✓ Rejected a bad release before activation, previous public build still opens')
  active = stage
  await page.reload({ waitUntil: 'domcontentloaded' })
  await heading('安装 LD Skill').waitFor({ timeout: 4000 })
  assert(await page.getByRole('link', { name: '下载 ZIP 安装包' }).count())
  await page.goto(base + '#/submit', { waitUntil: 'domcontentloaded' })
  await heading('社区服务暂时无法连接').waitFor()
  assert.equal(await page.locator('input[type=file]').count(), 0)
  mode = 'broken'
  await button('重新连接').click()
  await page.waitForFunction(() => !!document.querySelector('.panel button:not([disabled])'))
  await heading('社区服务暂时无法连接').waitFor()
  mode = 'ready'
  await button('重新连接').click()
  await button('登录后继续').waitFor()
  assert.equal(apiLog.length, 3)
  assert(
    apiLog.every(
      (x) => x.origin === pages && x.path === '/api/catalog' && x.method === 'GET' && !x.cookie,
    ),
  )
  console.log(
    '✓ Worker timeout and partial data fall back to the public site, no private upload or cross-origin login',
  )
  await button('登录后继续').click()
  await page.waitForURL(api + '/#/login?next=submit')
  await heading('登录研页').waitFor()
  assert(apiLog.some((x) => x.path === '/api/member'))
  active = previous
  const count = apiLog.length
  await page.goto(base + '#/install')
  await heading('安装 LD Skill').waitFor()
  assert.equal(apiLog.length, count)
  assert.deepEqual(errors, [])
  console.log(
    '✓ Reconnection preserved the intended destination and rollback kept the old site independent',
  )
} finally {
  await browser?.close()
  rmSync(out, { recursive: true })
}
