import { betterAuth } from 'better-auth'
import { genericOAuth } from 'better-auth/plugins/generic-oauth'
import { privacyVersion } from '../src/contracts.ts'
import { emailOTP } from 'better-auth/plugins/email-otp'
import {
  type Ctx,
  type Env,
  type Actor,
  assert,
  one,
  all,
  run,
  now,
  limit,
  digest,
  parseBody,
  localInbox,
  capabilities,
  Failure,
} from './base'
export const POLICY = privacyVersion
export function identity(e: Env, delivery?: { ok: boolean }, useEmailHost = false) {
  assert(e.BETTER_AUTH_SECRET && e.BETTER_AUTH_SECRET.length >= 32, '登录服务暂未启用。', 503)
  const access = capabilities(e)
  // A mail provider outage must not block GitHub, active sessions, or public pages.
  const emailHost = useEmailHost && access.emailOrigin
  return betterAuth({
    baseURL: e.SITE_ORIGIN,
    basePath: '/api/auth',
    appName: '研页 Folio',
    onAPIError: { errorURL: e.SITE_ORIGIN + '/?oauth=cancelled#/login' },
    secret: e.BETTER_AUTH_SECRET,
    database: e.DB,
    trustedOrigins: [e.SITE_ORIGIN],
    logger: {
      disabled: !localInbox(e),
      level: 'error',
      log: (level, reason, ...args) => {
        if (localInbox(e))
          console.warn('Auth test:', level, reason, String(args[0]?.message || '').slice(0, 130))
      },
    },
    advanced: {
      cookiePrefix: 'folio',
      ipAddress: { ipAddressHeaders: ['cf-connecting-ip'] },
      useSecureCookies: e.SITE_ORIGIN.startsWith('https:'),
      defaultCookieAttributes: {
        httpOnly: true,
        sameSite: 'lax',
        secure: e.SITE_ORIGIN.startsWith('https:'),
      },
    },
    session: { expiresIn: 7 * 24 * 3600, updateAge: 86400, cookieCache: { enabled: false } },
    rateLimit: { enabled: true, storage: 'database', max: 35, window: 60 },
    emailAndPassword: { enabled: false },
    socialProviders: access.github
      ? {
          github: {
            clientId: e.GITHUB_CLIENT_ID!,
            clientSecret: e.GITHUB_CLIENT_SECRET!,
            disableDefaultScope: true,
          },
        }
      : {},
    account: {
      accountLinking: { enabled: true, disableImplicitLinking: true, allowDifferentEmails: false },
      storeStateStrategy: 'database',
      encryptOAuthTokens: true,
      storeAccountCookie: false,
    },
    plugins: [
      ...(emailHost
        ? [
            genericOAuth({
              config: [
                {
                  providerId: 'logto',
                  name: '研页邮箱验证码',
                  clientId: e.LOGTO_CLIENT_ID!,
                  discoveryUrl: emailHost + '/oidc/.well-known/openid-configuration',
                  discoveryHeaders: { Accept: 'application/json' },
                  requireIdTokenVerification: true,
                  tokenEndpointAuth: { method: 'none' },
                  pkce: true,
                  scopes: ['openid', 'email'],
                  prompt: 'login',
                  authorizationUrlParams: { ui_locales: 'zh-CN zh en' },
                  accountSubject: ({ tokens, profile }) => {
                    // Better Auth validates the ID token and binds a UserInfo response to its subject.
                    // Require a signed identity and a verified address for registration, sign-in and linking.
                    if (
                      !tokens.idToken ||
                      !profile.sub ||
                      profile.email_verified !== true ||
                      typeof profile.email !== 'string' ||
                      !profile.email.includes('@')
                    )
                      return ''
                    return emailHost + '/oidc#' + profile.sub
                  },
                  mapProfileToUser: (profile) => ({
                    name: '研页读者',
                    emailVerified: profile.email_verified === true,
                  }),
                },
              ],
            }),
          ]
        : []),
      emailOTP({
        rateLimit: { window: 60, max: 12 },
        storeOTP: 'hashed',
        allowedAttempts: 3,
        expiresIn: 300,
        otpLength: 6,
        async sendVerificationOTP({ email, otp, type }) {
          assert(type === 'sign-in' && access.email && !access.emailOrigin, '暂时无法发送验证码。', 503)
          if (localInbox(e)) {
            assert(email.endsWith('@example.test'), '本地测试仅使用虚构地址。')
            const r = await fetch(e.LOCAL_INBOX!, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ email, otp }),
              redirect: 'manual',
            })
            if (delivery) delivery.ok = r.ok
            assert(r.ok, '本地验证码收件器未连接。')
            return
          }
          const r = await fetch('https://api.brevo.com/v3/smtp/email', {
            method: 'POST',
            redirect: 'manual',
            headers: { 'Content-Type': 'application/json', 'api-key': e.BREVO_API_KEY! },
            body: JSON.stringify({
              sender: { email: e.BREVO_SENDER, name: '研页 Folio' },
              to: [{ email }],
              subject: '研页 Folio 登录验证码',
              textContent:
                '你的登录验证码为 ' +
                otp +
                '，5 分钟内有效。请勿转发或告知他人。若你没有发起登录，请忽略本邮件。',
            }),
          })
          if (delivery) delivery.ok = r.ok
          assert(r.ok, '邮件服务暂不可用。', 503)
        },
      }),
    ],
  })
}
export async function session(c: Ctx): Promise<Actor | null> {
  const e = c.env
  if (!e.BETTER_AUTH_SECRET || !c.req.header('cookie')?.includes('folio.session_token')) return null
  const result = await identity(e).api.getSession({
    headers: c.req.raw.headers,
    query: { disableRefresh: true },
  })
  if (!result?.user?.emailVerified) return null
  const u = result.user
  let profile = await one<{ alias: string; credits: number }>(
    e,
    'SELECT alias,credits FROM profiles WHERE uid=?',
    u.id,
  )
  if (!profile) {
    const alias = '研友' + crypto.randomUUID().replaceAll('-', '').slice(0, 6)
    await run(e, 'INSERT OR IGNORE INTO profiles(uid,alias,created) VALUES (?,?,?)', u.id, alias, now())
    profile = await one(e, 'SELECT alias,credits FROM profiles WHERE uid=?', u.id)
  }
  const links = await all<{ providerId: string; accountId: string }>(
    e,
    'SELECT providerId,accountId FROM account WHERE userId=?',
    u.id,
  )
  const admin =
    !!(
      e.OWNER_GITHUB_ID &&
      links.some((a) => a.providerId === 'github' && a.accountId === e.OWNER_GITHUB_ID)
    ) || !!(localInbox(e) && u.email.endsWith('@example.test') && e.LOCAL_ADMIN === u.email)
  return {
    id: u.id,
    name: profile!.alias,
    email: u.email,
    credits: !!profile!.credits,
    admin,
    links: links.map((a) => a.providerId),
  }
}
export async function authRoute(c: Ctx) {
  const path = c.req.path.slice('/api/auth'.length),
    env = c.env
  const access = capabilities(env)
  const delivery = { ok: false }
  if (
    c.req.method === 'GET' &&
    ((path === '/callback/github' && access.github) || (path === '/callback/logto' && access.emailOrigin))
  ) {
    return identity(env, delivery, path === '/callback/logto').handler(c.req.raw)
  }
  assert(c.req.method === 'POST', '找不到这个入口。', 404)
  const b = await parseBody(c.req.raw, 4096)
  const headers = new Headers(c.req.raw.headers)
  headers.delete('content-length')
  let data: Record<string, unknown> = {}
  if (path === '/sign-in/social' || path === '/link-social') {
    assert(
      (access.github && b.provider === 'github') || (access.emailOrigin && b.provider === 'logto'),
      '该登录方式暂未开放。',
      503,
    )
    assert(b.consent === true, '请确认隐私与境外处理说明。')
    if (path === '/link-social') assert(await session(c), '请先登录。', 401)
    let redirect = typeof b.next === 'string' ? b.next : 'me'
    if (
      !/^[a-z][a-z0-9/-]*(\?[^#\s]*)?$/.test(redirect) ||
      redirect.length > 512 ||
      redirect.startsWith('login')
    )
      redirect = 'me'
    data = {
      provider: b.provider,
      callbackURL: env.SITE_ORIGIN + '/#/login?complete=1&next=' + encodeURIComponent(redirect),
      errorCallbackURL: env.SITE_ORIGIN + '/?oauth=cancelled#/login?next=' + encodeURIComponent(redirect),
      disableRedirect: true,
    }
  } else if (path === '/email-otp/send-verification-otp' || path === '/sign-in/email-otp') {
    assert(access.email && !access.emailOrigin, '站内发信暂未开放。', 503)
    assert(b.consent === true, '请确认隐私与境外处理说明。')
    const email = (typeof b.email === 'string' ? b.email : '').trim().toLowerCase()
    assert(email.length <= 254 && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email), '请检查邮箱地址。')
    if (path === '/email-otp/send-verification-otp') {
      const key = await digest(env.BETTER_AUTH_SECRET + '|' + email)
      await limit(env, 'mail:' + key, 1, 60)
      await limit(env, 'hour:' + key, 5, 3600)
      await limit(env, 'mail_total', 250, 86400)
      data = { email, type: 'sign-in' }
    } else {
      assert(typeof b.otp === 'string' && /^\d{6}$/.test(b.otp), '请输入 6 位验证码。')
      data = { email, otp: b.otp }
    }
  } else if (path !== '/sign-out') throw new Failure('找不到这个入口。', 404)
  const req = new Request(env.SITE_ORIGIN + '/api/auth' + path, {
    method: 'POST',
    headers,
    body: JSON.stringify(data),
  })
  const r = await identity(env, delivery, data.provider === 'logto').handler(req)
  if (!r.ok) {
    if (r.status === 429) throw new Failure('请求较多，请稍后再试。', 429)
    if (path === '/sign-in/email-otp') throw new Failure('验证码无效或过期，请检查后重试。')
    if (path === '/email-otp/send-verification-otp')
      throw new Failure('验证码发送失败，请稍后再试。', 503)
    throw new Failure('授权暂未完成。请确认登录方式和已验证的邮箱。', 400)
  }
  if (path === '/email-otp/send-verification-otp')
    assert(delivery.ok, '邮件服务尚未送出验证码，请稍后再试。', 503)
  if (path === '/sign-in/email-otp') {
    const h = new Headers(r.headers)
    h.delete('content-length')
    h.delete('content-encoding')
    return new Response('{"ok":true}', { headers: h, status: 200 })
  }
  return r
}
export async function consent(c: Ctx) {
  const actor = c.get('actor')
  assert(c.get('payload').consent === true, '请确认隐私与境外处理说明。')
  await run(
    c.env,
    'INSERT OR IGNORE INTO consent(uid,policy,time) VALUES (?,?,?)',
    actor.id,
    POLICY,
    now(),
  )
  return c.json({ ok: true })
}
