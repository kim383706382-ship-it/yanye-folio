// All network calls from this disposable worker end at the local stub below.
// No production database, provider, secret, mailbox or live origin is used.
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { createRequire } from 'node:module'
import { Miniflare, convertV4MiniflareOptions, Response as StubResponse } from 'miniflare'

const { unstable_splitSqlQuery: split } = createRequire(import.meta.url)('wrangler')
const out = mkdtempSync(join(tmpdir(), 'folio-identity-test-'))
let sandbox
const host = 'https://folio.example.test',
  pages = 'https://folio-pages.example.test'
const callback = host + '/api/auth/callback/github'
let profile = 101,
  verified = true,
  email = 'owner@example.test',
  mailAccepted = true,
  lastOTP
const outgoing = []
async function outbound(req) {
  const url = new URL(req.url)
  outgoing.push(url.host + url.pathname)
  if (req.url === 'https://github.com/login/oauth/access_token' && req.method === 'POST') {
    return StubResponse.json({ access_token: 'local-example-token', token_type: 'bearer', scope: '' })
  }
  if (req.url === 'https://api.github.com/user') {
    return StubResponse.json({
      id: profile,
      login: 'example',
      name: 'Sample',
      email: null,
      avatar_url: null,
    })
  }
  if (req.url === 'https://api.github.com/user/emails')
    return StubResponse.json([{ email, primary: true, verified }])
  if (req.url === 'https://api.brevo.com/v3/smtp/email' && req.method === 'POST') {
    const body = await req.json()
    assert.equal(body.to.length, 1)
    assert(body.to[0].email.endsWith('@example.test'))
    lastOTP = body.textContent.match(/\b\d{6}\b/)?.[0]
    return StubResponse.json(mailAccepted ? { messageId: 'example' } : { message: 'unavailable' }, {
      status: mailAccepted ? 201 : 503,
    })
  }
  return new StubResponse('Unexpected provider', { status: 400 })
}
let browserNumber = 0
function browser() {
  const testAddress = '192.0.2.' + ++browserNumber
  const cookies = new Map()
  async function send(path, data, headers = {}) {
    const r = await sandbox.dispatchFetch(host + '/api' + path, {
      method: data ? 'POST' : 'GET',
      redirect: 'manual',
      headers: {
        ...(data
          ? { 'content-type': 'application/json', origin: host, 'sec-fetch-site': 'same-origin' }
          : {}),
        'cf-connecting-ip': testAddress,
        cookie: Array.from(cookies)
          .map(([name, value]) => name + '=' + value)
          .join('; '),
        ...headers,
      },
      body: data ? JSON.stringify(data) : undefined,
    })
    assert.match(r.headers.get('cache-control') || '', /no-store/, path + ' should never be cached')
    assert.equal(r.headers.get('x-content-type-options'), 'nosniff')
    assert.equal(r.headers.get('x-frame-options'), 'DENY')
    assert.equal(r.headers.get('referrer-policy'), 'no-referrer')
    assert.match(r.headers.get('vary') || '', /Origin/i)
    for (const line of r.headers.getSetCookie()) {
      const name = line.slice(0, line.indexOf('=')),
        val = line.split(';')[0].slice(name.length + 1)
      if (val) {
        assert.match(line, /HttpOnly/i)
        assert.match(line, /;\s*Secure/i)
        cookies.set(name, val)
      } else cookies.delete(name)
    }
    return r
  }
  async function start(next) {
    const r = await send('/auth/sign-in/social', { provider: 'github', consent: true, next })
    assert.equal(r.status, 200)
    const url = new URL((await r.json()).url)
    assert.equal(url.origin + url.pathname, 'https://github.com/login/oauth/authorize')
    assert.equal(url.searchParams.get('redirect_uri'), callback)
    assert.equal(url.searchParams.get('client_id'), 'sample-client')
    assert(!url.searchParams.get('scope'))
    return url.searchParams.get('state')
  }
  const finish = (state, ok = true) =>
    send(
      '/auth/callback/github?state=' +
        encodeURIComponent(state) +
        (ok ? '&code=local-only' : '&error=access_denied'),
    )
  const member = async () => (await (await send('/member')).json()).user
  return { send, start, finish, member }
}
try {
  execFileSync(
    process.execPath,
    ['node_modules/wrangler/bin/wrangler.js', 'deploy', '--dry-run', '--outdir', out],
    { stdio: 'pipe', env: { ...process.env, WRANGLER_SEND_METRICS: 'false' } },
  )
  sandbox = new Miniflare(
    convertV4MiniflareOptions({
      modules: true,
      script: readFileSync(join(out, 'index.js'), 'utf8'),
      compatibilityDate: '2026-06-01',
      compatibilityFlags: ['nodejs_compat'],
      d1Databases: ['DB'],
      kvNamespaces: ['FILES'],
      outboundService: outbound,
      bindings: {
        SITE_ORIGIN: host,
        PAGES_ORIGIN: pages,
        OWNER_GITHUB_ID: '101',
        GITHUB_CLIENT_ID: 'sample-client',
        GITHUB_CLIENT_SECRET: 'test-value',
        BREVO_SENDER: 'sender@example.test',
        BREVO_API_KEY: 'test-value',
        BETTER_AUTH_SECRET: randomBytes(40).toString('hex'),
        POSTING_ENABLED: 'true',
        UPLOADS_ENABLED: 'true',
      },
    }),
  )
  const db = await sandbox.getD1Database('DB')
  for (const f of readdirSync('migrations')
    .filter((f) => f.endsWith('.sql'))
    .sort()) {
    const statements = split(readFileSync(join('migrations', f), 'utf8'))
    await db.batch(statements.map((q) => db.prepare(q)))
  }
  const owner = browser()
  const denied = await owner.send('/admin/queue')
  assert.equal(denied.status, 401)
  assert.equal(denied.headers.get('access-control-allow-origin'), null)
  const missing = await owner.send('/thread/missing', null, { origin: pages })
  assert.equal(missing.status, 404)
  assert.equal(missing.headers.get('access-control-allow-origin'), pages)
  const cat = await owner.send('/catalog', null, { origin: pages })
  assert.equal(cat.headers.get('access-control-allow-origin'), pages)
  assert.deepEqual((await cat.json()).access, { github: true, email: true, uploads: true, posting: true })
  assert.equal((await owner.send('/member', null, { origin: pages })).status, 403)
  assert.equal(
    (await owner.send('/auth/sign-in/social', { provider: 'github', consent: false })).status,
    400,
  )
  const state = await owner.start('forum?tab=wish&project=ld-skill')
  const result = await owner.finish(state)
  assert.equal(result.status, 302)
  assert.equal(
    result.headers.get('location'),
    host + '/#/login?complete=1&next=' + encodeURIComponent('forum?tab=wish&project=ld-skill'),
  )
  const me = await owner.member()
  assert(me?.admin)
  assert.equal(me.accepted, false)
  assert.equal((await owner.send('/consent', { consent: true })).status, 200)
  assert.equal((await owner.send('/admin/queue')).status, 200)
  assert.equal((await owner.send('/auth/sign-out', {})).status, 200)
  assert.equal(await owner.member(), null)
  console.log('✓ GitHub redirect, secure cookies, consent, numeric owner ID and logout')
  const cancelled = browser()
  const c = await cancelled.finish(await cancelled.start('forum'), false)
  assert(c.headers.get('location')?.startsWith(host + '/?oauth=cancelled'))
  assert.equal(await cancelled.member(), null)
  const visitor = browser()
  profile = 102
  email = 'guest@example.test'
  const ordinary = await visitor.finish(await visitor.start('https://outside.example/redirect'))
  assert.equal(ordinary.headers.get('location'), host + '/#/login?complete=1&next=me')
  assert.equal((await visitor.member())?.admin, false)
  assert.equal((await visitor.send('/admin/queue')).status, 404)
  const unverified = browser()
  verified = false
  profile = 103
  email = 'unknown@example.test'
  await unverified.finish(await unverified.start('me'))
  assert.equal(await unverified.member(), null)
  console.log('✓ Cancelled authorization, return-route validation, reader permissions, unverified email')
  const mail = browser()
  const address = { email: 'reader@example.test', consent: true }
  const send = '/auth/email-otp/send-verification-otp'
  const verify = '/auth/sign-in/email-otp'
  assert.equal((await mail.send(send, address)).status, 200)
  assert.match(lastOTP, /^\d{6}$/)
  assert.equal((await mail.send(verify, { ...address, otp: lastOTP })).status, 200)
  assert.equal((await mail.member())?.admin, false)
  mailAccepted = false
  assert.equal((await mail.send(send, { email: 'unreachable@example.test', consent: true })).status, 503)
  console.log('✓ Transactional email payload, successful OTP and provider rejection (mock providers)')
  assert(
    outgoing.every((x) =>
      [
        'github.com/login/oauth/access_token',
        'api.github.com/user',
        'api.github.com/user/emails',
        'api.brevo.com/v3/smtp/email',
      ].includes(x),
    ),
  )
} finally {
  await sandbox?.dispose()
  rmSync(out, { recursive: true })
}
