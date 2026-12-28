import {
  type Ctx,
  now,
  id,
  all,
  assert,
  one,
  st,
  key,
  line,
  text,
  choose,
  notFound,
  audit,
  notify,
  expectChange,
} from './base'
import { queueCleanup, purge } from './files'
export async function moderate(c: Ctx) {
  const b = c.get('payload'),
    e = c.env,
    u = c.get('actor')
  const reason = text(b.reason, 800, 2),
    reportId = b.report ? key(b.report) : ''
  const r = reportId ? await one(e, 'SELECT * FROM reports WHERE id=? AND closed=0', reportId) : null
  if (reportId) assert(r, notFound, 404)
  const kind = choose(r?.kind || b.kind, ['post', 'reply', 'resource', 'news', 'project'])
  const target = key(r?.target || b.target)
  const action = choose(b.action, reportId ? ['remove', 'dismiss'] : ['remove'])
  const q = [audit(e, u.id, kind, target, action === 'remove' ? '下架' : '保留', reason)]
  const storage: string[] = []
  if (r)
    q.push(
      st(e, 'UPDATE reports SET closed=1 WHERE id=? AND closed=0', r.id),
      expectChange(e),
      notify(
        e,
        r.owner,
        '你的举报已完成核查。' + (action === 'remove' ? '相关内容已下架。' : '相关内容予以保留。'),
        'me?tab=notices',
      ),
    )
  if (action === 'remove') {
    const table = {
      post: 'posts',
      reply: 'replies',
      resource: 'publications',
      news: 'announcements',
      project: 'projects',
    }[kind]!
    const item = await one(e, 'SELECT * FROM ' + table + ' WHERE id=?', target)
    assert(item, notFound, 404)
    if (kind === 'resource') {
      assert(item.kind === 'resource', notFound, 404)
      q.push(st(e, 'UPDATE publications SET removed=1 WHERE id=?', target))
      storage.push('public:' + target)
    } else {
      assert(kind !== 'project' || target !== 'ld-skill', '首批索引需在源码中同步处理。')
      q.push(st(e, 'UPDATE ' + table + ' SET hidden=1 WHERE id=?', target))
      if (kind === 'project') {
        const pubs = await all(
          e,
          "SELECT p.id FROM publications p JOIN files f ON f.id=p.source JOIN versions v ON v.id=f.ref WHERE v.project=? AND p.kind='package' AND p.removed=0",
          target,
        )
        q.push(
          st(
            e,
            "UPDATE publications SET removed=1 WHERE kind='package' AND source IN(SELECT f.id FROM files f JOIN versions v ON v.id=f.ref WHERE v.project=?)",
            target,
          ),
        )
        storage.push(...pubs.map((p) => 'public:' + p.id))
      }
    }
    q.push(notify(e, item.owner, '你提交的一项内容已下架。' + reason, 'me?tab=notices'))
  }
  for (const k of storage) q.push(queueCleanup(e, k))
  await e.DB.batch(q)
  for (const k of storage.slice(0, 12)) await purge(e, k)
  return c.json({ ok: true })
}
