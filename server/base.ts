import type { Context } from 'hono'
import { emailHost } from '../src/contracts.ts'
import { library } from '../src/library.ts'
export type Env = {
  DB: D1Database
  FILES: KVNamespace
  ASSETS: Fetcher
  SITE_ORIGIN: string
  PAGES_ORIGIN: string
  OWNER_GITHUB_ID?: string
  GITHUB_CLIENT_ID?: string
  GITHUB_CLIENT_SECRET?: string
  BETTER_AUTH_SECRET?: string
  LOGTO_ORIGIN?: string
  LOGTO_CLIENT_ID?: string
  BREVO_API_KEY?: string
  BREVO_SENDER?: string
  POSTING_ENABLED?: string
  UPLOADS_ENABLED?: string
  LOCAL_INBOX?: string
  LOCAL_ADMIN?: string
}
export type Actor = {
  id: string
  email: string
  admin: boolean
  name: string
  links: string[]
  credits: boolean
}
export type State = { Bindings: Env; Variables: { actor: Actor; payload: Record<string, unknown> } }
export type Ctx = Context<State>
export class Failure extends Error {
  status: number
  constructor(message: string, status = 400) {
    super(message)
    this.status = status
  }
}
export function assert(ok: unknown, message = '请检查输入内容。', status = 400): asserts ok {
  if (!ok) throw new Failure(message, status)
}
export const notFound = '未找到内容，或你没有查看权限。'
export const conflict = '内容已变更，请刷新后再试。'
export const blocked = '站内投稿与发布暂未开放。'
export const id = () => crypto.randomUUID()
export const now = () => Date.now()
export const local = (e: Env) =>
  e.SITE_ORIGIN === 'http://127.0.0.1:8787' || e.SITE_ORIGIN === 'http://localhost:8787'
export const localInbox = (e: Env) =>
  local(e) && /^http:\/\/127\.0\.0\.1:\d{4,5}\/test-otp$/.test(e.LOCAL_INBOX || '')
export const capabilities = (e: Env) => {
  const inbox = localInbox(e)
  const emailOrigin =
    !inbox &&
    e.LOGTO_ORIGIN &&
    emailHost.test(e.LOGTO_ORIGIN) &&
    /^[a-zA-Z0-9_-]{6,64}$/.test(e.LOGTO_CLIENT_ID || '')
      ? e.LOGTO_ORIGIN
      : undefined
  const email = !!emailOrigin || !!(e.BREVO_API_KEY && e.BREVO_SENDER) || inbox
  const github = !!(e.GITHUB_CLIENT_ID && e.GITHUB_CLIENT_SECRET)
  const ready = !!e.BETTER_AUTH_SECRET
  const posting = e.POSTING_ENABLED === 'true' && ready && (email || github)
  return {
    email: ready && email,
    ...(ready && emailOrigin ? { emailOrigin } : {}),
    github: ready && github,
    posting,
    uploads: posting && e.UPLOADS_ENABLED === 'true',
  }
}
export function text(x: unknown, max = 5000, min = 1) {
  if (x == null && min === 0) return ''
  assert(typeof x === 'string', '请填写完整字段。')
  const v = x.trim().replace(/\r\n?/g, '\n')
  assert(
    v.length >= min &&
      v.length <= max &&
      !/[\x00-\x08\x0b-\x0c\x0e-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(v),
    '请检查文字长度和格式，最长 ' + max + ' 字。',
  )
  return v
}
export function line(x: unknown, max = 100, min = 1) {
  const v = text(x, max, min)
  assert(!/[\r\n\t]/.test(v), '请用一行填写。')
  return v
}
export function key(x: unknown) {
  const v = line(x, 80)
  assert(/^[a-zA-Z0-9_-]+$/.test(v), '标识无效。')
  return v
}
export function choose(x: unknown, options: string[]) {
  assert(typeof x === 'string' && options.includes(x), '请从可用选项中选择。')
  return x
}
export function record(o: unknown): Record<string, unknown> {
  assert(!!o && typeof o === 'object' && !Array.isArray(o))
  return o as Record<string, unknown>
}
export const st = (e: Env, sql: string, ...args: unknown[]) =>
  args.length ? e.DB.prepare(sql).bind(...args) : e.DB.prepare(sql)
export const one = <T = any>(e: Env, sql: string, ...args: unknown[]) => st(e, sql, ...args).first<T>()
export const all = async <T = any>(e: Env, sql: string, ...args: unknown[]) =>
  (await st(e, sql, ...args).all<T>()).results
export const run = (e: Env, sql: string, ...args: unknown[]) => st(e, sql, ...args).run()
export function notify(e: Env, uid: string, message: string, target: string) {
  return st(
    e,
    'INSERT INTO notifications(owner,message,target,time) VALUES(?,?,?,?)',
    uid,
    message,
    target,
    now(),
  )
}
export function audit(e: Env, uid: string, kind: string, target: string, action: string, reason: string) {
  return st(
    e,
    'INSERT INTO decisions(reviewer,kind,target,action,reason,time) VALUES(?,?,?,?,?,?)',
    uid,
    kind,
    target,
    action,
    reason,
    now(),
  )
}
export async function limit(e: Env, name: string, max: number, seconds = 60) {
  const period = seconds * 1000,
    t = now(),
    start = Math.floor(t / period) * period
  const r = await one<{ used: number }>(
    e,
    'INSERT INTO counters(name,used,expires) VALUES(?,1,?) ON CONFLICT(name) DO UPDATE SET used=used+1 WHERE used<? RETURNING used',
    name + ':' + start,
    start + period,
    max,
  )
  assert(r, '请求过多，稍后再试。', 429)
}
export async function digest(s: string) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))
  return Array.from(new Uint8Array(bytes))
    .map((c) => c.toString(16).padStart(2, '0'))
    .join('')
}
export const isBuiltin = (project: string) => library.some((p) => p.id === project)
export async function validProject(e: Env, p: string) {
  return (
    !p ||
    isBuiltin(p) ||
    !!(await one(e, 'SELECT 1 FROM projects WHERE id=? AND active IS NOT NULL AND hidden=0', p))
  )
}
export async function canManage(e: Env, actor: Actor, p: string) {
  if (!p || p === 'ld-skill') return actor.admin
  return !!(await one(
    e,
    'SELECT 1 FROM projects WHERE id=? AND (owner=? OR ?=1) AND active IS NOT NULL AND hidden=0',
    p,
    actor.id,
    Number(actor.admin),
  ))
}
export async function parseBody(req: Request, max: number) {
  assert(Number(req.headers.get('content-length') || 0) <= max, '请求内容过长。', 413)
  assert(
    req.headers.get('content-type')?.split(';')[0].trim().toLowerCase() === 'application/json',
    '请使用表单提交。',
    415,
  )
  const stream = req.body?.getReader()
  assert(stream)
  const decoder = new TextDecoder()
  let input = '',
    bytes = 0
  while (true) {
    const { done, value } = await stream.read()
    if (done) break
    bytes += value.byteLength
    if (bytes > max) {
      await stream.cancel()
      throw new Failure('请求内容过长。', 413)
    }
    input += decoder.decode(value, { stream: true })
  }
  try {
    return record(JSON.parse(input + decoder.decode()))
  } catch {
    throw new Failure('表单无法识别。')
  }
}

// Place immediately after a conditional SQL write inside DB.batch().
export const expectChange = (e: Env, n = 1) =>
  st(e, 'INSERT INTO preconditions(ok) VALUES(changes()=?)', n)
export const guard = (e: Env, sql: string, ...args: unknown[]) =>
  st(e, 'INSERT INTO preconditions(ok) SELECT CASE WHEN (' + sql + ') THEN 1 ELSE 0 END', ...args)
