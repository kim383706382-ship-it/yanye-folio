// Use the published site or a local release build. Block every external domain.
import { launch } from './engine.mjs'
import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { archiveHash, fileHashes, archiveName } from '../src/release.ts'

const base = process.env.FOLIO_PUBLIC_URL || 'http://127.0.0.1:4173/'
const site = new URL(base)
assert(['127.0.0.1', 'localhost'].includes(site.hostname) || site.protocol === 'https:')
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex')
const browser = await launch()
try {
  const p = await browser.newPage({
    locale: 'zh-CN',
    acceptDownloads: true,
    viewport: { width: 390, height: 844 },
  })
  p.setDefaultTimeout(40000)
  const network = []
  await p.route('**/*', (r) => {
    const url = new URL(r.request().url())
    if (url.origin === site.origin) return r.continue()
    network.push(url.hostname)
    return r.abort()
  })
  const go = async (route) => p.goto(base + '#/' + route, { waitUntil: 'domcontentloaded' })
  const download = async (target, name, hash) => {
    const [d] = await Promise.all([p.waitForEvent('download'), target.click()])
    assert.equal(d.suggestedFilename(), name)
    assert.equal(sha(await readFile(await d.path())), hash)
  }
  await go('resources')
  await p.locator('.thumb img').nth(1).waitFor()
  await p.waitForFunction(() =>
    [...document.querySelectorAll('.thumb img')].every((x) => x.naturalWidth > 30),
  )
  for (const [id, label, ext] of [
    ['excel', 'Excel', 'xlsx'],
    ['ppt', 'PowerPoint', 'pptx'],
  ]) {
    const filename = 'literature-review.' + ext
    await go('resources')
    await download(
      p.locator('.resource-card').getByRole('button', { name: '下载 ' + label, exact: true }),
      filename,
      fileHashes['skills/ld-skill/assets/literature-review/' + filename],
    )
    await go('resource/' + id)
    await p.locator('.preview img').click()
    await p.locator('dialog img').waitFor()
    await p.keyboard.press('Escape')
    await download(
      p.getByRole('button', { name: '下载 ' + label, exact: true }),
      filename,
      fileHashes['skills/ld-skill/assets/literature-review/' + filename],
    )
  }
  await go('install')
  await download(p.getByRole('link', { name: '下载 ZIP 安装包' }), archiveName, archiveHash)
  assert(!network.some((x) => x === 'raw.githubusercontent.com' || x === 'codeload.github.com'))
  console.log('✓ Same-origin previews, Excel, PPT and ZIP verified without GitHub file hosts')
  await p.route('**/downloads/**/literature-review.xlsx', (r) =>
    r.fulfill({ body: Buffer.from([80, 75, 3, 4, 78, 79]) }),
  )
  let untrusted = false
  p.on('download', () => {
    untrusted = true
  })
  await go('resource/excel')
  await p.reload({ waitUntil: 'domcontentloaded' })
  await p.getByRole('button', { name: '下载 Excel', exact: true }).click()
  await p.getByText(/暂时无法取得通过校验的模板/).waitFor()
  assert.equal(untrusted, false)
  assert(network.includes('api.github.com') && network.includes('raw.githubusercontent.com'))
  console.log('✓ Incomplete template is refused even with a correct ZIP signature')
} finally {
  await browser.close()
}
