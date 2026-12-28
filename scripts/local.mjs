import { randomBytes } from 'node:crypto'
import { writeFileSync, existsSync } from 'node:fs'
const file = new URL('../.dev.vars', import.meta.url)
if (existsSync(file)) console.log('保留已有的 .dev.vars。')
else {
  const name = 'BETTER_AUTH_SECRET=' + randomBytes(48).toString('base64url')
  const data = [
    name,
    'LOCAL_INBOX=http://127.0.0.1:9038/test-otp',
    'LOCAL_ADMIN=reviewer@example.test',
    'POSTING_ENABLED=true',
    'UPLOADS_ENABLED=true',
    '',
  ].join('\n')
  writeFileSync(file, data, { mode: 0o600, flag: 'wx' })
  console.log('已初始化本地测试配置，仅用于虚构身份。')
}
