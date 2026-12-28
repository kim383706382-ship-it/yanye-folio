import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { fileURLToPath, pathToFileURL } from 'node:url'

const nonce = () => randomBytes(28).toString('hex')
const confFile = 'wrangler.production.json'
const escape = (s) =>
  s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')

export function makeManifest(config, homepage, loopback) {
  const { SITE_ORIGIN, PAGES_ORIGIN, OWNER_GITHUB_ID } = config.vars
  const url = new URL(homepage)
  if (
    !/^https:\/\/[a-zA-Z0-9.-]+$/.test(SITE_ORIGIN) ||
    !/^\d+$/.test(OWNER_GITHUB_ID) ||
    url.origin !== PAGES_ORIGIN ||
    url.protocol !== 'https:' ||
    !/^(\/[a-zA-Z0-9._-]+)*\/$/.test(url.pathname) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !/^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(loopback)
  )
    throw Error('请核对生产站点、公开站网址和站长 ID。')
  return {
    name: 'Yanye Folio',
    description: '研页 Folio · 管理学论文写作社区登录。读取公开资料和邮箱以确认身份。',
    url: url.href,
    redirect_url: loopback + '/registered',
    callback_urls: [SITE_ORIGIN + '/api/auth/callback/github'],
    public: true,
    hook_attributes: { url: SITE_ORIGIN + '/api/no-hooks', active: false },
    default_permissions: { emails: 'read' },
    default_events: [],
  }
}
export function credentialsForOwner(app, owner) {
  if (
    !app ||
    String(app.owner?.id) !== String(owner) ||
    !/^\d+$/.test(String(owner)) ||
    typeof app.client_id !== 'string' ||
    !/^[\w.-]{8,120}$/.test(app.client_id) ||
    typeof app.client_secret !== 'string' ||
    !/^[\w.-]{20,256}$/.test(app.client_secret) ||
    app.permissions?.emails !== 'read' ||
    !Object.entries(app.permissions).every(([k, v]) => ['emails', 'metadata'].includes(k) && v === 'read')
  )
    throw Error('无法确认应用归属或授权范围。没有写入配置。')
  return { GITHUB_CLIENT_ID: app.client_id, GITHUB_CLIENT_SECRET: app.client_secret }
}
function wrangler(args, input) {
  const runner = fileURLToPath(new URL('../node_modules/wrangler/bin/wrangler.js', import.meta.url))
  const r = spawnSync(process.execPath, [runner, ...args, '-c', confFile], {
    input: input ? JSON.stringify(input) : '',
    env: { ...process.env, WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true' },
    encoding: 'utf8',
    timeout: 95000,
  })
  if (r.status !== 0) throw Error('未能连接生产 Worker，先检查 Wrangler 登录与部署状态。')
  return r.stdout
}
function available() {
  const list = JSON.parse(wrangler(['secret', 'list', '--format', 'json']))
  const keys = list.map((item) => item.name)
  if (!keys.includes('BETTER_AUTH_SECRET')) throw Error('请先初始化工作区登录密钥。')
  if (keys.includes('GITHUB_CLIENT_ID') || keys.includes('GITHUB_CLIENT_SECRET'))
    throw Error('已有 GitHub 配置，停止以免覆盖。')
}
async function exchange(code) {
  const response = await fetch('https://api.github.com/app-manifests/' + code + '/conversions', {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(25000),
    headers: { 'User-Agent': 'Folio-Setup', Accept: 'application/vnd.github+json' },
  })
  if (!response.ok) throw Error('无法完成 GitHub 注册。')
  return response.json()
}
function html(body) {
  return (
    '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>研页 Folio · 登录设置</title><style>body{margin:15vh auto;background:#15242e;color:#eeeee7;font:18px/1.9 system-ui;padding:24px;max-width:610px}h1{font:36px serif}button{font:inherit;padding:7px 21px;border:0;border-radius:7px;cursor:pointer;background:#d6e1e6;color:#142632}p{word-break:break-word}</style><h1>研页 <i>Folio</i></h1>' +
    body +
    '</html>'
  )
}
export async function register(
  config,
  homepage,
  convert = exchange,
  save = (values) => {
    available()
    wrangler(['secret', 'bulk'], values)
  },
) {
  const state = nonce(),
    flow = nonce(),
    cookie = nonce(),
    sn = nonce()
  let busy = false,
    finished = false
  const server = createServer(async (req, res) => {
    const reply = (status, title) => {
      res.writeHead(status, {
        'Content-Type': 'text/html; charset=UTF-8',
        'Cache-Control': 'no-store',
        'Referrer-Policy': 'no-referrer',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy':
          "default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-" +
          sn +
          "'; form-action https://github.com; base-uri 'none'; frame-ancestors 'none'",
      })
      res.end(html(title))
    }
    if (req.method !== 'GET' || req.headers.host !== host || req.socket.remoteAddress !== '127.0.0.1')
      return reply(403, '请求来源不符。')
    const url = new URL(req.url, local)
    if (url.origin !== local) return reply(403, '请求来源不符。')
    if (url.pathname === '/start/' + flow && !finished && !busy) {
      res.setHeader(
        'Set-Cookie',
        'folio_setup=' + cookie + '; HttpOnly; SameSite=Lax; Path=/registered; Max-Age=2700',
      )
      const body =
        '<p>仅申请读取公开身份和邮箱，不申请仓库写入。请检查 GitHub 上的账号和授权范围，确认后再创建应用。</p><form id="configure" action="https://github.com/settings/apps/new?state=' +
        state +
        '" method="post"><input name="manifest" type="hidden" value="' +
        escape(JSON.stringify(manifest)) +
        '"><button>前往 GitHub 确认</button></form><script nonce="' +
        sn +
        '">document.getElementById("configure").submit()</script>'
      return reply(200, body)
    }
    const wrong = () => reply(403, '注册请求无效或已完成，请检查发起注册的浏览器。')
    if (
      url.pathname !== '/registered' ||
      busy ||
      finished ||
      url.searchParams.getAll('state').length !== 1 ||
      url.searchParams.get('state') !== state ||
      !req.headers.cookie?.split(/;\s*/).includes('folio_setup=' + cookie)
    )
      return wrong()
    const code = url.searchParams.get('code')
    if (url.searchParams.getAll('code').length !== 1 || !/^[\w.-]{12,160}$/.test(code || ''))
      return wrong()
    busy = true
    res.setHeader('Set-Cookie', 'folio_setup=; HttpOnly; SameSite=Lax; Path=/registered; Max-Age=0')
    const clearUrl = '<script nonce="' + sn + '">history.replaceState(null,"","/registered")</script>'
    try {
      const credentials = credentialsForOwner(await convert(code), config.vars.OWNER_GITHUB_ID)
      await save(credentials)
      reply(200, clearUrl + '<p>已将 GitHub 登录配置写入研页工作区。可以关闭此窗口。</p>')
      server.emit('configured', true)
    } catch {
      reply(
        502,
        clearUrl +
          '<p>配置未完成。请核对应用归属、只读邮箱权限和 Worker 状态。不要在聊天或公开页面粘贴凭据。</p>',
      )
      server.emit('configured', false)
    } finally {
      busy = false
      finished = true
    }
  })
  // Validate before binding a new socket. Only an unguessable, single-use local URL opens the form.
  makeManifest(config, homepage, 'http://127.0.0.1:1234')
  await new Promise((ok, bad) => server.once('error', bad).listen(0, '127.0.0.1', ok))
  const host = '127.0.0.1:' + server.address().port,
    local = 'http://' + host
  const manifest = makeManifest(config, homepage, local)
  return { server, start: local + '/start/' + flow }
}
async function run() {
  const config = JSON.parse(readFileSync(confFile, 'utf8'))
  const homepage = process.argv[2]
  if (!homepage) throw Error('缺少公开站网址。')
  available()
  const { server, start } = await register(config, homepage)
  const timer = setTimeout(() => {
    server.close()
    process.exitCode = 1
    console.error('本地配置窗口已到期。')
  }, 45 * 60000)
  server.once('configured', (ok) => {
    clearTimeout(timer)
    server.close()
    console.log(
      ok ? '已保存 GitHub 登录配置。' : '未完成 GitHub 登录配置，请检查站长 ID、邮箱权限和部署状态。',
    )
    if (!ok) process.exitCode = 1
  })
  if (process.argv.includes('--open') && ['darwin', 'linux'].includes(process.platform)) {
    const r = spawnSync(process.platform === 'darwin' ? 'open' : 'xdg-open', [start], { stdio: 'ignore' })
    if (!r.status) {
      console.log('在 GitHub 页面核对账号并确认。')
      return
    }
  }
  console.log('在本机浏览器打开以下一次性链接，勿转发。')
  console.log(start)
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  run().catch(() => {
    console.error(
      '无法开始配置。请检查生产配置、站长 ID、Wrangler 授权，确保工作区已上线且未绑定过 GitHub。',
    )
    process.exitCode = 1
  })
