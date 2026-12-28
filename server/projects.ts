import {
  type Ctx,
  type Env,
  type Actor,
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
  record,
  notFound,
  notify,
  validProject,
  canManage,
  limit,
  audit,
  expectChange,
  guard,
  conflict,
  isBuiltin,
} from './base'
import { library, topics, urlOK, type Skill } from '../src/library'
import { cleanSlug, pinned, actionsInProse, sensitive } from '../src/contracts'
import { copyApproved, queueCleanup, purge } from './files'
import { notifyFollowers } from './community'
function secureLink(value: unknown, max = 1024) {
  const url = urlOK(line(value, max))
  assert(url, '请输入完整的 https 链接。')
  const dest = new URL(url)
  assert(
    !/^(?:localhost|127\.|0\.|192\.168\.|10\.|172\.(?:1[6-9]|2\d|3[01])\.|169\.254|\[)/i.test(
      dest.hostname,
    ) &&
      dest.hostname.includes('.') &&
      !dest.port,
    '请提供公开的项目网址。',
  )
  return url
}
export function parseVersion(data: unknown, slug: string, actor: Actor): Skill {
  const b = record(data),
    file = b.file ? key(b.file) : undefined
  assert(
    Array.isArray(b.topics) &&
      b.topics.length > 0 &&
      b.topics.every((v) => typeof v === 'string' && topics.includes(v)),
    '请选择写作任务。',
  )
  const source = secureLink(b.source)
  const download = file ? undefined : secureLink(b.download)
  if (download) {
    const host = new URL(download).hostname
    assert(
      (host !== 'github.com' && host !== 'raw.githubusercontent.com' && host !== 'codeload.github.com') ||
        pinned.test(download),
      'GitHub 安装包请使用固定提交的 ZIP 地址，可从公开 Release 导入。',
    )
  }
  const name = line(b.name, 64, 2)
  assert(
    slug === 'ld-skill' ? name === 'LD Skill' : !/^ld[- _]*skill$/i.test(name),
    '该名称保留给原始项目。',
  )
  return {
    id: slug,
    name,
    version: line(b.version, 48),
    source,
    license: line(b.license, 120),
    subtitle: line(b.subtitle, 80, 2),
    summary: text(b.summary, 1200, 6),
    use: text(b.use, 1600, 0),
    caseText: text(b.caseText, 2000, 3),
    prompt: text(b.prompt, 2200, 3),
    instructions: text(b.instructions, 2500, 3),
    notice: text(b.notice, 2400, 0),
    owner: actor.name,
    ownerId: actor.id,
    kind: slug === 'ld-skill' ? 'first' : 'member',
    topics: topics.filter((t) => (b.topics as string[]).includes(t)),
    file,
    download,
  }
}
function slugOf(v: unknown) {
  const slug = key(v)
  assert(
    cleanSlug.test(slug) && slug !== 'new' && (!isBuiltin(slug) || slug === 'ld-skill'),
    '项目短名须为 3 至 54 位小写字母、数字或连字符，首位为字母。',
  )
  return slug
}
export async function draft(c: Ctx) {
  const e = c.env,
    b = c.get('payload'),
    slug = key(b.id),
    u = c.get('actor')
  if (b.remove === true) {
    await run(e, 'DELETE FROM drafts WHERE id=? AND owner=?', slug, u.id)
    return c.json({ ok: true })
  }
  const d = record(b.data)
  const raw = JSON.stringify(d)
  assert(
    raw.length < 24000 &&
      typeof d.name === 'string' &&
      typeof d.id === 'string' &&
      Array.isArray(d.topics),
    '草稿过长或缺少项目名称。',
  )
  await run(
    e,
    'INSERT INTO drafts(owner,id,data,time) VALUES(?,?,?,?) ON CONFLICT(owner,id) DO UPDATE SET data=excluded.data,time=excluded.time',
    u.id,
    slug,
    raw,
    now(),
  )
  return c.json({ ok: true })
}
async function seed(e: Env, u: Actor, slug: string) {
  const found = await one(e, 'SELECT owner FROM projects WHERE id=?', slug)
  if (found) {
    assert(found.owner === u.id, '该项目已有维护者，请使用其他短名。', 403)
    return
  }
  if (slug === 'ld-skill') {
    assert(u.admin, notFound, 404)
    const v = id()
    await e.DB.batch([
      st(e, 'INSERT INTO projects(id,owner,active,published) VALUES(?,?,?,?)', slug, u.id, v, now()),
      st(
        e,
        "INSERT INTO versions(id,project,owner,data,decision,reviewer,decided,time) VALUES(?,?,?,?,'approved',?,?,?)",
        v,
        slug,
        u.id,
        JSON.stringify(library[0]),
        u.id,
        now(),
        now(),
      ),
    ])
  } else await run(e, 'INSERT INTO projects(id,owner) VALUES (?,?)', slug, u.id)
}
export async function submitVersion(c: Ctx) {
  const b = c.get('payload'),
    u = c.get('actor'),
    e = c.env,
    slug = slugOf(b.id)
  assert(b.agreed === true, '请确认你有权提交和公开这些材料。')
  const v = parseVersion(b.data, slug, u),
    vid = id(),
    t = now()
  await limit(e, 'versions:' + u.id, 16, 86400)
  await seed(e, u, slug)
  const p = await one(
    e,
    'SELECT p.*,v.data AS current FROM projects p LEFT JOIN versions v ON v.id=p.active WHERE p.id=?',
    slug,
  )
  assert(p && !p.hidden && p.owner === u.id, notFound, 404)
  assert(Number(b.revision || 0) === p.revision, '已有其他改动，请刷新并重新核对新版。', 409)
  assert(
    !(await one(e, "SELECT id FROM versions WHERE project=? AND decision='pending'", slug)),
    '已存在待审版本。请先撤回或等待审核。',
    409,
  )
  const old: Skill | null = p.current ? JSON.parse(p.current) : null
  if (old && p.about) Object.assign(old, JSON.parse(p.about))
  if (old?.file && !v.file && v.download?.startsWith(e.SITE_ORIGIN + '/api/public/')) {
    const pub = await one(
      e,
      "SELECT id FROM publications WHERE source=? AND kind='package' AND removed=0",
      old.file,
    )
    if (pub && v.download === e.SITE_ORIGIN + '/api/public/' + pub.id) {
      v.file = old.file
      delete v.download
    }
  }
  assert(
    !v.download || !v.download.startsWith(e.SITE_ORIGIN + '/'),
    '请上传新的 ZIP 文件或保留原安装包。',
  )
  const same = old && sensitive.every((k) => JSON.stringify(old[k] || '') === JSON.stringify(v[k] || ''))
  const ordinary = same && old?.notice === v.notice && !actionsInProse.test(v.summary + ' ' + v.subtitle)
  const q = [
    guard(
      e,
      "EXISTS(SELECT 1 FROM projects WHERE id=? AND owner=? AND revision=? AND hidden=0) AND NOT EXISTS(SELECT 1 FROM versions WHERE project=? AND decision='pending')",
      slug,
      u.id,
      p.revision,
      slug,
    ),
  ]
  if (ordinary) {
    q.push(
      st(
        e,
        'UPDATE projects SET about=?,revision=revision+1 WHERE id=?',
        JSON.stringify({ summary: v.summary, subtitle: v.subtitle }),
        slug,
      ),
      audit(e, u.id, 'project', slug, '更新介绍', ''),
    )
  } else {
    assert(v.notice, '请补充本次发布说明。')
    if (v.file && v.file !== old?.file)
      q.push(
        st(
          e,
          "UPDATE files SET ref=?,status='pending',shared=1,license=? WHERE id=? AND owner=? AND status='staged' AND ref IS NULL AND expires>? AND purpose='package'",
          vid,
          v.license,
          v.file,
          u.id,
          t,
        ),
        expectChange(e),
      )
    q.push(
      st(
        e,
        'INSERT INTO versions(id,project,owner,data,base,time) VALUES(?,?,?,?,?,?)',
        vid,
        slug,
        u.id,
        JSON.stringify(v),
        p.active ?? null,
        t,
      ),
    )
  }
  if (b.draft) q.push(st(e, 'DELETE FROM drafts WHERE owner=? AND id=?', u.id, key(b.draft)))
  await e.DB.batch(q)
  return c.json({
    id: slug,
    decision: ordinary ? 'published' : 'pending',
    version: ordinary ? p.active : vid,
  })
}
export async function editBlurb(c: Ctx) {
  const b = c.get('payload'),
    u = c.get('actor'),
    e = c.env,
    slug = slugOf(b.id)
  const summary = text(b.summary, 1200, 6),
    subtitle = line(b.subtitle, 80, 2)
  assert(!actionsInProse.test(summary + ' ' + subtitle), '涉及地址或命令的更新请提交新版。')
  if (slug === 'ld-skill' && u.admin) await seed(e, u, slug)
  const rev = Number(b.revision || 0)
  await e.DB.batch([
    st(
      e,
      "UPDATE projects SET about=?,revision=revision+1 WHERE id=? AND active IS NOT NULL AND owner=? AND hidden=0 AND revision=? AND NOT EXISTS(SELECT 1 FROM versions WHERE project=? AND decision='pending')",
      JSON.stringify({ summary, subtitle }),
      slug,
      u.id,
      rev,
      slug,
    ),
    expectChange(e),
    audit(e, u.id, 'project', slug, '更新介绍', ''),
  ])
  return c.json({ ok: true })
}
export async function cancelVersion(c: Ctx) {
  const b = c.get('payload'),
    e = c.env,
    u = c.get('actor'),
    v = key(b.id)
  const row = await one(
    e,
    "SELECT * FROM versions WHERE id=? AND owner=? AND decision='pending'",
    v,
    u.id,
  )
  assert(row, notFound, 404)
  const q = [
    st(
      e,
      "UPDATE versions SET decision='withdrawn',decided=? WHERE id=? AND decision='pending'",
      now(),
      v,
    ),
    expectChange(e),
  ]
  const attachment = await one(
    e,
    "SELECT id FROM files WHERE ref=? AND purpose='package' AND status='pending'",
    v,
  )
  if (attachment)
    q.push(
      st(e, "UPDATE files SET status='withdrawn',shared=0,checksum=NULL WHERE id=?", attachment.id),
      queueCleanup(e, 'private:' + attachment.id),
    )
  await e.DB.batch(q)
  if (attachment) await purge(e, 'private:' + attachment.id)
  return c.json({ ok: true })
}
export async function reviewVersion(c: Ctx) {
  const b = c.get('payload'),
    e = c.env,
    u = c.get('actor'),
    vid = key(b.id),
    action = choose(b.action, ['approve', 'return', 'rollback']),
    reason = text(b.reason, 950, 2),
    t = now(),
    rollback = action === 'rollback'
  const v = await one(
    e,
    'SELECT v.*,p.active,p.hidden,p.revision FROM versions v JOIN projects p ON p.id=v.project WHERE v.id=?',
    vid,
  )
  assert(
    v &&
      !v.hidden &&
      (rollback
        ? v.decision === 'approved' && v.active !== vid
        : v.decision === 'pending' && v.active === v.base),
    conflict,
    409,
  )
  const data = JSON.parse(v.data) as Skill,
    slug = v.project
  const q = [
    guard(
      e,
      'EXISTS(SELECT 1 FROM projects WHERE id=? AND hidden=0 AND revision=? AND active IS ?)',
      slug,
      v.revision,
      v.active ?? null,
    ),
    audit(
      e,
      u.id,
      'version',
      vid,
      rollback ? '回退版本' : action === 'approve' ? '批准版本' : '退回版本',
      reason,
    ),
  ]
  if (!rollback)
    q.push(
      st(
        e,
        "UPDATE versions SET decision=?,decided=?,reviewer=?,feedback=? WHERE id=? AND decision='pending'",
        action === 'approve' ? 'approved' : 'returned',
        t,
        u.id,
        reason,
        vid,
      ),
      expectChange(e),
    )
  else q.push(guard(e, "NOT EXISTS(SELECT 1 FROM versions WHERE project=? AND decision='pending')", slug))
  if (action === 'return') {
    q.push(
      st(
        e,
        "UPDATE files SET status='returned',shared=0 WHERE ref=? AND purpose='package' AND status='pending'",
        vid,
      ),
      notify(e, v.owner, '版本已退回。' + reason, 'studio/' + slug + '?revise=' + vid),
    )
    await e.DB.batch(q)
    return c.json({ ok: true })
  }
  assert(b.checked === true, '请先核对来源、许可、指令、下载和安装行为。')
  let copy: Awaited<ReturnType<typeof copyApproved>> | undefined
  if (data.file) {
    const existing = await one(
      e,
      "SELECT * FROM publications WHERE kind='package' AND source=? AND owner=? AND removed=0",
      data.file,
      v.owner,
    )
    if (existing) {
      const ready = await e.FILES.get('public:' + existing.id, 'stream')
      assert(ready, '旧版安装包当前不可用。', 503)
      await ready.cancel()
    } else {
      assert(!rollback, '指定的历史版本已不可用。', 409)
      const f = await one(
        e,
        "SELECT * FROM files WHERE id=? AND ref=? AND owner=? AND purpose='package'",
        data.file,
        vid,
        v.owner,
      )
      copy = await copyApproved(e, f, {
        kind: 'package',
        title: data.name,
        description: data.subtitle,
        license: data.license,
      })
      q.push(...copy.q)
    }
  } else {
    assert(data.download, '缺少下载材料。')
    if (pinned.test(data.download)) {
      const r = await fetch(data.download, {
        method: 'HEAD',
        redirect: 'manual',
        headers: { 'User-Agent': 'Yanye-Folio' },
        signal: AbortSignal.timeout(9000),
      })
      assert(r.ok, '当前无法核实 GitHub 安装包，旧版本保持不变。', 503)
    }
  }
  const release = id(),
    title = data.name + (rollback ? ' 已回退至 ' : ' 发布 ') + data.version
  q.push(
    st(
      e,
      'UPDATE projects SET active=?,about=NULL,published=?,revision=revision+1 WHERE id=?',
      vid,
      t,
      slug,
    ),
    st(
      e,
      'INSERT INTO announcements(id,owner,project,title,body,version,time) VALUES(?,?,?,?,?,?,?)',
      release,
      v.owner,
      slug,
      title,
      rollback ? '已恢复之前审核通过的版本，安装入口同步更新。' : data.notice || data.summary,
      data.version,
      t,
    ),
    notify(e, v.owner, title + '。' + reason, 'skill/' + slug),
    notifyFollowers(e, v.owner, slug),
  )
  try {
    await e.DB.batch(q)
  } catch (err) {
    if (copy && !(await one(e, 'SELECT 1 FROM publications WHERE id=?', copy.id))) await copy.abort()
    throw err
  }
  return c.json({ ok: true, id: slug, release })
}
