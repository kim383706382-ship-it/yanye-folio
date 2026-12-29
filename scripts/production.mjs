import { readFileSync, writeFileSync } from 'node:fs'
import { emailHost } from '../src/contracts.ts'
const config = JSON.parse(readFileSync(new URL('../wrangler.jsonc', import.meta.url)))
function env(key, rx) {
  const v = process.env[key] || ''
  if (!rx.test(v)) throw new Error('Missing or invalid ' + key)
  return v
}
config.d1_databases[0].database_id = env('DB_ID', /^[\da-f-]{36}$/i)
config.kv_namespaces[0].id = env('KV_ID', /^[\da-f]{32}$/i)
config.vars = {
  SITE_ORIGIN: env('SITE_ORIGIN', /^https:\/\/[a-z0-9.-]+$/i),
  PAGES_ORIGIN: env('PAGES_ORIGIN', /^https:\/\/[a-z0-9.-]+$/i),
  OWNER_GITHUB_ID: env('OWNER_GITHUB_ID', /^\d+$/),
  POSTING_ENABLED: process.env.POSTING_ENABLED === 'true' ? 'true' : 'false',
  UPLOADS_ENABLED: process.env.UPLOADS_ENABLED === 'true' ? 'true' : 'false',
}
if (process.env.LOGTO_ORIGIN || process.env.LOGTO_CLIENT_ID) {
  config.vars.LOGTO_ORIGIN = env('LOGTO_ORIGIN', emailHost)
  config.vars.LOGTO_CLIENT_ID = env('LOGTO_CLIENT_ID', /^[a-zA-Z0-9_-]{6,64}$/)
}
writeFileSync(
  new URL('../wrangler.production.json', import.meta.url),
  JSON.stringify(config, null, 2) + '\n',
  { mode: 0o600 },
)
