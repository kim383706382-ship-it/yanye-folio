// All network calls from this disposable worker end at the local stub below.
// No production database, provider, secret, mailbox or live origin is used.
import assert from 'node:assert/strict'
import { recovery } from './recovery.mjs'
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { execFileSync } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import { SignJWT, exportJWK, generateKeyPair } from 'jose'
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
// A temporary local signer models the production tenant's public OIDC profile.
const logto = 'https://folio-example.logto.app'
const issuer = logto + '/oidc'
const clientId = 'public-example-client'
const callbackMail = host + '/api/auth/callback/logto'
const pair = await generateKeyPair('ES384')
const publicKey = { ...(await exportJWK(pair.publicKey)), kid: 'test', alg: 'ES384', use: 'sig' }
let mailNonce,
  pkce,
  mailProfile,
  serviceOnline = true,
  includeEmailInId = true
async function mailProvider(req) {
  if (!serviceOnline) return new StubResponse('Unavailable', { status: 503 })
  if (req.url === issuer + '/.well-known/openid-configuration') {
    return StubResponse.json({
      issuer,
      authorization_endpoint: issuer + '/auth',
      token_endpoint: issuer + '/token',
      userinfo_endpoint: issuer + '/me',
      jwks_uri: issuer + '/jwks',
      id_token_signing_alg_values_supported: ['ES384'],
      token_endpoint_auth_methods_supported: ['none'],
      code_challenge_methods_supported: ['S256'],
      subject_types_supported: ['public'],
      response_types_supported: ['code'],
    })
  }
  if (req.url === issuer + '/jwks') return StubResponse.json({ keys: [publicKey] })
  if (req.url === issuer + '/token' && req.method === 'POST') {
    const form = new URLSearchParams(await req.text())
    assert.equal(form.get('client_id'), clientId)
    assert.equal(form.get('grant_type'), 'authorization_code')
    assert.equal(form.get('redirect_uri'), callbackMail)
    assert(!form.has('client_secret'))
    assert.equal(createHash('sha256').update(form.get('code_verifier')).digest('base64url'), pkce)
    const idToken = await new SignJWT({ nonce: mailNonce, ...(includeEmailInId ? mailProfile : {}) })
      .setProtectedHeader({ alg: 'ES384', kid: 'test' })
      .setSubject(mailProfile.sub)
      .setIssuer(issuer)
      .setAudience(clientId)
      .setIssuedAt()
      .setExpirationTime('2m')
      .sign(pair.privateKey)
    return StubResponse.json({
      access_token: 'local-mail-example',
      id_token: idToken,
      token_type: 'Bearer',
      expires_in: 120,
    })
  }
  if (req.url === issuer + '/me') {
    assert.equal(req.headers.get('authorization'), 'Bearer local-mail-example')
    return StubResponse.json(mailProfile)
  }
  throw Error('Unexpected Logto request')
}
async function hostedLogin(agent, identity, { link = false, next = 'me', cancel = false } = {}) {
  mailProfile = identity
  const r = await agent.send(link ? '/auth/link-social' : '/auth/sign-in/social', {
    provider: 'logto',
    consent: true,
    next,
  })
  assert.equal(r.status, 200)
  const u = new URL((await r.json()).url)
  const p = u.searchParams
  assert.equal(u.origin + u.pathname, issuer + '/auth')
  assert.equal(p.get('redirect_uri'), callbackMail)
  assert.equal(p.get('client_id'), clientId)
  assert.equal(p.get('prompt'), 'login')
  assert.equal(p.get('code_challenge_method'), 'S256')
  assert.deepEqual(p.get('scope').split(' ').sort(), ['email', 'openid'])
  assert.match(p.get('ui_locales'), /^zh-CN/)
  mailNonce = p.get('nonce')
  pkce = p.get('code_challenge')
  assert(mailNonce && pkce && p.get('state'))
  const callback = new URLSearchParams({
    state: p.get('state'),
    iss: issuer,
    ...(cancel ? { error: 'access_denied' } : { code: 'local-only' }),
  })
  const response = await agent.send('/auth/callback/logto?' + callback)
  assert.equal(response.status, 302)
  return response.headers.get('location')
}
const outgoing = []
async function outbound(req) {
  const url = new URL(req.url)
  outgoing.push(url.host + url.pathname)
  if (url.origin === logto) return mailProvider(req)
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
      body: data instanceof Uint8Array ? data : data ? JSON.stringify(data) : undefined,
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
  async function setup(overrides = {}) {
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
          ...overrides,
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
  }
  await setup()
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
  await sandbox.dispose()
  await setup({ LOGTO_ORIGIN: logto, LOGTO_CLIENT_ID: clientId })
  const mailReader = browser()
  assert.deepEqual((await (await mailReader.send('/health')).json()).access, {
    email: true,
    emailOrigin: logto,
    github: true,
    posting: true,
    uploads: true,
  })
  assert.equal((await mailReader.send(send, address)).status, 503)
  assert.equal(
    (await mailReader.send('/auth/sign-in/social', { provider: 'logto', consent: false })).status,
    400,
  )
  assert.equal(
    (await mailReader.send('/auth/link-social', { provider: 'logto', consent: true })).status,
    401,
  )
  assert.equal(outgoing.filter((x) => x.startsWith('folio-example.')).length, 0)
  const readerProfile = { sub: 'reader-1', email: 'reader@example.test', email_verified: true }
  const deniedLogin = await hostedLogin(mailReader, readerProfile, { cancel: true })
  assert(deniedLogin.startsWith(host + '/?oauth=cancelled'))
  assert.equal(await mailReader.member(), null)
  const unverifiedReturn = await hostedLogin(mailReader, { ...readerProfile, email_verified: false })
  assert(unverifiedReturn.startsWith(host + '/?oauth=cancelled'))
  assert.equal(await mailReader.member(), null)
  const okReturn = await hostedLogin(mailReader, readerProfile, { next: 'forum' })
  assert.equal(okReturn, host + '/#/login?complete=1&next=forum')
  const reader = await mailReader.member()
  assert.equal(reader.admin, false)
  assert.equal(reader.email, readerProfile.email)
  assert.deepEqual(reader.links, ['logto'])
  assert.equal((await mailReader.send('/admin/queue')).status, 404)
  await mailReader.send('/auth/sign-out', {})
  includeEmailInId = false
  const secondDevice = browser()
  await hostedLogin(secondDevice, readerProfile)
  assert.equal((await secondDevice.member()).id, reader.id)
  console.log(
    '✓ OIDC browser flow, PKCE, nonce, verified email via ID token or UserInfo, cancellations, reader role',
  )
  profile = 201
  verified = true
  email = 'author@example.test'
  const author = browser()
  const authorProfile = { email, sub: 'author-2', email_verified: true }
  await author.finish(await author.start('me'))
  const original = (await author.member()).id
  assert.equal((await author.send('/consent', { consent: true })).status, 200)
  const stranger = browser()
  const collision = await hostedLogin(stranger, authorProfile)
  assert(collision.startsWith(host + '/?oauth=cancelled'))
  assert.equal(await stranger.member(), null)
  assert(
    (
      await hostedLogin(
        author,
        { sub: 'other', email: 'mismatch@example.test', email_verified: true },
        { link: true },
      )
    ).startsWith(host + '/?oauth=cancelled'),
  )
  assert.deepEqual((await author.member()).links, ['github'])
  const linked = await hostedLogin(author, authorProfile, { link: true, next: 'me?tab=profile' })
  assert.equal(linked, host + '/#/login?complete=1&next=me%3Ftab%3Dprofile')
  assert.deepEqual((await author.member()).links.sort(), ['github', 'logto'])
  await hostedLogin(stranger, authorProfile)
  assert.equal((await stranger.member()).id, original)
  assert.equal((await stranger.member()).admin, false)
  const before = outgoing.filter((x) => x.startsWith('folio-example.')).length
  serviceOnline = false
  const backup = browser()
  await backup.finish(await backup.start('submit'))
  assert.equal((await backup.member()).id, original)
  assert.equal((await author.member()).id, original)
  assert.equal(outgoing.filter((x) => x.startsWith('folio-example.')).length, before)
  console.log('✓ No automatic linking, same-email link, returning member and independent GitHub fallback')
  const restoreSecret = randomBytes(40).toString('hex')
  await recovery({
    async fresh() {
      await sandbox.dispose()
      await setup({ BETTER_AUTH_SECRET: restoreSecret })
      return { db: await sandbox.getD1Database('DB'), kv: await sandbox.getKVNamespace('FILES') }
    },
    async login(number) {
      const agent = browser()
      profile = number
      verified = true
      email = 'fixture' + number + '@example.test'
      await agent.finish(await agent.start('me'))
      const user = await agent.member()
      assert.equal(user.admin, number === 101)
      assert.equal((await agent.send('/consent', { consent: true })).status, 200)
      return agent
    },
  })
} finally {
  await sandbox?.dispose()
  rmSync(out, { recursive: true })
}
