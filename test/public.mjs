// No writes to GitHub or Cloudflare. Dynamic fixtures are intercepted only inside the local browser.
import { launch } from './engine.mjs'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
const base = process.env.FOLIO_PUBLIC_URL || 'http://127.0.0.1:4173/'
const host = new URL(base)
assert(['127.0.0.1', 'localhost'].includes(host.hostname) || host.protocol === 'https:')
const browser = await launch()
const p = await browser.newPage({
  viewport: { width: 1440, height: 900 },
  locale: 'zh-CN',
  colorScheme: 'dark',
})
const errors = []
p.on('pageerror', (e) => errors.push(e.message))
p.setDefaultTimeout(9000)
const go = async (path) => {
  await p.goto(base + '#/' + path)
  await p.waitForFunction(() => !!document.querySelector('main h1'))
  await p.evaluate(() => document.fonts.ready)
}
const button = (name) => p.getByRole('button', { name, exact: true }).first()
try {
  await go('')
  await p.waitForFunction(
    () =>
      document.querySelector('.scene img')?.naturalWidth > 600 &&
      document.querySelector('.scene canvas')?.width > 300 &&
      document.querySelectorAll('.rs-topics a[href^="#/case/"]').length === 4,
  )
  await p.keyboard.press('/')
  const field = p.getByRole('combobox')
  assert(await field.evaluate((x) => x === document.activeElement))
  await field.fill('员工建言')
  await p.keyboard.press('ArrowDown')
  await p.keyboard.press('Enter')
  await p.waitForURL('**/#/case/1')
  await button('收藏').click()
  await p.getByRole('link', { name: '我的书架', exact: true }).first().click()
  await p.getByText('从领导授权到员工建言', { exact: true }).waitFor()
  await p.reload()
  await button('移除').click()
  await p.getByText('还没有收藏', { exact: true }).waitFor()
  console.log('✓ public search, anonymous reading list persistence and removal')
  await p.route('https://api.github.com/**/issues?**', (r) =>
    r.fulfill({
      json: [
        {
          number: 37,
          title: '【功能建议】测试标题',
          user: { login: 'fixture' },
          state: 'open',
          labels: [{ name: '进行中' }],
          body: '关联项目 ld-skill\n\n### 示例',
          reactions: { '+1': 2 },
          comments: 1,
          created_at: new Date().toISOString(),
        },
      ],
    }),
  )
  await go('forum?tab=wish&project=ld-skill')
  await p.getByText('测试标题', { exact: true }).waitFor()
  await button('已发布').click()
  assert.equal(await p.getByText('测试标题', { exact: true }).count(), 0)
  await button('许个愿').click()
  await p.getByLabel('公开标题').fill('测试标题')
  await p.locator('dialog input[type="checkbox"]').check()
  const issueLink = await p.getByRole('link', { name: '去 GitHub 补充正文' }).getAttribute('href')
  assert(new URL(issueLink).searchParams.get('title') === '【功能建议】测试标题')
  assert(new URL(issueLink).searchParams.get('body').includes('ld-skill'))
  await p.keyboard.press('Escape')
  console.log('✓ issue feed mapping, stage filters, structured handoff without posting')
  await go('studio/new')
  await p.route('https://api.github.com/repos/test/folio/releases/latest', (r) =>
    r.fulfill({ json: { name: 'Example', tag_name: 'v2.5', body: '预览说明', assets: [] } }),
  )
  await p.route('https://api.github.com/repos/test/folio/commits/v2.5', (r) =>
    r.fulfill({ json: { sha: 'a'.repeat(40) } }),
  )
  await p.getByLabel('GitHub 公开仓库').fill('test/folio')
  await button('读取 Release').click()
  await button('应用到草稿').click()
  assert.equal(await p.getByLabel('版本', { exact: true }).inputValue(), 'v2.5')
  const event = p.waitForEvent('download')
  await button('下载本机草稿').click()
  const f = await event,
    draft = JSON.parse(await readFile(await f.path(), 'utf8'))
  assert.equal(draft.version, 'v2.5')
  assert(!draft.ownerId && !draft.file && !draft.email)
  await p.getByLabel('版本', { exact: true }).fill('changed')
  await p.locator('summary').click()
  await p.locator('.open-draft input[type=file]').setInputFiles({
    name: 'draft.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(draft)),
  })
  await p.waitForFunction(
    () => document.querySelector('input[placeholder="例如 v1.1.0"]').value === 'v2.5',
  )
  await p.route('https://api.github.com/repos/test/missing/releases/latest', (r) =>
    r.fulfill({ status: 404, json: {} }),
  )
  await p.getByLabel('GitHub 公开仓库').fill('test/missing')
  await button('读取 Release').click()
  await p.locator('.import .error').waitFor()
  assert.equal(await p.getByLabel('版本', { exact: true }).inputValue(), 'v2.5')
  console.log('✓ release draft import, unchanged draft on failure, local export / restore')
  await p.route('https://api.github.com/**', (r) => r.abort('failed'))
  await p.route('https://raw.githubusercontent.com/**', (r) => r.abort('failed'))
  const pages = [
    '',
    'cases',
    'search',
    'search?q=员工建言',
    'search?q=不存在的检索词',
    'skills',
    'skill/ld-skill',
    'skill/ld-skill?view=templates',
    'skill/scientific-critical-thinking',
    'case/1',
    'case/2',
    'resources',
    'resource/excel',
    'resource/ppt',
    'prompts',
    'install',
    'updates',
    'about',
    'privacy',
    'studio/new',
    'forum',
    'forum?tab=wish',
    'login',
    'shelf',
    'submit',
  ]
  for (const [width, height] of [
    [320, 640],
    [390, 844],
    [768, 1024],
    [1440, 900],
  ]) {
    await p.setViewportSize({ width, height })
    for (const page of pages) {
      await go(page)
      await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
      const v = await p.evaluate(() => ({
        size: document.documentElement.scrollWidth,
        title: document.querySelector('main h1').innerText,
      }))
      assert(
        v.size <= width + 1 && v.title && !v.title.includes('暂未找到'),
        page + ' at ' + width + ' → ' + JSON.stringify(v),
      )
      if (!page && width < 780) {
        await button('打开导航').click()
        await p.locator('dialog').waitFor()
        await p.keyboard.press('Escape')
      }
    }
    console.log('✓ ' + width + 'px · ' + pages.length + ' public routes, offline external services')
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
