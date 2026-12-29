import { Hono } from 'hono'
import {
  type State,
  type Ctx,
  Failure,
  assert,
  notFound,
  conflict,
  capabilities,
  blocked,
  limit,
  one,
  parseBody,
  digest,
  local,
} from './base'
import { session, authRoute, consent, POLICY } from './auth'
import { catalog, thread, member, queue } from './read'
import {
  profile,
  marks,
  seen,
  post,
  reply,
  managePost,
  vote,
  changeStage,
  report,
  announce,
} from './community'
import {
  upload,
  submitMail,
  withdraw,
  removeMail,
  replyMail,
  download,
  reviewResource,
  maintenance,
} from './files'
import { draft, submitVersion, cancelVersion, reviewVersion, editBlurb } from './projects'
import { moderate } from './moderation'
const app = new Hono<State>()
app.onError((err, c) => {
  if (err instanceof Failure) return Response.json({ error: err.message }, { status: err.status })
  if (/UNIQUE constraint|CHECK constraint|preconditions/.test(err.message))
    return Response.json(
      { error: err.message.includes('profiles.alias') ? '该昵称已被使用。' : conflict },
      { status: 409 },
    )
  if (local(c.env)) console.warn('Local API failure', c.req.path, err.name, err.message.slice(0, 160))
  return Response.json({ error: '服务暂不可用。重试前请刷新核对操作结果。' }, { status: 503 })
})
// Set on the final response, including errors, OAuth redirects and file streams.
app.use('/api/*', async (c, next) => {
  await next()
  c.header('Cache-Control', 'private, no-store')
  c.header('X-Content-Type-Options', 'nosniff')
  c.header('Referrer-Policy', 'no-referrer')
  c.header('X-Frame-Options', 'DENY')
  c.header('Vary', 'Origin', { append: true })
  if (publicRead(c) && c.req.header('origin') === c.env.PAGES_ORIGIN)
    c.header('Access-Control-Allow-Origin', c.env.PAGES_ORIGIN)
})
function publicRead(c: Ctx) {
  const req = c.req
  return (
    req.method === 'GET' &&
    (req.path === '/api/catalog' ||
      req.path === '/api/health' ||
      req.path.startsWith('/api/thread/') ||
      req.path.startsWith('/api/public/'))
  )
}
app.use('/api/*', async (c, next) => {
  const req = c.req,
    env = c.env,
    origin = req.header('origin'),
    get = req.method === 'GET'
  const publicRoute = publicRead(c)
  assert(new URL(req.url).origin === env.SITE_ORIGIN, '请从研页的正式入口访问。', 403)
  const csrf = origin === env.SITE_ORIGIN
  if (!get)
    assert(
      req.method === 'POST' &&
        csrf &&
        (!req.header('sec-fetch-site') || req.header('sec-fetch-site') === 'same-origin'),
      '请从登录后的研页工作区操作。',
      403,
    )
  if (get && !publicRoute && origin && !req.path.startsWith('/api/auth/callback/'))
    assert(csrf, '请从研页工作区访问。', 403)
  if (req.path.startsWith('/api/auth/')) {
    if (!get && req.path !== '/api/auth/sign-out')
      await limit(
        env,
        'ip:' +
          (await digest(env.BETTER_AUTH_SECRET + '|' + (req.header('cf-connecting-ip') || 'local'))),
        40,
        60,
      )
    return authRoute(c)
  }
  if (publicRoute || (req.path === '/api/member' && get)) return next()
  const actor = await session(c)
  assert(actor, '请登录后再试。', 401)
  c.set('actor', actor)
  if (req.path.startsWith('/api/admin/')) assert(actor.admin, notFound, 404)
  if (!get) {
    await limit(env, 'actions:' + actor.id, 75, 60)
    if (req.path !== '/api/upload') c.set('payload', await parseBody(req.raw, 96000))
    if (req.path !== '/api/consent') {
      assert(
        await one(env, 'SELECT 1 FROM consent WHERE uid=? AND policy=?', actor.id, POLICY),
        '请先阅读并确认隐私与境外处理说明。',
        403,
      )
      if (
        ![
          '/api/withdraw',
          '/api/remove-mail',
          '/api/reports',
          '/api/cancel-version',
          '/api/seen',
          '/api/admin/moderate',
        ].includes(req.path)
      )
        assert(capabilities(env).posting, blocked, 503)
    }
  }
  if (
    (req.path === '/api/admin/queue' || req.path === '/api/upload' || Math.random() < 0.025) &&
    !local(env)
  )
    c.executionCtx.waitUntil(maintenance(env).catch(() => {}))
  return next()
})
app.get('/api/health', (c) => c.json({ app: 'folio', version: '1.0.0', access: capabilities(c.env) }))
app.get('/api/catalog', catalog)
app.get('/api/thread/:id', thread)
app.get('/api/member', member)
app.get('/api/public/:id', (c) => download(c, true))
app.get('/api/files/:id', (c) => download(c))
app.get('/api/admin/queue', queue)
app.post('/api/consent', consent)
app.post('/api/profile', profile)
app.post('/api/marks', marks)
app.post('/api/seen', seen)
app.post('/api/posts', post)
app.post('/api/replies', reply)
app.post('/api/manage-post', managePost)
app.post('/api/vote', vote)
app.post('/api/stage', changeStage)
app.post('/api/reports', report)
app.post('/api/announce', announce)
app.post('/api/upload', upload)
app.post('/api/submissions', submitMail)
app.post('/api/withdraw', withdraw)
app.post('/api/remove-mail', removeMail)
app.post('/api/drafts', draft)
app.post('/api/versions', submitVersion)
app.post('/api/blurb', editBlurb)
app.post('/api/cancel-version', cancelVersion)
app.post('/api/admin/version', reviewVersion)
app.post('/api/admin/resource', reviewResource)
app.post('/api/admin/reply', replyMail)
app.post('/api/admin/moderate', moderate)
app.all('/api/*', (c) => c.json({ error: '未找到接口。' }, 404))
app.get('*', (c) => c.env.ASSETS.fetch(c.req.raw))
export default app
