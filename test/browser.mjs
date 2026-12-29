import { launch } from './engine.mjs'
import assert from 'node:assert/strict'
import { inbox } from './inbox.mjs'
import { zipSync, strToU8 } from 'fflate'
import { mkdir } from 'node:fs/promises'
const origin = 'http://127.0.0.1:8787'
const site = origin + '/#/'
const output = process.env.FOLIO_SHOTS || 'test-results/folio'
await mkdir(output, { recursive: true })
const mail = await inbox()
const browser = await launch()
const errors = []
const seq = String(Date.now()).slice(-7)
let p
async function user(width, height) {
  const context = await browser.newContext({
    locale: 'zh-CN',
    viewport: { width, height },
    colorScheme: 'dark',
  })
  const page = await context.newPage()
  page.setDefaultTimeout(6500)
  page.on('requestfailed', (r) => {
    const path = new URL(r.url()).pathname
    if (path.startsWith('/api/') && r.failure()?.errorText !== 'net::ERR_ABORTED')
      console.error('Test request failed', path, r.failure()?.errorText)
  })
  page.on('response', (r) => {
    const path = new URL(r.url()).pathname
    if (path.startsWith('/api/') && r.status() >= 500)
      console.error('Test endpoint unavailable', path, r.status())
  })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error' && !m.text().includes('Failed to load resource'))
      errors.push(m.text().slice(0, 100))
  })
  return page
}
const button = (name) => p.getByRole('button', { name, exact: true }).first()
const link = (name) => p.getByRole('link', { name, exact: true }).first()
const field = (name) => p.getByLabel(name, { exact: true }).first()
const text = (s) => p.getByText(s, { exact: true }).first()
const shot = async (n) => {
  await p.screenshot({ path: output + '/' + n + '.png', animations: 'disabled', fullPage: true })
}
const go = async (path) => {
  await p.goto(site + path)
  await p.waitForFunction(() => document.querySelector('main h1') !== null)
}
async function login(address) {
  await field('邮箱').fill(address)
  await p.locator('.signin input[type=checkbox]').check()
  await button('获取验证码').click()
  await field('邮箱验证码').waitFor()
  await shot('login-test')
  const otp = mail.codes.get(address)
  assert(!!otp)
  await field('邮箱验证码').fill(otp)
  await button('登录并继续').click()
  await p.waitForFunction(
    () => !location.hash.startsWith('#/login') && !!document.querySelector('a.account-link'),
  )
}
try {
  const author = await user(1280, 860)
  p = author
  await go('')
  await p.getByRole('combobox').fill('员工建言')
  await p.locator('#hit0').waitFor()
  await p.keyboard.press('ArrowDown')
  await p.keyboard.press('Enter')
  await p.waitForURL('**/#/case/1')
  await p.locator('.marker').click()
  assert.equal(await p.locator('.annotation').count(), 0)
  await p.locator('.marker').press('Enter')
  await p.locator('.annotation').waitFor()
  await button('只看修订稿').click()
  assert.equal(await p.locator('.versions article').count(), 1)
  await button('对照').click()
  await button('收藏').click()
  await login('writer' + seq + '@example.test')
  await p.waitForURL('**/#/case/1')
  await button('收藏').click()
  await button('已收藏').waitFor()
  await p.reload()
  await button('已收藏').waitFor()
  console.log('✓ keyboard search, annotation, return to article after login, bookmark after reload')
  await go('forum')
  await button('发起讨论').click()
  const topic = '测试讨论 ' + seq
  await field('标题').fill(topic)
  await field('正文').fill('这里是匿名材料，举例讨论测量边界。')
  await button('稍后再写').click()
  await button('发起讨论').click()
  assert.equal(await field('标题').inputValue(), topic)
  await button('公开发布').click()
  await p.waitForURL('**/#/thread/*')
  await text(topic).waitFor()
  const thread = p.url()
  await shot('thread-test')
  await go('submit')
  await field('主题').fill('虚构测试来稿 ' + seq)
  await field('给站长的留言').fill('这是一封本地测试来稿，仅模板可公开。')
  await p.locator('input[type=file]').setInputFiles([
    { name: '批注稿.txt', mimeType: 'text/plain', buffer: Buffer.from('synthetic-private') },
    { name: '空白模板.txt', mimeType: 'text/plain', buffer: Buffer.from('synthetic-template') },
  ])
  await p.locator('.file-option input[type=checkbox]').nth(1).check()
  await field('供读者看到的说明').fill('公开模板示例 ' + seq)
  await p.locator('fieldset > .check input').check()
  await shot('contribute')
  const attachments = []
  const observeUpload = (req) => {
    const url = new URL(req.url())
    if (url.pathname === '/api/upload') {
      const encoded = req.headers()['x-folio-filename']
      attachments.push([url.searchParams.has('name'), encoded ? decodeURIComponent(encoded) : ''])
    }
  }
  p.on('request', observeUpload)
  await button('发送私人投稿').click()
  await link('查看我的投稿').click()
  await text('批注稿.txt').waitFor()
  p.off('request', observeUpload)
  assert.deepEqual(attachments, [
    [false, '批注稿.txt'],
    [false, '空白模板.txt'],
  ])
  await shot('receipt-test')
  const privateUrl = await link('下载原件').getAttribute('href')
  console.log('✓ post draft, publication, file-by-file consent and private mailbox')
  const reader = await user(390, 844)
  p = reader
  await p.goto(thread)
  await button('登录后回复').click()
  await login('reader' + seq + '@example.test')
  await p.locator('textarea').fill('测试讨论的回复。')
  await button('发布回复').click()
  await p.locator('.message .prose').filter({ hasText: '测试讨论的回复。' }).waitFor()
  await p.reload()
  await p.locator('.message .prose').filter({ hasText: '测试讨论的回复。' }).waitFor()
  await text('回复 · 1').waitFor()
  await shot('reader-test')
  assert.equal((await p.request.get(origin + privateUrl)).status(), 404)
  await p.goto(site + 'admin')
  await text('当前账户没有管理权限').waitFor()
  await p.goto(site + 'me')
  const secondTab = await p.context().newPage()
  await secondTab.goto(site + 'me')
  await secondTab.getByRole('button', { name: '退出登录', exact: true }).first().waitFor()
  await p.bringToFront()
  await button('退出登录').click()
  await secondTab.bringToFront()
  await secondTab.getByRole('button', { name: '登录', exact: true }).waitFor({ timeout: 7000 })
  assert.equal(await secondTab.getByRole('button', { name: '退出登录', exact: true }).count(), 0)
  await secondTab.close()
  await button('登录').waitFor()
  assert.equal((await p.request.get(origin + privateUrl)).status(), 401)
  console.log('✓ narrow-screen response, private attachment isolation, cross-tab logout')
  const reviewer = await user(1440, 920)
  p = reviewer
  await go('login')
  await login('reviewer@example.test')
  await link('管理中心').click()
  await p
    .getByRole('button', { name: /资源审核/ })
    .first()
    .click()
  const panel = p
    .locator('.panel')
    .filter({ hasText: '公开模板示例 ' + seq })
    .first()
  const reviewNote = panel.getByLabel('处理意见')
  await reviewNote.click()
  await reviewNote.fill('虚构材料已核对')
  assert(await panel.getByRole('button', { name: '发布副本' }).isDisabled())
  await panel.locator('input[type=checkbox]').check()
  assert.equal(await reviewNote.inputValue(), '虚构材料已核对')
  await panel.getByRole('button', { name: '发布副本' }).click()
  await button('确认发布').click()
  await p.locator('dialog').waitFor({ state: 'hidden' })
  await go('resources')
  await text('公开模板示例 ' + seq).waitFor()
  assert.equal(await text('批注稿.txt').count(), 0)
  console.log('✓ administrator approved only the opted-in file')
  p = author
  await go('studio/new')
  const form = p.locator('form.panel')
  const slug = 'test-' + seq
  await form.locator('input[placeholder="读者看到的项目名称"]').fill('研究管理示例 ' + seq)
  await form.locator('input[placeholder="例如 field-notes"]').fill(slug)
  await form.locator('input[placeholder*="一句话说明"]').fill('检查示例的格式')
  await field('项目介绍').fill('本地虚构项目，测试稿件的格式检查。')
  await form.getByLabel('文献综述').check()
  await field('版本').fill('v1.0')
  await field('许可').fill('MIT')
  await field('来源').fill('https://example.org/fictional')
  await button('上传 ZIP').click()
  await form.locator('input[accept=".zip"]').setInputFiles({
    name: 'test.zip',
    mimeType: 'application/zip',
    buffer: Buffer.from(zipSync({ 'test/SKILL.md': strToU8('Synthetic fixture') })),
  })
  await field('安装步骤与命令').fill('无需安装，虚构案例。')
  await field('使用示例').fill('用一段虚构的材料核对。')
  await field('Skill 指令').fill('核对示例中的数字。')
  await field('发布说明').fill('第一版验证材料')
  await form.locator('fieldset > .check input').check()
  const blockCatalog = (r) => r.abort()
  await p.route('**/api/catalog', blockCatalog)
  await button('保存草稿').click()
  await button('草稿已保存').waitFor()
  assert.equal(await form.locator('input[placeholder="例如 field-notes"]').inputValue(), slug)
  assert.equal(await form.locator('input[accept=".zip"]').evaluate((el) => el.files.length), 1)
  await p.unroute('**/api/catalog', blockCatalog)
  const saved = await (await p.request.get(origin + '/api/member')).json()
  assert(saved.user.drafts.some((d) => d.data.id === slug))
  console.log('✓ saved private draft remains intact when catalog is offline')
  await button('提交审核').click()
  await p.waitForURL('**/#/studio/' + slug + '?status=1')
  await text('v1.0 正在审核').waitFor()
  p = reviewer
  await go('admin')
  const project = p.locator('.review-version').filter({ hasText: slug }).first()
  await project.locator('textarea').click()
  await project.locator('textarea').fill('核对固定文件后批准。')
  await project.locator('input[type=checkbox]').check()
  await shot('review')
  await project.getByRole('button', { name: '批准并上架' }).click()
  await button('确认批准并上架').click()
  await p.locator('dialog').waitFor({ state: 'hidden' })
  await go('skill/' + slug)
  await link('下载当前版').waitFor()
  await shot('managed')
  console.log('✓ author draft, installation review, approval and public download')
  assert.deepEqual(errors, [])
} catch (e) {
  if (p) {
    console.error(
      'Failed on',
      p.url().split('?')[0],
      (await p.locator('.error').allInnerTexts()).slice(-3),
    )
    await shot('browser-failure')
  }
  console.error(e.message.slice(0, 400))
  process.exitCode = 1
} finally {
  await browser.close()
  mail.close()
}
