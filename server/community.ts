import {
  type Ctx,
  type Env,
  assert,
  one,
  all,
  run,
  st,
  id,
  now,
  key,
  text,
  line,
  choose,
  notFound,
  notify,
  validProject,
  canManage,
  limit,
  audit,
} from './base'
import { categories, library } from '../src/library'

export const stages = ['待讨论', '计划中', '进行中', '已发布', '暂缓']
export async function profile(c: Ctx) {
  const b = c.get('payload'),
    a = c.get('actor'),
    name = line(b.name, 24, 2)
  assert(
    !/[@\/\\<>]|管理员|站长|官方|管理员|admin|moderator|研页|folio|kim383706382/i.test(name),
    '昵称请勿包含邮箱、特殊字符或管理身份。',
  )
  await run(
    c.env,
    'UPDATE profiles SET alias=?,credits=? WHERE uid=?',
    name,
    Number(b.credits === true),
    a.id,
  )
  return c.json({ ok: true })
}
export async function marks(c: Ctx) {
  const b = c.get('payload'),
    a = c.get('actor'),
    e = c.env
  const target = line(b.target, 130),
    kind = choose(b.kind, ['save', 'follow'])
  assert(
    kind === 'follow' ? /^[\w-]+$/.test(target) : /^(skill|case|thread|resource)\/[\w-]+$/.test(target),
  )
  if (b.enabled === true) {
    if (kind === 'follow')
      assert(
        library.some((x) => x.owner === target) ||
          (await one(
            e,
            'SELECT uid FROM profiles WHERE uid=? AND (credits=1 OR EXISTS(SELECT 1 FROM projects WHERE owner=uid AND active IS NOT NULL AND hidden=0))',
            target,
          )),
        notFound,
        404,
      )
    await run(
      e,
      'INSERT OR IGNORE INTO marks(owner,kind,target,time) VALUES(?,?,?,?)',
      a.id,
      kind,
      target,
      now(),
    )
  } else await run(e, 'DELETE FROM marks WHERE owner=? AND kind=? AND target=?', a.id, kind, target)
  return c.json({ ok: true })
}
export async function seen(c: Ctx) {
  const actor = c.get('actor')
  await run(c.env, 'UPDATE notifications SET seen=1 WHERE owner=? AND seen=0', actor.id)
  return c.json({ ok: true })
}
export async function post(c: Ctx) {
  const b = c.get('payload'),
    u = c.get('actor'),
    e = c.env,
    p = b.project ? key(b.project) : '',
    subject = line(b.subject, 108, 3),
    body = text(b.body, 6000, 5),
    category = choose(b.category, categories)
  const token = key(b.token)
  const prior = await one(e, 'SELECT result FROM requests WHERE id=? AND owner=?', token, u.id)
  if (prior) return c.json({ id: prior.result })
  await limit(e, 'post:' + u.id, 8, 3600)
  assert(await validProject(e, p), notFound, 404)
  const pid = id()
  await e.DB.batch([
    st(e, 'INSERT INTO requests(owner,id,result,time) VALUES(?,?,?,?)', u.id, token, pid, now()),
    st(
      e,
      'INSERT INTO posts(id,owner,project,subject,body,category,time,stage) VALUES (?,?,?,?,?,?,?,?)',
      pid,
      u.id,
      p,
      subject,
      body,
      category,
      now(),
      category === '功能建议' ? stages[0] : '',
    ),
  ])
  return c.json({ id: pid })
}
export async function reply(c: Ctx) {
  const b = c.get('payload'),
    u = c.get('actor'),
    e = c.env,
    p = key(b.post),
    body = text(b.body, 4000),
    token = key(b.token)
  const prior = await one(e, 'SELECT result FROM requests WHERE id=? AND owner=?', token, u.id)
  if (prior) return c.json({ id: prior.result })
  await limit(e, 'reply:' + u.id, 35, 3600)
  const row = await one(e, 'SELECT owner FROM posts WHERE id=? AND hidden=0', p)
  assert(row, notFound, 404)
  const rid = id(),
    q = [
      st(e, 'INSERT INTO requests(owner,id,result,time) VALUES(?,?,?,?)', u.id, token, rid, now()),
      st(e, 'INSERT INTO replies(id,owner,post,body,time) VALUES(?,?,?,?,?)', rid, u.id, p, body, now()),
    ]
  if (row.owner !== u.id) q.push(notify(e, row.owner, '你的帖子收到一条回复。', 'thread/' + p))
  await e.DB.batch(q)
  return c.json({ id: rid })
}
export async function managePost(c: Ctx) {
  const b = c.get('payload'),
    u = c.get('actor'),
    e = c.env,
    target = key(b.id)
  const table = choose(b.kind, ['post', 'reply']) === 'post' ? 'posts' : 'replies'
  const r =
    b.hide === true
      ? await run(
          e,
          'UPDATE ' + table + ' SET hidden=1 WHERE id=? AND owner=? AND hidden=0',
          target,
          u.id,
        )
      : await run(
          e,
          'UPDATE ' + table + ' SET body=?,edited=? WHERE id=? AND owner=? AND hidden=0',
          text(b.body, table === 'posts' ? 6000 : 4000),
          now(),
          target,
          u.id,
        )
  assert(r.meta.changes, notFound, 404)
  return c.json({ ok: true })
}
export async function vote(c: Ctx) {
  const { post, enabled } = c.get('payload'),
    u = c.get('actor'),
    e = c.env,
    p = key(post)
  assert(await one(e, "SELECT 1 FROM posts WHERE id=? AND stage<>'' AND hidden=0", p), notFound, 404)
  if (enabled === true) await run(e, 'INSERT OR IGNORE INTO votes(owner,post) VALUES(?,?)', u.id, p)
  else await run(e, 'DELETE FROM votes WHERE owner=? AND post=?', u.id, p)
  return c.json({ ok: true })
}
export async function changeStage(c: Ctx) {
  const b = c.get('payload'),
    u = c.get('actor'),
    e = c.env,
    p = key(b.post),
    stage = choose(b.stage, stages)
  const row = await one(e, "SELECT owner,project FROM posts WHERE id=? AND stage<>'' AND hidden=0", p)
  assert(row && (await canManage(e, u, row.project)), notFound, 404)
  const resolution = stage === '已发布' ? key(b.resolution) : ''
  if (resolution)
    assert(
      await one(
        e,
        'SELECT 1 FROM announcements WHERE id=? AND project=? AND hidden=0',
        resolution,
        row.project,
      ),
      '请选择对应的发布记录。',
    )
  const q = [
    st(e, 'UPDATE posts SET stage=?,resolution=? WHERE id=?', stage, resolution, p),
    audit(e, u.id, 'post', p, '更新路线图', stage),
  ]
  if (row.owner !== u.id)
    q.push(notify(e, row.owner, '你的建议进度更新为「' + stage + '」。', 'thread/' + p))
  await e.DB.batch(q)
  return c.json({ ok: true })
}
export async function report(c: Ctx) {
  const b = c.get('payload'),
    u = c.get('actor'),
    e = c.env
  const kind = choose(b.kind, ['post', 'reply', 'resource', 'project', 'news']),
    target = key(b.target),
    body = text(b.body, 1600, 4)
  await limit(e, 'report:' + u.id, 8, 3600)
  const tables: Record<string, string> = {
    post: 'posts',
    reply: 'replies',
    resource: 'publications',
    project: 'projects',
    news: 'announcements',
  }
  assert(await one(e, 'SELECT 1 FROM ' + tables[kind] + ' WHERE id=?', target), notFound, 404)
  await run(
    e,
    'INSERT INTO reports(id,owner,kind,target,body,time) VALUES (?,?,?,?,?,?)',
    id(),
    u.id,
    kind,
    target,
    body,
    now(),
  )
  return c.json({ ok: true })
}
export function notifyFollowers(e: Env, uid: string, project: string) {
  return st(
    e,
    "INSERT INTO notifications(owner,message,target,time) SELECT DISTINCT owner,?,?,? FROM marks WHERE kind='follow' AND (target=? OR target=?) AND owner<>?",
    '你关注的作者发布了更新。',
    'updates?project=' + project,
    now(),
    uid,
    project === 'ld-skill' ? library[0].owner : uid,
    uid,
  )
}
export async function announce(c: Ctx) {
  const b = c.get('payload'),
    e = c.env,
    u = c.get('actor'),
    project = b.project ? key(b.project) : ''
  assert(await canManage(e, u, project), notFound, 404)
  const title = line(b.title, 100, 2),
    body = text(b.body, 3500, 4)
  assert(
    !/https?:|www\.|[\x60]|\b(curl|wget|pip|npm|bash|powershell|sudo)\b/i.test(title + ' ' + body),
    '涉及地址或命令的更新，请通过版本审核提交。',
  )
  const a = id(),
    q = [
      st(
        e,
        'INSERT INTO announcements(id,owner,project,title,body,time) VALUES(?,?,?,?,?,?)',
        a,
        u.id,
        project,
        title,
        body,
        now(),
      ),
      audit(e, u.id, 'news', a, '发布公告', title),
    ]
  if (project) q.push(notifyFollowers(e, u.id, project))
  await e.DB.batch(q)
  return c.json({ ok: true, id: a })
}
