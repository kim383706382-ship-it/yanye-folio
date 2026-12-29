// Run only against the local Wrangler state, with the synthetic inbox transport.
import assert from 'node:assert/strict'
import { zipSync, strToU8 } from 'fflate'
import { inbox } from './inbox.mjs'
import { execFileSync } from 'node:child_process'
const origin = 'http://127.0.0.1:8787'
const mail = await inbox()
const stamp = Date.now().toString(36)
const noUser = async (path, method = 'GET', originHeader = origin) =>
  fetch(origin + '/api' + path, {
    method,
    headers: { Origin: originHeader, 'Content-Type': 'application/json' },
  })
async function signIn(local) {
  const email = local + '@example.test'
  let cookie = ''
  const call = async (path, obj, expect = 200, fileName = '') => {
    const bin = Buffer.isBuffer(obj) || obj instanceof Uint8Array
    const r = await fetch(origin + '/api' + path, {
      method: obj === undefined ? 'GET' : 'POST',
      headers: {
        Origin: origin,
        ...(cookie ? { cookie } : {}),
        ...(fileName ? { 'X-Folio-Filename': encodeURIComponent(fileName) } : {}),
        'Content-Type': bin ? 'application/octet-stream' : 'application/json',
      },
      body: obj === undefined ? undefined : bin ? obj : JSON.stringify(obj),
      redirect: 'manual',
    }).catch(async (err) => {
      throw err
    })
    const data = r.headers.get('content-type')?.includes('application/json')
      ? await r.json()
      : new Uint8Array(await r.arrayBuffer())
    if (r.status !== expect)
      throw Error(path + ' status ' + r.status + ' expected ' + expect + ' ' + (data.error || ''))
    const h = r.headers.getSetCookie()
    if (h.length) cookie = h.map((s) => s.split(';')[0]).join('; ')
    return data
  }
  const get = async (path, expected = 200) => call(path, undefined, expected)
  await call('/auth/email-otp/send-verification-otp', { email, consent: true })
  const otp = mail.codes.get(email)
  if (!otp) throw Error('Test transport did not receive the code')
  await call('/auth/sign-in/email-otp', { email, otp, consent: true })
  const info = await get('/member')
  assert(info.user?.email === email, 'Session cookie missing')
  await call('/consent', { consent: true })
  return { call, get, user: info.user, email, otp, download: async (id) => get('/files/' + id) }
}
try {
  assert.equal((await noUser('/admin/queue')).status, 401)
  assert.equal((await noUser('/posts', 'POST', 'https://invalid.example')).status, 403)
  const alice = await signIn('author' + stamp),
    bob = await signIn('reader' + stamp),
    admin = await signIn('reviewer')
  assert(!alice.user.admin && !bob.user.admin && admin.user.admin)
  await alice.call('/auth/sign-in/email-otp', { email: alice.email, otp: alice.otp, consent: true }, 400)
  await bob.get('/admin/queue', 404)
  console.log('✓ OTP session, replay, CSRF and role gates')
  const data = {
    subject: '匿名测试标题',
    body: '虚构文本，仅供测试',
    category: '功能建议',
    project: '',
    token: crypto.randomUUID(),
  }
  const p = await alice.call('/posts', data)
  assert.equal(p.id, (await alice.call('/posts', data)).id)
  await bob.call('/replies', { post: p.id, body: '测试回应', token: crypto.randomUUID() })
  await bob.call('/vote', { post: p.id, enabled: true })
  await bob.call('/vote', { post: p.id, enabled: true })
  const thread = await admin.get('/thread/' + p.id)
  assert.equal(thread.post.votes, 1)
  assert.equal(thread.comments.length, 1)
  await bob.call('/manage-post', { kind: 'post', id: p.id, hide: true }, 404)
  await bob.call('/stage', { post: p.id, stage: '已发布' }, 404)
  await admin.call('/stage', { post: p.id, stage: '计划中' })
  await bob.call('/marks', { kind: 'save', target: 'thread/' + p.id, enabled: true })
  assert((await bob.get('/member')).user.marks.length === 1)
  await bob.call('/vote', { post: p.id, enabled: false })
  assert.equal((await alice.get('/thread/' + p.id)).post.votes, 0)
  console.log('✓ public forum, deduplication, replies, wishlist, marks, owner checks')
  const file = async (who, name, body, purpose = 'mail', expected = 200) =>
    who.call('/upload?purpose=' + purpose, body, expected, name)
  const doc1 = Buffer.from('Private specimen ' + stamp),
    doc2 = Buffer.from('Authorized example ' + stamp)
  await alice.call('/upload', doc1, 400)
  await alice.call('/upload?name=file.txt', doc1, 400)
  const first = await file(alice, '匿名稿.txt', doc1),
    second = await file(alice, '模板.txt', doc2)
  await file(alice, '冒名.pdf', doc1, 'mail', 400)
  await admin.get('/files/' + first.id, 404)
  const draft = {
    subject: '虚构私稿' + stamp,
    body: '仅用于联调的测试材料',
    token: crypto.randomUUID(),
    files: [{ id: first.id }, { id: second.id, shared: true, note: '公开示例', license: 'CC0 1.0' }],
  }
  await bob.call('/submissions', draft, 409)
  const sub = await alice.call('/submissions', draft)
  assert.equal((await alice.call('/submissions', draft)).id, sub.id)
  await bob.get('/files/' + first.id, 404)
  await bob.get('/files/' + second.id, 404)
  await bob.get('/public/' + second.id, 404)
  assert.equal((await noUser('/files/' + first.id)).status, 401)
  assert.deepEqual(await admin.download(first.id), new Uint8Array(doc1))
  const start = await admin.get('/admin/queue')
  assert(!start.resources.find((r) => r.id === first.id))
  assert(start.resources.find((r) => r.id === second.id))
  await admin.call(
    '/admin/resource',
    { id: first.id, action: 'approve', reason: '测试通过', title: '虚构测试' },
    409,
  )
  await admin.call('/admin/reply', { id: sub.id, reply: '仅发给投稿人' })
  assert(!(await bob.get('/member')).user.submissions.length)
  const approved = await admin.call('/admin/resource', {
    id: second.id,
    action: 'approve',
    reason: '测试通过',
    title: '虚构测试',
  })
  const publicState = JSON.stringify(await bob.get('/catalog'))
  assert(
    !publicState.includes(draft.subject) &&
      !publicState.includes(first.id) &&
      !publicState.includes(second.id) &&
      !publicState.includes(alice.email) &&
      !publicState.includes('仅发给投稿人'),
  )
  await alice.call('/withdraw', { id: first.id })
  await admin.get('/files/' + first.id, 404)
  await alice.call('/remove-mail', { id: sub.id })
  await admin.get('/files/' + second.id, 404)
  assert.deepEqual(await bob.get('/public/' + approved.id), new Uint8Array(doc2))
  await bob.call('/reports', { kind: 'resource', target: approved.id, body: '检查下架路径' })
  const report = (await admin.get('/admin/queue')).reports.find((x) => x.target === approved.id)
  await admin.call('/admin/moderate', { report: report.id, action: 'remove', reason: '模拟撤下' })
  await alice.get('/public/' + approved.id, 404)
  console.log(
    '✓ mixed private and shared submission, ownership, review, withdrawal, public copy, takedown',
  )
  const expiring = await file(alice, '将过期.txt', doc1)
  assert(Math.abs(expiring.expires - Date.now() - 30 * 86400000) < 45000)
  await alice.call('/submissions', {
    ...draft,
    token: crypto.randomUUID(),
    files: [{ id: expiring.id, shared: true, license: 'CC0 1.0', note: '即将过期' }],
  })
  assert(/^[a-z0-9-]{36}$/.test(expiring.id))
  // Change only the synthetic fixture in the explicitly local D1 database.
  execFileSync(
    'node_modules/.bin/wrangler',
    [
      'd1',
      'execute',
      'DB',
      '--local',
      '--command',
      "UPDATE files SET expires=1 WHERE id='" +
        expiring.id +
        "' AND owner IN (SELECT id FROM user WHERE email LIKE '%@example.test')",
    ],
    { stdio: 'ignore' },
  )
  await admin.get('/files/' + expiring.id, 404)
  await alice.get('/files/' + expiring.id, 404)
  await admin.call(
    '/admin/resource',
    { id: expiring.id, action: 'approve', reason: '测试到期', title: '已过期' },
    409,
  )
  const afterExpiry = await admin.get('/admin/queue')
  assert(!afterExpiry.resources.find((x) => x.id === expiring.id))
  for (const view of [afterExpiry, (await alice.get('/member')).user]) {
    const row = view.submissions.flatMap((s) => s.files).find((x) => x.id === expiring.id)
    assert.equal(row.name, '原件已到期')
    assert.equal(row.note, '')
    assert.equal(row.status, 'expired')
  }
  console.log('✓ 30-day deadline and simulated expiry deny both download and pending approval')
  const zip = (version) =>
    zipSync({ 'tool/SKILL.md': strToU8('# Test ' + version + '\nFictional content') })
  const package1 = await file(alice, 'tool.zip', zip('initial'), 'package')
  const slug = 'simulation-' + stamp
  const data1 = {
    id: slug,
    name: '测试工具 ' + stamp,
    subtitle: '示例用途',
    topics: ['文献综述'],
    summary: '仅供集成测试使用',
    instructions: '仅限测试，不安装。',
    source: 'https://example.org/' + slug,
    version: '1.0',
    file: package1.id,
    caseText: '测试案例',
    prompt: '示例指令',
    license: 'MIT',
    notice: '第一版发布',
  }
  const draftVer = { id: slug, data: data1, agreed: true }
  await alice.call('/drafts', { id: slug, data: data1 })
  assert(!(await bob.get('/member')).user.drafts.length)
  const init = await alice.call('/versions', { ...draftVer, draft: slug })
  await bob.call('/versions', draftVer, 403)
  const getPublic = async () => (await bob.get('/catalog')).projects.find((t) => t.id === slug)
  assert(!(await getPublic()))
  const decision = (id, action = 'approve') => ({ id, action, reason: '已在本地核对', checked: true })
  await bob.call('/admin/version', decision(init.version), 404)
  await admin.call('/admin/version', decision(init.version))
  const v1 = await getPublic()
  assert(v1 && v1.version === '1.0' && !v1.file)
  assert.equal((await bob.get(v1.download.split('/api')[1])).length, zip('initial').length)
  await bob.call('/marks', { kind: 'follow', target: alice.user.id, enabled: true })
  await bob.call(
    '/blurb',
    { id: slug, summary: '不应接受这段文字', subtitle: '示例', revision: v1.revision },
    409,
  )
  await alice.call('/blurb', {
    id: slug,
    summary: '已修订的一句话介绍',
    subtitle: '示例',
    revision: v1.revision,
  })
  assert.equal((await getPublic()).summary, '已修订的一句话介绍')
  const next = async (v) => {
    const pkg = await file(alice, 'tool.zip', zip(v), 'package')
    return alice.call('/versions', {
      ...draftVer,
      data: { ...data1, version: v, file: pkg.id, notice: '测试新版', instructions: '新安装说明' },
      revision: (await getPublic()).revision,
    })
  }
  const pending = await next('2.0')
  assert.equal((await getPublic()).download, v1.download)
  await admin.call('/admin/version', decision(pending.version, 'return'))
  await admin.call('/admin/version', decision(pending.version), 409)
  assert.equal((await getPublic()).download, v1.download)
  const v2 = await next('2.1')
  await admin.call('/admin/version', decision(v2.version))
  assert.equal((await getPublic()).version, '2.1')
  assert.notEqual((await getPublic()).download, v1.download)
  assert((await bob.get('/member')).user.notices.some((x) => x.target === 'updates?project=' + slug))
  await admin.call('/admin/version', decision(init.version, 'rollback'))
  assert.equal((await getPublic()).download, v1.download)
  console.log(
    '✓ author boundaries, drafts, release approval, rejection, resubmission, notices and rollback',
  )
  const ann = await admin.call('/announce', { title: '本地测试', body: '模拟上线记录', project: '' })
  await admin.call('/stage', { post: p.id, stage: '已发布', resolution: ann.id })
  assert.equal((await alice.get('/thread/' + p.id)).post.resolution, ann.id)
  await alice.call('/manage-post', { id: p.id, kind: 'post', hide: true })
  await bob.get('/thread/' + p.id, 404)
  await bob.call('/auth/sign-out', {})
  assert.equal((await bob.get('/member')).user, null)
  console.log('✓ announcement, roadmap, removal, sign-out')
} finally {
  mail.close()
}
