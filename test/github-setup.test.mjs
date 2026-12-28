import { test } from 'node:test'
import assert from 'node:assert/strict'
import { makeManifest, credentialsForOwner, register } from '../scripts/github-setup.mjs'

const domain = 'https://example.github.io'
const config = {
  vars: { PAGES_ORIGIN: domain, SITE_ORIGIN: 'https://example.workers.dev', OWNER_GITHUB_ID: '47' },
}
const app = {
  owner: { id: 47 },
  client_id: 'mock-client-id',
  client_secret: 'test-secret-for-this-test-only',
  pem: 'unused-private-material',
  permissions: { emails: 'read', metadata: 'read' },
}
test('login manifest requests only read access to email addresses and has the exact callback', () => {
  const home = domain + '/folio/'
  const local = 'http://127.0.0.1:5000'
  const m = makeManifest(config, home, local)
  assert.deepEqual(m.default_permissions, { emails: 'read' })
  assert.equal(m.hook_attributes.active, false)
  assert.equal(m.redirect_url, local + '/registered')
  assert.deepEqual(m.callback_urls, [config.vars.SITE_ORIGIN + '/api/auth/callback/github'])
  assert.throws(() => makeManifest(config, home, 'https://example.org:3300'))
  assert.throws(() => makeManifest(config, 'https://example.net/', local))
  assert.throws(() => makeManifest(config, 'https://user@example.github.io/', local))
  assert.throws(() => credentialsForOwner(app, '48'))
  assert.throws(() =>
    credentialsForOwner({ ...app, permissions: { emails: 'read', contents: 'read' } }, '47'),
  )
  assert.throws(() => credentialsForOwner({ ...app, permissions: { emails: 'write' } }, '47'))
  assert.deepEqual(credentialsForOwner(app, '47'), {
    GITHUB_CLIENT_ID: app.client_id,
    GITHUB_CLIENT_SECRET: app.client_secret,
  })
})
test('loopback registration validates state and same-browser cookie, exchanges only once and never echoes credentials', async (t) => {
  const writes = [],
    exchanges = []
  const { server, start } = await register(
    config,
    domain + '/folio/',
    async (code) => {
      exchanges.push(code)
      return app
    },
    (out) => writes.push(out),
  )
  t.after(() => server.close())
  const req = await fetch(start)
  assert.equal(req.headers.get('cache-control'), 'no-store')
  const cookie = req.headers.get('set-cookie').split(';')[0]
  const body = await req.text()
  const state = body.match(/settings\/apps\/new\?state=([a-f0-9]+)/)[1]
  const callback = new URL('/registered', start)
  callback.searchParams.set('code', 'placeholder-code-for-a-single-session')
  callback.searchParams.set('state', state)
  const headers = { cookie }
  assert.equal((await fetch(callback)).status, 403)
  assert.equal((await fetch(callback.href + '&state=' + state, { headers })).status, 403)
  assert.equal((await fetch(callback.href.replace(state, 'incorrect'), { headers })).status, 403)
  assert.equal(exchanges.length, 0)
  const done = await fetch(callback, { headers })
  assert.equal(done.status, 200)
  const out = await done.text()
  for (const key of [app.pem, app.client_secret, app.client_id, callback.searchParams.get('code')])
    assert(!out.includes(key))
  assert.equal((await fetch(callback, { headers })).status, 403)
  assert.equal(exchanges.length, 1)
  assert.deepEqual(writes, [{ GITHUB_CLIENT_ID: app.client_id, GITHUB_CLIENT_SECRET: app.client_secret }])
})
