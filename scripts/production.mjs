import { readFileSync, writeFileSync } from 'node:fs'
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
writeFileSync(
  new URL('../wrangler.production.json', import.meta.url),
  JSON.stringify(config, null, 2) + '\n',
  { mode: 0o600 },
)
