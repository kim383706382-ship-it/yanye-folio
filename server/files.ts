import {
  type Ctx,
  type Env,
  type Actor,
  Failure,
  now,
  id,
  assert,
  run,
  st,
  one,
  all,
  notFound,
  text,
  line,
  choose,
  key,
  record,
  limit,
  expectChange,
  guard,
  capabilities,
  notify,
  conflict,
  audit,
} from './base'
import { MONTH_MS, FILE_MAX, TOTAL_MAX, inspectFile, safeName } from './inspect'
const licenses = ['CC BY 4.0', 'CC BY-SA 4.0', 'CC0 1.0', '仅允许在研页下载和个人学习']
const CAP = 800_000_000
const privateKey = (id: string) => 'private:' + id
const publicKey = (id: string) => 'public:' + id
const activeUsage =
  "(SELECT COALESCE(sum(size),0) FROM files WHERE expires>? AND status NOT IN ('withdrawn','expired'))+(SELECT COALESCE(sum(size),0) FROM publications WHERE removed=0)+(SELECT COALESCE(sum(size),0) FROM storage_reservation WHERE expires>?)"
async function checksum(data: ArrayBuffer) {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', data)))
    .map((x) => x.toString(16).padStart(2, '0'))
    .join('')
}
export async function upload(c: Ctx) {
  const u = c.get('actor'),
    e = c.env
  assert(capabilities(e).uploads, '附件上传暂未开放。', 503)
  const len = Number(c.req.header('content-length')),
    purpose = choose(c.req.query('purpose') || 'mail', ['mail', 'package'])
  assert(
    c.req.header('content-type') === 'application/octet-stream' && len > 0 && len <= FILE_MAX,
    '附件为空或超过 25 MB。',
    413,
  )
  // A paper title may be private. Keep it out of request URLs and access logs.
  const encodedName = c.req.header('x-folio-filename')
  assert(
    encodedName && encodedName.length <= 1800 && c.req.query('name') === undefined,
    '上传页面已更新，请刷新后再选取文件。',
  )
  let decodedName: string
  try {
    decodedName = decodeURIComponent(encodedName)
  } catch {
    throw new Failure('请检查文件名后重新上传。')
  }
  const { name } = safeName(decodedName)
  await limit(e, 'upload:' + u.id, 20, 86400)
  await limit(e, 'global-upload', 320, 86400)
  const data = await c.req.arrayBuffer()
  assert(data.byteLength === len, '文件未完整传送。')
  const file = inspectFile(name, new Uint8Array(data), purpose)
  const sha = await checksum(data),
    fid = id(),
    t = now(),
    expires = Math.floor((t + MONTH_MS) / 1000) * 1000
  const reservation = await run(
    e,
    "INSERT INTO files (id,owner,name,size,type,purpose,status,time,expires,checksum) SELECT ?,?,?,?,?,?,'uploading',?,?,? WHERE " +
      activeUsage +
      '+?<=? AND (SELECT COALESCE(sum(size),0) FROM files WHERE owner=? AND time>?)+?<=?',
    fid,
    u.id,
    name,
    len,
    file.type,
    purpose,
    t,
    expires,
    sha,
    t,
    t,
    len,
    CAP,
    u.id,
    t - 86400000,
    len,
    100_000_000,
  )
  assert(reservation.meta.changes, '当前上传空间或当日额度不足。', 429)
  try {
    await e.FILES.put(privateKey(fid), data, { expiration: Math.floor(expires / 1000) })
    await run(e, "UPDATE files SET status='staged' WHERE id=?", fid)
  } catch (err) {
    await run(e, "UPDATE files SET status='withdrawn' WHERE id=?", fid)
    throw err
  }
  return c.json({ id: fid, ...file, expires, checksum: sha })
}
export async function submitMail(c: Ctx) {
  const u = c.get('actor'),
    b = c.get('payload'),
    e = c.env,
    subject = line(b.subject, 90, 2),
    body = text(b.body, 5000, 5)
  const token = key(b.token),
    sid = id(),
    t = now()
  const prior = await one(e, 'SELECT result FROM requests WHERE owner=? AND id=?', u.id, token)
  if (prior) return c.json({ id: prior.result })
  assert(Array.isArray(b.files) && b.files.length <= 8, '每次投稿最多 8 个附件。')
  assert(!b.files.length || capabilities(e).uploads, '附件上传暂未开放。', 503)
  await limit(e, 'mailbox:' + u.id, 10, 86400)
  const q = [
    st(e, 'INSERT INTO requests(owner,id,result,time) VALUES(?,?,?,?)', u.id, token, sid, t),
    st(
      e,
      'INSERT INTO submissions(id,owner,subject,body,time) VALUES (?,?,?,?,?)',
      sid,
      u.id,
      subject,
      body,
      t,
    ),
  ]
  for (const entry of b.files) {
    const f = record(entry),
      shared = f.shared === true,
      license = shared ? choose(f.license, licenses) : '',
      note = shared ? text(f.note, 350, 3) : ''
    q.push(
      st(
        e,
        "UPDATE files SET ref=?,shared=?,license=?,note=?,status=? WHERE owner=? AND id=? AND ref IS NULL AND status='staged' AND purpose='mail' AND expires>?",
        sid,
        Number(shared),
        license,
        note,
        shared ? 'pending' : 'private',
        u.id,
        key(f.id),
        t,
      ),
      expectChange(e),
    )
  }
  q.push(guard(e, '(SELECT COALESCE(SUM(size),0) FROM files WHERE ref=?)<=?', sid, TOTAL_MAX))
  await e.DB.batch(q)
  return c.json({ id: sid })
}
function disposition(s: string) {
  return (
    'attachment; filename=folio-file.' +
    s
      .split('.')
      .pop()!
      .replace(/[^a-zA-Z0-9]/g, '') +
    "; filename*=UTF-8''" +
    encodeURIComponent(s).replace(/['()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase())
  )
}
export async function download(c: Ctx, pub = false) {
  const fid = key(c.req.param('id')),
    e = c.env
  const lookup = async () =>
    pub
      ? one(e, 'SELECT name,size FROM publications WHERE id=? AND removed=0', fid)
      : one(
          e,
          "SELECT name,size FROM files WHERE id=? AND expires>? AND status NOT IN ('expired','withdrawn','uploading') AND (owner=? OR (?=1 AND ref IS NOT NULL))",
          fid,
          now(),
          c.get('actor').id,
          Number(c.get('actor').admin),
        )
  const obj = await lookup()
  assert(obj, notFound, 404)
  const f = await e.FILES.get(pub ? publicKey(fid) : privateKey(fid), 'stream')
  assert(f, '文件暂时不可用，请稍后重试。', 503)
  assert(await lookup(), notFound, 404)
  return new Response(f, {
    headers: {
      'Content-Type': 'application/octet-stream',
      'Content-Disposition': disposition(obj.name),
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
    },
  })
}
export async function withdraw(c: Ctx) {
  const e = c.env,
    u = c.get('actor'),
    fid = key(c.get('payload').id)
  const row = await one(
    e,
    "SELECT id,ref,status,purpose FROM files WHERE id=? AND owner=? AND expires>? AND status NOT IN ('withdrawn','expired','uploading')",
    fid,
    u.id,
    now(),
  )
  assert(row, notFound, 404)
  assert(row.purpose === 'mail' || !row.ref, '待审核的安装包请先撤回版本。')
  const q = [
    st(
      e,
      "UPDATE files SET status='withdrawn',shared=0,name='已撤回',note='',checksum=NULL WHERE status=? AND id=? AND owner=?",
      row.status,
      fid,
      u.id,
    ),
    expectChange(e),
    queueCleanup(e, privateKey(fid)),
  ]
  await e.DB.batch(q)
  await purge(e, privateKey(fid))
  return c.json({ ok: true })
}
export function queueCleanup(e: Env, k: string) {
  return st(e, 'INSERT OR REPLACE INTO cleanup(object,time) VALUES(?,?)', k, now())
}
export async function purge(e: Env, k: string) {
  try {
    await e.FILES.delete(k)
    await run(e, 'DELETE FROM cleanup WHERE object=?', k)
  } catch {
    /* The access check remains closed. Retry during maintenance. */
  }
}
export async function maintenance(e: Env) {
  const t = now()
  await e.DB.batch([
    st(
      e,
      "UPDATE files SET status=CASE WHEN status='approved' OR status='published' THEN status ELSE 'expired' END,name=CASE WHEN status='withdrawn' THEN '已撤回' ELSE '原件已到期' END,note='',checksum=NULL WHERE expires<=? AND checksum IS NOT NULL",
      t,
    ),
    st(e, 'DELETE FROM counters WHERE expires<?', t),
    st(e, 'DELETE FROM requests WHERE time<?', t - 7 * 86400000),
    st(e, 'DELETE FROM storage_reservation WHERE expires<?', t),
    st(e, "DELETE FROM verification WHERE datetime(expiresAt)<datetime('now','-1 day')"),
    st(e, "DELETE FROM session WHERE datetime(expiresAt)<datetime('now','-1 day')"),
    st(e, 'DELETE FROM rateLimit WHERE lastRequest<?', t - 48 * 3600000),
    st(e, 'DELETE FROM notifications WHERE time<? AND seen=1', t - 180 * 86400000),
  ])
  for (const row of await all(e, 'SELECT object FROM cleanup WHERE time<? LIMIT 15', t - 60000))
    await purge(e, row.object)
}
export async function removeMail(c: Ctx) {
  const e = c.env,
    u = c.get('actor'),
    sid = key(c.get('payload').id)
  assert(await one(e, 'SELECT id FROM submissions WHERE id=? AND owner=?', sid, u.id), notFound, 404)
  const files = await all(e, "SELECT id FROM files WHERE owner=? AND ref=? AND purpose='mail'", u.id, sid)
  await e.DB.batch([
    st(e, 'DELETE FROM submissions WHERE id=? AND owner=?', sid, u.id),
    expectChange(e),
    st(
      e,
      "UPDATE files SET status='withdrawn',note='',name='已撤回',shared=0,checksum=NULL WHERE ref=? AND owner=? AND purpose='mail'",
      sid,
      u.id,
    ),
    ...files.map((f) => queueCleanup(e, privateKey(f.id))),
  ])
  for (const f of files) await purge(e, privateKey(f.id))
  return c.json({ ok: true })
}
export async function replyMail(c: Ctx) {
  const b = c.get('payload'),
    a = c.get('actor'),
    e = c.env,
    sid = key(b.id),
    reply = text(b.reply, 3200)
  const s = await one(e, 'SELECT owner FROM submissions WHERE id=?', sid)
  assert(s, notFound, 404)
  await e.DB.batch([
    st(e, 'UPDATE submissions SET reply=? WHERE id=?', reply, sid),
    expectChange(e),
    notify(e, s.owner, '站长已回复你的私人投稿。', 'me?tab=mail'),
    audit(e, a.id, 'mail', sid, '回复私信', ''),
  ])
  return c.json({ ok: true })
}
type CopySpec = { kind: 'resource' | 'package'; title: string; description: string; license: string }
export async function copyApproved(e: Env, f: any, spec: CopySpec) {
  assert(
    f && f.expires > now() + 15000 && f.shared === 1 && f.status === 'pending' && f.ref,
    '原件已撤回、到期或没有公开授权。',
    409,
  )
  const pid = id(),
    dest = publicKey(pid),
    t = now()
  const r = await run(
    e,
    'INSERT INTO storage_reservation(id,size,expires) SELECT ?,?,? WHERE ' + activeUsage + '+?<=?',
    pid,
    f.size,
    t + 600_000,
    t,
    t,
    f.size,
    CAP,
  )
  assert(r.meta.changes, '站点共享存储空间不足。', 429)
  const abort = async () => {
    await run(e, 'DELETE FROM storage_reservation WHERE id=?', pid)
    await purge(e, dest)
  }
  try {
    const body = await e.FILES.get(privateKey(f.id), 'arrayBuffer')
    assert(
      body && body.byteLength === f.size && (await checksum(body)) === f.checksum,
      '原件无法核验，请稍后重试。',
      503,
    )
    await run(e, 'INSERT INTO cleanup(object,time) VALUES(?,?)', dest, t + 600000)
    await e.FILES.put(dest, body)
    const check = await e.FILES.get(dest, 'arrayBuffer')
    assert(
      check && check.byteLength === f.size && (await checksum(check)) === f.checksum,
      '副本暂未就绪，原版保持不变。',
      503,
    )
    const q = [
      st(
        e,
        "UPDATE files SET status='approved',publicId=? WHERE id=? AND ref=? AND shared=1 AND status='pending' AND expires>?",
        pid,
        f.id,
        f.ref,
        now() + 3000,
      ),
      expectChange(e),
      st(
        e,
        'INSERT INTO publications(id,source,owner,name,size,type,kind,license,time,title,description,checksum) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)',
        pid,
        f.id,
        f.owner,
        f.name,
        f.size,
        f.type,
        spec.kind,
        spec.license,
        t,
        spec.title,
        spec.description,
        f.checksum,
      ),
      st(e, 'DELETE FROM storage_reservation WHERE id=?', pid),
      st(e, 'DELETE FROM cleanup WHERE object=?', dest),
    ]
    return { q, abort, id: pid }
  } catch (x) {
    await abort()
    throw x
  }
}
export async function reviewResource(c: Ctx) {
  const e = c.env,
    u = c.get('actor'),
    b = c.get('payload'),
    fid = key(b.id),
    decision = choose(b.action, ['approve', 'return']),
    reason = text(b.reason, 800, 2)
  const f = await one(
    e,
    "SELECT * FROM files WHERE id=? AND purpose='mail' AND status='pending' AND shared=1 AND expires>?",
    fid,
    now(),
  )
  assert(f, conflict, 409)
  const pass = decision === 'approve'
  const title = pass ? line(b.title, 90, 2) : ''
  const copy = pass
    ? await copyApproved(e, f, { kind: 'resource', title, description: f.note, license: f.license })
    : null
  try {
    const q = copy
      ? copy.q
      : [
          st(e, "UPDATE files SET status='returned' WHERE id=? AND status='pending'", fid),
          expectChange(e),
        ]
    q.push(
      audit(e, u.id, 'resource', fid, pass ? '发布模板' : '退回模板', reason),
      notify(
        e,
        f.owner,
        (pass ? '模板审核通过。' : '模板已退回。') + reason,
        copy ? 'resource/' + copy.id : 'me?tab=mail',
      ),
    )
    await e.DB.batch(q)
  } catch (x) {
    if (copy && !(await one(e, 'SELECT 1 FROM publications WHERE id=?', copy.id))) await copy.abort()
    throw x
  }
  return c.json({ ok: true, id: copy?.id })
}
