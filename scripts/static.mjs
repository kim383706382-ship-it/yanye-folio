import { execFileSync } from 'node:child_process'
execFileSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', 'build'], {
  stdio: 'inherit',
  env: { ...process.env, VITE_FOLIO_API: '' },
})
