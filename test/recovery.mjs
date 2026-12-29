// Disposable Miniflare instances only. This exercise never reads or exports user data.
// The backup and recovery environments have a shared synthetic auth secret, separate D1 and KV.
import assert from 'node:assert/strict'
export async function recovery({ fresh, login }) {
  const first = await fresh()
  const author = await login(201)
  const id = (await author.member()).id
  const post = async (agent, path, data, status = 200, headers = {}) => {
    const res = await agent.send(path, data, headers)
    assert.equal(res.status, status, path)
    return res.json()
  }
  const upload = (label, status = 200) =>
    post(author, '/upload?purpose=mail', Buffer.from('Fictional attachment ' + label), status, {
      'content-type': 'application/octet-stream',
      'x-folio-filename': encodeURIComponent(label + '.txt'),
    })

  await post(author, '/marks', { kind: 'save', target: 'case/1', enabled: true })
  await post(author, '/marks', { kind: 'follow', target: 'K-Dense-AI', enabled: true })
  await post(author, '/profile', { name: '模拟撰稿人', credits: true })
  const expiring = await upload('过期文件名')
  const revoked = await upload('后来撤回')
  const current = await upload('仍在有效期')
  await post(author, '/submissions', {
    token: crypto.randomUUID(),
    subject: '模拟私人信件',
    body: '仅用于恢复核验的模拟内容',
    files: [
      { id: expiring.id, shared: true, note: '待审到期文件说明', license: 'CC0 1.0' },
      { id: revoked.id },
      { id: current.id },
    ],
  })
  assert.equal((await author.send('/files/' + current.id)).status, 200)
  const state = await (await author.send('/catalog')).json()
  assert.equal(state.contributors.length, 0, 'Private contributions must not count')
  const objects = (await first.kv.list()).keys
  assert.equal(objects.length, 3)
  assert(
    objects.every(
      (k) =>
        k.name.startsWith('private:') &&
        Math.abs(k.expiration * 1000 - Date.now() - 30 * 86400000) < 45000,
    ),
  )
  await first.db
    .prepare("INSERT INTO storage_reservation(id,size,expires) VALUES ('capacity',800000000,?)")
    .bind(Date.now() + 300000)
    .run()
  await upload('容量不足', 429)
  assert.equal((await first.kv.list()).keys.length, 3)
  console.log(
    '✓ Synthetic KV expiration, private contribution isolation and refusal at reserved capacity',
  )

  // Capture metadata only. Exclude sessions, pending codes, access tokens, and file contents.
  const tables = ['user', 'account', 'profiles', 'consent', 'marks', 'submissions', 'files']
  const snapshot = []
  for (const table of tables) {
    const cols = table === 'account' ? 'id,userId,providerId,accountId,createdAt,updatedAt' : '*'
    const rows = (await first.db.prepare('SELECT ' + cols + ' FROM "' + table + '"').all()).results
    for (const row of rows) snapshot.push([table, row])
  }
  await post(author, '/withdraw', { id: revoked.id })
  const tombstone = await first.db
    .prepare('SELECT id FROM files WHERE status=?')
    .bind('withdrawn')
    .first()
  assert.equal(tombstone.id, revoked.id)
  assert.equal(await first.kv.get('private:' + revoked.id), null)
  // Only a still-live synthetic object remains in storage; expired originals aren't copied as backups.
  const live = await first.kv.get('private:' + current.id)
  const restored = await fresh()
  for (const [table, row] of snapshot) {
    if (table === 'files' && row.id === expiring.id) row.expires = Date.now() - 1000
    if (table === 'files' && row.id === tombstone.id)
      Object.assign(row, { status: 'withdrawn', name: '已撤回', note: '', shared: 0, checksum: null })
    const keys = Object.keys(row)
    const sql =
      'INSERT INTO "' +
      table +
      '" (' +
      keys.map((k) => '"' + k + '"').join(',') +
      ') VALUES (' +
      keys.map(() => '?').join(',') +
      ')'
    await restored.db
      .prepare(sql)
      .bind(...Object.values(row))
      .run()
  }
  await restored.kv.put('private:' + current.id, live, { expiration: Math.floor(current.expires / 1000) })
  assert.equal(await author.member(), null, 'Old session must not be valid')
  for (const table of ['session', 'verification']) {
    assert.equal((await restored.db.prepare('SELECT count(*) n FROM "' + table + '"').first()).n, 0)
  }
  const reader = await login(201)
  const profile = await reader.member()
  assert.equal(profile.id, id)
  assert.deepEqual(profile.marks.map((m) => m.target).sort(), ['K-Dense-AI', 'case/1'])
  assert.equal(profile.submissions.length, 1)
  const rows = profile.submissions[0].files
  assert.equal(rows.find((f) => f.id === revoked.id).status, 'withdrawn')
  const old = rows.find((f) => f.id === expiring.id)
  assert.equal(old.status, 'expired')
  assert.equal(old.name, '原件已到期')
  assert.equal(old.note, '')
  assert.equal(await (await reader.send('/files/' + current.id)).text(), live)
  const reviewer = await login(101)
  const queue = await (await reviewer.send('/admin/queue')).json()
  assert.equal(queue.resources.length, 0)
  for (const actor of [reader, reviewer]) {
    for (const file of [expiring, revoked])
      assert.equal((await actor.send('/files/' + file.id)).status, 404)
  }
  await post(
    reviewer,
    '/admin/resource',
    { id: expiring.id, action: 'approve', title: '不能发布', reason: '模拟已过期' },
    409,
  )
  assert.equal((await restored.kv.list()).keys.length, 1)
  assert(!JSON.stringify(await (await reader.send('/catalog')).json()).includes('模拟私人信件'))
  console.log(
    '✓ Restored account, marks and live file, rejected stale session, expired and withdrawn originals',
  )
}
