// Anonymous and read-only. Requires explicit HTTPS destinations, never submits login or uploads.
import assert from 'node:assert/strict'
import { launch } from './engine.mjs'

const pages = new URL(
  process.env.FOLIO_PUBLIC_URL || 'https://kim383706382-ship-it.github.io/yanye-folio/',
)
const worker = new URL(process.env.FOLIO_WORKSPACE || 'https://yanye-folio.yanye-community.workers.dev')
for (const address of [pages, worker]) {
  assert(
    address.protocol === 'https:' &&
      !address.username &&
      !address.password &&
      !address.hash &&
      !address.search,
  )
}
assert.notEqual(pages.origin, worker.origin)
assert.equal(worker.pathname, '/')
const browser = await launch()
try {
  const ctx = await browser.newContext({
    locale: 'zh-CN',
    viewport:
      process.env.FOLIO_ENGINE === 'webkit' ? { width: 390, height: 844 } : { width: 1365, height: 900 },
    serviceWorkers: 'block',
  })
  const page = await ctx.newPage()
  page.setDefaultTimeout(40000)
  const errors = [],
    requests = []
  page.on('pageerror', (e) => errors.push(e.name))
  page.on('request', (request) => {
    const url = new URL(request.url())
    if (url.origin === worker.origin) requests.push({ route: url.pathname, method: request.method() })
  })
  const ready = page.waitForResponse((r) => r.url() === worker.origin + '/api/catalog').catch(() => null)
  const first = await page.goto(pages.href + '#/submit', { waitUntil: 'domcontentloaded' })
  assert.equal(first?.status(), 200)
  const catalog = await ready
  assert(catalog?.ok(), 'Expected the Pages release to load the configured workspace catalog')
  const access = (await catalog.json()).access
  console.log('Live features', access)
  assert(access.github || access.email, 'No sign-in method is available')
  assert(!requests.some((x) => x.route === '/api/member'))
  const blocked = await page.evaluate(async (url) => {
    try {
      await fetch(url + '/api/member', { cache: 'no-store', credentials: 'omit' })
      return false
    } catch {
      return true
    }
  }, worker.origin)
  assert(blocked)
  await page.getByRole('button', { name: '登录后继续', exact: true }).click()
  await page.waitForURL(worker.origin + '/#/login?next=submit', { waitUntil: 'domcontentloaded' })
  const login = page.getByRole('button', {
    name: access.github ? '使用 GitHub 登录' : access.emailOrigin ? '使用邮箱验证码' : '获取验证码',
    exact: true,
  })
  await login.waitFor()
  assert(await login.isDisabled())
  if (access.emailOrigin) {
    assert.equal(access.email, true)
    const email = page.getByRole('button', { name: '使用邮箱验证码', exact: true })
    assert(await email.isDisabled())
    assert.equal(await page.locator('input[type=email]').count(), 0)
    const consent = page.getByRole('checkbox')
    await consent.check()
    assert(await email.isEnabled())
    assert(await login.isEnabled())
    await consent.uncheck()
    assert(await email.isDisabled())
    console.log('✓ Email code and GitHub choices follow consent, no credential collection on this page')
  }
  assert.equal(await page.locator('input[type=file]').count(), 0)
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1,
    ),
  )
  console.log('✓ Pages to workspace with return route, consent off, no anonymous file picker')
  const checked = await page.evaluate(async () => {
    const rows = {}
    for (const endpoint of ['member', 'admin/queue', 'health']) {
      const res = await fetch('/api/' + endpoint, { cache: 'no-store' })
      const json = await res.json()
      rows[endpoint] = {
        status: res.status,
        cached: !res.headers.get('cache-control')?.includes('no-store'),
        value:
          endpoint === 'member' ? json.user === null : endpoint === 'health' ? json.access : undefined,
      }
    }
    return rows
  })
  assert.equal(checked.member.value, true)
  assert.equal(checked['admin/queue'].status, 401)
  assert.equal(checked.health.status, 200)
  assert.deepEqual(checked.health.value, access)
  assert(Object.values(checked).every((row) => !row.cached))
  assert(requests.every((x) => x.method === 'GET'))
  assert.deepEqual(errors, [])
  console.log('✓ Private data blocked, anonymous admin denied, cache rules and read-only requests')
} finally {
  await browser.close()
}
