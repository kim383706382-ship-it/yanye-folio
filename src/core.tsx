import { createContext, useContext, useEffect, useState } from 'react'
import { emailHost } from './contracts'
import { library, resources, type Skill, type Resource } from './library'
export type Person = { id: string; name: string }
export type Post = {
  id: string
  subject: string
  body: string
  category: string
  project: string
  author: string
  authorId: string
  time: number
  replies: number
  votes: number
  stage: string
  url?: string
  hidden?: number
  resolution?: string
  edited?: number
}
export type CommentItem = {
  id: string
  body: string
  author: string
  authorId: string
  time: number
  edited?: number
  hidden?: number
}
export type News = {
  id: string
  project: string
  title: string
  body: string
  time: number
  url?: string
  version?: string
}
export type Upload = {
  id: string
  name: string
  size: number
  status: string
  shared: number
  expires: number
  note?: string
  type?: string
  license?: string
  publicId?: string
}
export type Mail = {
  id: string
  subject: string
  body: string
  time: number
  files: Upload[]
  reply?: string
  author?: string
}
export type Version = {
  id: string
  project: string
  data: Skill
  time: number
  decision: string
  feedback?: string
  author?: string
  active?: number
}
export type InboxItem = { id: string; message: string; target: string; time: number; seen: number }
export type Member = Person & {
  admin: boolean
  email: string
  credits: boolean
  accepted: boolean
  links: string[]
  marks: { target: string; kind: string }[]
  notices: InboxItem[]
  submissions: Mail[]
  versions: Version[]
  votes: string[]
  drafts: { id: string; data: Skill }[]
}
export type Catalog = {
  projects: Skill[]
  posts: Post[]
  files: Resource[]
  news: News[]
  contributors: (Person & { total: number })[]
  access: { email: boolean; emailOrigin?: string; github: boolean; uploads: boolean; posting: boolean }
}
export const initial: Catalog = {
  projects: library,
  files: resources,
  posts: [],
  news: [],
  contributors: [],
  access: { email: false, github: false, uploads: false, posting: false },
}
const cfg = String(import.meta.env.VITE_FOLIO_API || '').replace(/\/+$/, '')
const inLocal = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)
const onPages = location.hostname.endsWith('.github.io')
export const apiRoot = onPages
  ? cfg
  : inLocal
    ? import.meta.env.DEV || location.port === '8787'
      ? location.origin
      : cfg
    : location.origin
export const staticOnly = !apiRoot
export const cross = !!apiRoot && apiRoot !== location.origin
// Only signal that the session changed. No profile data leaves a tab.
const authChannel = (() => {
  try {
    if (!staticOnly && !cross && typeof BroadcastChannel !== 'undefined')
      return new BroadcastChannel('folio-auth-change')
  } catch {
    /* Some privacy settings disable cross-tab storage. */
  }
  return undefined
})()
const authSignal = 'folio:auth-change'
export function notifyAuthChange() {
  if (authChannel) authChannel.postMessage('changed')
  else if (!staticOnly && !cross)
    try {
      localStorage.setItem(authSignal, String(Date.now()))
    } catch {
      /* optional */
    }
}
export function watchAuthChange(refresh: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (e.key === authSignal && !staticOnly && !cross) refresh()
  }
  authChannel?.addEventListener('message', refresh)
  window.addEventListener('storage', onStorage)
  return () => {
    authChannel?.removeEventListener('message', refresh)
    window.removeEventListener('storage', onStorage)
  }
}
export const toApi = (url: string) => apiRoot + '/api' + url
export async function request<T = any>(path: string, body?: unknown, method?: string): Promise<T> {
  if (!apiRoot) throw Error('社区后台尚未连接。公开内容可正常浏览。')
  const m = method || (body === undefined ? 'GET' : 'POST')
  if (cross && m !== 'GET') throw Error('请在社区工作区继续。')
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), body instanceof Blob ? 90000 : m === 'GET' ? 9800 : 26000)
  try {
    const r = await fetch(toApi(path), {
      method: m,
      credentials: cross ? 'omit' : 'same-origin',
      headers:
        body instanceof Blob
          ? {
              'Content-Type': 'application/octet-stream',
              ...(body instanceof File ? { 'X-Folio-Filename': encodeURIComponent(body.name) } : {}),
            }
          : body === undefined
            ? {}
            : { 'Content-Type': 'application/json' },
      body: body instanceof Blob ? body : body === undefined ? undefined : JSON.stringify(body),
      signal: ctl.signal,
      cache: 'no-store',
      redirect: 'error',
    })
    const v: any = await r.json().catch(() => null)
    if (!r.ok || !v)
      throw Error(
        (typeof v?.error === 'string' ? v.error : '') ||
          (
            {
              401: '请重新登录。',
              403: '此操作需要相应权限。',
              413: '文件或内容过大。',
              429: '操作过于频繁，请稍后再试。',
            } as Record<number, string>
          )[r.status] ||
          v?.message ||
          '暂未连接社区服务，请稍后重试。',
      )
    return v
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError')
      throw Error('服务响应较慢，稍后重试前请先确认是否提交成功。')
    if (e instanceof TypeError) throw Error('网络连接失败，请检查网络后重试。')
    throw e
  } finally {
    clearTimeout(timer)
  }
}
// Keep read-only catalogue filters in the current URL without adding a
// history entry per keystroke or resetting focus in a search field.
export function updateFilters(changes: Record<string, string>) {
  const [path, query] = readHash().split('?')
  const params = new URLSearchParams(query)
  for (const [key, value] of Object.entries(changes)) {
    if (value) params.set(key, value)
    else params.delete(key)
  }
  const tail = params.toString()
  const link = routeLink(path + (tail ? '?' + tail : ''))
  if (location.hash !== link) history.replaceState(history.state, '', link)
}
export function navigate(path = '') {
  location.hash = '#/' + path.replace(/^#+\/?/, '')
}
export const readHash = () => {
  const v = location.hash.replace(/^#\/?/, '')
  return v.match(/^[a-z0-9-]+(?:[/?]|$)/) ? v : ''
}
export const pathBack = () => readHash().split('?')[0]
export const routeLink = (route: string) => '#/' + route
export function useRoute() {
  const [{ route, visit }, set] = useState(() => ({ route: readHash(), visit: 0 }))
  useEffect(() => {
    const fn = () => {
      const next = readHash()
      set((old) => ({ route: next, visit: old.visit + 1 }))
      window.scrollTo({ top: 0, behavior: 'instant' })
    }
    window.addEventListener('hashchange', fn)
    return () => window.removeEventListener('hashchange', fn)
  }, [])
  const [pages, q] = route.split('?')
  const [page, id, sub] = pages.split('/')
  return { route, visit, page, id, sub, params: new URLSearchParams(q) }
}
export function isCatalog(data: unknown): data is Catalog {
  if (!data || typeof data !== 'object') return false
  const candidate = data as Partial<Catalog>
  return (
    [candidate.projects, candidate.posts, candidate.files, candidate.news, candidate.contributors].every(
      (list) => Array.isArray(list) && list.every((row) => !!row && typeof row === 'object'),
    ) &&
    (candidate.access?.emailOrigin === undefined ||
      (candidate.access.email &&
        typeof candidate.access.emailOrigin === 'string' &&
        emailHost.test(candidate.access.emailOrigin))) &&
    ['github', 'email', 'posting', 'uploads'].every(
      (flag) => typeof candidate.access?.[flag as keyof Catalog['access']] === 'boolean',
    )
  )
}
export function publicCatalog(data: Catalog): Catalog {
  return {
    ...data,
    projects: [
      ...library.map((s) => data.projects.find((d) => d.id === s.id) || s),
      ...data.projects.filter((s) => !library.some((d) => d.id === s.id)),
    ],
    files: [...resources, ...data.files],
  }
}
export type AppState = {
  catalog: Catalog
  user: Member | null
  status: 'loading' | 'ready' | 'static' | 'error'
  refresh: () => Promise<void>
  rememberDraft: (owner: string, id: string, data: Skill) => void
  toast: (s: string) => void
  requireUser: (path?: string) => boolean
  login: (path?: string) => void
  logout: () => void
  go: (path?: string) => void
}
export const App = createContext<AppState>(null!)
export const useApp = () => useContext(App)
export function useWork() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const run = async (fn: () => Promise<unknown>) => {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await fn()
    } catch (e) {
      setError(msg(e))
    } finally {
      setBusy(false)
    }
  }
  return { busy, error, run, setError }
}
export function msg(e: unknown) {
  return e instanceof Error ? e.message : '未能完成，请稍后重试。'
}
export function localRead(key: string) {
  try {
    return sessionStorage.getItem('folio:' + key) || ''
  } catch {
    return ''
  }
}
export function localWrite(key: string, value: string) {
  try {
    if (value) sessionStorage.setItem('folio:' + key, value)
    else sessionStorage.removeItem('folio:' + key)
  } catch {
    /* blocked storage */
  }
}
export const staticForForum = () => !apiRoot
export function safeReturn(path: string | null) {
  return path && /^[a-z][a-z0-9/-]*(?:\?[^#]*)?$/.test(path) && !path.startsWith('login') ? path : ''
}
export async function gitFetch<T>(url: string): Promise<T> {
  const r = await fetch(url, {
    signal: AbortSignal.timeout(8000),
    credentials: 'omit',
    headers: { Accept: 'application/vnd.github+json' },
  })
  if (!r.ok) throw Error('无法读取 GitHub 公开记录。可以使用原仓库入口。')
  return await r.json()
}
