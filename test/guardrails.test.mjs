import assert from 'node:assert/strict'
import test from 'node:test'
import { strToU8, zipSync } from 'fflate'
import { inspectFile, MONTH_MS } from '../server/inspect.ts'
import { capabilities, localInbox, text, line } from '../server/base.ts'
import { urlOK, library } from '../src/library.ts'
import { pinned } from '../src/contracts.ts'
const b = strToU8
test('production origin never accepts local inbox or simulated administrator mode', () => {
  const cfg = {
    SITE_ORIGIN: 'https://folio.example.org',
    LOCAL_ADMIN: 'reviewer@example.test',
    LOCAL_INBOX: 'http://127.0.0.1:9038/test-otp',
    BETTER_AUTH_SECRET: 'a'.repeat(48),
    POSTING_ENABLED: 'true',
    UPLOADS_ENABLED: 'true',
  }
  assert.equal(localInbox(cfg), false)
  assert.deepEqual(capabilities(cfg), { email: false, github: false, posting: false, uploads: false })
  assert.equal(
    capabilities({
      ...cfg,
      GITHUB_CLIENT_ID: 'test',
      GITHUB_CLIENT_SECRET: 'fake',
      UPLOADS_ENABLED: 'false',
    }).uploads,
    false,
  )
  assert.equal(localInbox({ ...cfg, SITE_ORIGIN: 'http://127.0.0.1:8787' }), true)
})
test('only configured Logto Cloud tenant origins enable hosted email', () => {
  const config = {
    BETTER_AUTH_SECRET: 'a'.repeat(48),
    SITE_ORIGIN: 'https://folio.example.test',
    LOGTO_CLIENT_ID: 'test-client',
  }
  for (const host of [
    'https://domain.invalid',
    'https://a.logto.app.evil.test',
    'https://user@host.logto.app',
    'https://host.logto.app/path',
    'https://host.logto.app:7878',
    'http://demo.logto.app',
  ]) {
    const active = capabilities({ ...config, LOGTO_ORIGIN: host })
    assert.equal(active.email, false)
    assert.equal(active.emailOrigin, undefined)
  }
  assert.equal(capabilities({ ...config, LOGTO_ORIGIN: 'https://demo.logto.app' }).email, true)
})
test('approved library entries and outbound links', () => {
  assert.ok(pinned.test(library[0].download))
  assert(library.every((x) => urlOK(x.source)))
  for (const value of [
    'javascript:void(0)',
    'data:text/html,hello',
    'https://account:pass@example.org',
    'http://example.org',
    '//example.org',
  ])
    assert.equal(urlOK(value), '')
})
test('attachment expiry, filenames, common formats and signature mismatches', () => {
  assert.equal(MONTH_MS, 30 * 24 * 60 * 60 * 1000)
  assert.equal(inspectFile('未发表.txt', b('纯文字')).type, 'TXT')
  assert.equal(inspectFile('研究稿.pdf', b('%PDF-1.7\n1 0 obj\n%%EOF')).type, 'PDF')
  for (const name of [
    '../paper.txt',
    'hidden.exe',
    'double.pdf.cmd',
    'foo\u202Etxt.docx',
    'a\n.txt',
    'bad.pdf',
    'bad.docx',
    'bad.jpg',
    'bad.png',
    'bad.webp',
    'fake.zip',
  ])
    assert.throws(() => inspectFile(name, b('wrong contents')))
  assert.throws(() => inspectFile('abc.txt', new Uint8Array()))
  assert.throws(() => inspectFile('a.txt', new Uint8Array(4_000_001)))
})
test('zip paths, unpacked limits, Office skeletons, SKILL.md entry', () => {
  const zip = (entries) => zipSync(Object.fromEntries(Object.entries(entries).map(([k, v]) => [k, b(v)])))
  const office = { '_rels/.rels': 'rel', '[Content_Types].xml': 'xml', 'word/document.xml': 'xml' }
  assert.equal(inspectFile('example.docx', zip(office)).type, 'Word')
  assert.throws(() => inspectFile('example.pptx', zip(office)))
  assert.throws(() => inspectFile('example.docx', zip({ ...office, 'word/vbaProject.bin': 'x' })))
  assert.equal(inspectFile('example.zip', zip({ 'skill/SKILL.md': '# Skill' }), 'package').type, 'ZIP')
  assert.throws(() => inspectFile('empty.zip', zip({ 'readme.md': 'docs' }), 'package'))
  for (const name of ['../bad.txt', 'x/../../evil', 'a.exe', 'nested.zip', 'evil.html', 'macro.docm'])
    assert.throws(() => inspectFile('example.zip', zip({ [name]: 'test' })))
  assert.throws(() => inspectFile('big.zip', zipSync({ 'long.txt': new Uint8Array(1_500_000) })))
})
test('reject directional controls, overlong fields and multiline labels', () => {
  assert.equal(text('  one\r\ntwo  '), 'one\ntwo')
  assert.throws(() => line('a\nb'))
  assert.throws(() => text('abc\u202exyz'))
  assert.throws(() => text('ab', 1))
})
