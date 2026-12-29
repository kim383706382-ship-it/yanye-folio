import {
  type Ctx,
  type Env,
  type Actor,
  st,
  one,
  all,
  now,
  assert,
  notFound,
  capabilities,
  key,
} from './base'
import { session, POLICY } from './auth'
import type { Skill } from '../src/library'
import { library } from '../src/library'
const first = library[0]
const postSql =
  'SELECT p.id,p.subject,p.body,p.project,p.category,p.time,p.stage,p.resolution,p.edited,pr.uid AS authorId,pr.alias AS author,(SELECT count(*) FROM replies r WHERE r.post=p.id AND r.hidden=0) AS replies,(SELECT count(*) FROM votes v WHERE v.post=p.id) AS votes FROM posts p JOIN profiles pr ON p.owner=pr.uid WHERE p.hidden=0'
const fileCols = 'id,name,size,type,status,shared,license,note,publicId,ref,expires'
export function decorateFiles(files: any[]) {
  const t = now()
  // A restored database can predate the last cleanup. Never send stale private
  // filenames or notes, even on the first read before maintenance has run.
  return files.map((f) => {
    const withdrawn = f.status === 'withdrawn'
    if (!withdrawn && f.status !== 'expired' && f.expires > t) return f
    return {
      ...f,
      name: withdrawn ? '已撤回' : '原件已到期',
      note: '',
      status: withdrawn || f.status === 'approved' || f.status === 'published' ? f.status : 'expired',
    }
  })
}
export function decorateVersions(rows: any[]) {
  return rows.map((row) => ({ ...row, data: JSON.parse(row.data) }))
}
export function publicProject(e: Env, row: any) {
  const data = JSON.parse(row.data) as Skill
  if (row.about) Object.assign(data, JSON.parse(row.about))
  delete data.file
  if (row.publicId) data.download = e.SITE_ORIGIN + '/api/public/' + row.publicId
  const firstParty = row.id === 'ld-skill'
  return {
    ...data,
    owner: firstParty ? first.owner : row.author,
    ownerId: firstParty ? first.owner : row.owner,
    kind: firstParty ? 'first' : 'member',
    updated: row.published,
    revision: row.revision,
  }
}
export const projectQuery =
  "SELECT p.id,p.owner,p.about,p.published,p.revision,v.data,pr.alias AS author,pub.id AS publicId FROM projects p JOIN profiles pr ON pr.uid=p.owner JOIN versions v ON p.active=v.id AND v.decision='approved' LEFT JOIN publications pub ON pub.source=json_extract(v.data,'$.file') AND pub.kind='package' AND pub.removed=0 WHERE p.hidden=0"
const contributionQuery = `SELECT pr.uid AS id,pr.alias AS name,COUNT(*) AS total FROM profiles pr JOIN (
  SELECT owner FROM posts WHERE hidden=0 UNION ALL
  SELECT r.owner FROM replies r JOIN posts p ON p.id=r.post AND p.hidden=0 WHERE r.hidden=0 UNION ALL
  SELECT owner FROM publications WHERE removed=0 AND kind='resource' UNION ALL
  SELECT owner FROM projects WHERE hidden=0 AND active IS NOT NULL
 ) x ON x.owner=pr.uid WHERE pr.credits=1 GROUP BY pr.uid ORDER BY total DESC,pr.created LIMIT 50`
export async function catalog(c: Ctx) {
  const e = c.env
  const [p, t, f, n, a] = (
    await e.DB.batch<any>([
      st(e, projectQuery + ' ORDER BY p.published DESC LIMIT 250'),
      st(e, postSql + ' ORDER BY p.time DESC LIMIT 200'),
      st(
        e,
        "SELECT r.id,r.title,r.type,r.description AS desc,r.license,r.time AS date,pr.alias AS author FROM publications r JOIN profiles pr ON r.owner=pr.uid WHERE r.removed=0 AND r.kind='resource' ORDER BY r.time DESC LIMIT 250",
      ),
      st(
        e,
        "SELECT a.id,a.project,a.title,a.body,a.time,a.version FROM announcements a WHERE a.hidden=0 AND (a.project='' OR a.project='ld-skill' OR EXISTS(SELECT 1 FROM projects p WHERE p.id=a.project AND p.hidden=0 AND p.active IS NOT NULL)) ORDER BY a.time DESC LIMIT 250",
      ),
      st(e, contributionQuery),
    ])
  ).map((x) => x.results)
  return c.json({
    projects: p.map((row) => publicProject(e, row)),
    posts: t,
    files: f.map((row) => ({ ...row, href: e.SITE_ORIGIN + '/api/public/' + row.id })),
    news: n,
    contributors: a,
    access: capabilities(e),
  })
}
export async function thread(c: Ctx) {
  const id = key(c.req.param('id')),
    e = c.env
  const [p, r] = await e.DB.batch([
    st(e, postSql + ' AND p.id=?', id),
    st(
      e,
      'SELECT r.id,r.body,r.time,r.edited,pr.alias AS author,pr.uid AS authorId FROM replies r JOIN profiles pr ON r.owner=pr.uid WHERE r.post=? AND r.hidden=0 ORDER BY r.time ASC LIMIT 500',
      id,
    ),
  ])
  assert(p.results.length > 0, notFound, 404)
  return c.json({ post: p.results[0], comments: r.results })
}
export async function member(c: Ctx) {
  const actor = await session(c)
  if (!actor) return c.json({ user: null })
  const e = c.env,
    u = actor.id
  const [m, n, s, f, v, b, d, consented] = (
    await e.DB.batch<any>([
      st(e, 'SELECT kind,target FROM marks WHERE owner=? ORDER BY time DESC', u),
      st(
        e,
        'SELECT id,message,target,time,seen FROM notifications WHERE owner=? ORDER BY time DESC LIMIT 80',
        u,
      ),
      st(
        e,
        'SELECT id,subject,body,time,reply FROM submissions WHERE owner=? ORDER BY time DESC LIMIT 100',
        u,
      ),
      st(
        e,
        'SELECT ' +
          fileCols +
          " FROM files WHERE owner=? AND purpose='mail' AND ref IS NOT NULL ORDER BY time",
        u,
      ),
      st(
        e,
        'SELECT v.id,v.project,v.data,v.time,v.decision,v.feedback,p.active=v.id AS active FROM versions v JOIN projects p ON p.id=v.project WHERE v.owner=? ORDER BY v.time DESC LIMIT 150',
        u,
      ),
      st(e, 'SELECT post FROM votes WHERE owner=?', u),
      st(e, 'SELECT id,data FROM drafts WHERE owner=? ORDER BY time DESC LIMIT 60', u),
      st(e, 'SELECT policy FROM consent WHERE uid=? AND policy=?', u, POLICY),
    ])
  ).map((x) => x.results)
  return c.json({
    user: {
      ...actor,
      accepted: !!consented.length,
      marks: m,
      notices: n,
      submissions: s.map((r) => ({ ...r, files: decorateFiles(f.filter((x) => x.ref === r.id)) })),
      versions: decorateVersions(v),
      votes: b.map((x) => x.post),
      drafts: decorateVersions(d),
    },
  })
}
export async function queue(c: Ctx) {
  const e = c.env
  const [v, s, f, reports, hist, decisions, packages, resources] = (
    await e.DB.batch<any>([
      st(
        e,
        "SELECT v.id,v.time,v.data,v.project,pr.alias AS author FROM versions v JOIN profiles pr ON v.owner=pr.uid WHERE v.decision='pending' ORDER BY v.time LIMIT 150",
      ),
      st(
        e,
        'SELECT s.id,s.subject,s.body,s.reply,s.time,pr.alias AS author FROM submissions s JOIN profiles pr ON s.owner=pr.uid ORDER BY s.time DESC LIMIT 150',
      ),
      st(
        e,
        'SELECT ' + fileCols + " FROM files WHERE purpose='mail' AND ref IS NOT NULL ORDER BY time DESC",
      ),
      st(
        e,
        'SELECT r.id,r.kind,r.target,r.body,r.time,(SELECT post FROM replies x WHERE x.id=r.target) AS parent,pr.alias AS author FROM reports r JOIN profiles pr ON pr.uid=r.owner WHERE closed=0 ORDER BY time LIMIT 150',
      ),
      st(
        e,
        "SELECT v.id,v.time,v.project,v.data,v.decision,v.feedback,pr.alias AS author,p.active=v.id AS active,p.hidden FROM versions v JOIN profiles pr ON v.owner=pr.uid JOIN projects p ON p.id=v.project WHERE v.decision='approved' ORDER BY v.decided DESC LIMIT 250",
      ),
      st(
        e,
        'SELECT d.id,d.time,d.kind,d.target,d.action,d.reason,pr.alias AS reviewer FROM decisions d JOIN profiles pr ON pr.uid=d.reviewer ORDER BY d.time DESC LIMIT 100',
      ),
      st(
        e,
        'SELECT ' +
          fileCols +
          " FROM files WHERE purpose='package' AND ref IS NOT NULL ORDER BY time DESC LIMIT 500",
      ),
      st(
        e,
        "SELECT f.id,f.name,f.note,f.type,f.size,f.license,f.expires,pr.alias AS author FROM files f JOIN profiles pr ON f.owner=pr.uid WHERE f.status='pending' AND f.shared=1 AND f.expires>? AND purpose='mail' ORDER BY f.time LIMIT 150",
        now(),
      ),
    ])
  ).map((x) => x.results)
  return c.json({
    versions: decorateVersions(v),
    submissions: s.map((r) => ({ ...r, files: decorateFiles(f.filter((x) => x.ref === r.id)) })),
    reports,
    history: decorateVersions(hist),
    decisions,
    packages: decorateFiles(packages),
    resources,
  })
}
