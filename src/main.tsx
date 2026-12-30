import { useCallback, useEffect, useRef, useState, lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { Header, Footer, titles } from './navigation'
import { CaseIndex } from './case-index'
import {
  App,
  apiRoot,
  cross,
  initial,
  isCatalog,
  msg,
  navigate,
  publicCatalog,
  watchAuthChange,
  notifyAuthChange,
  readHash,
  request,
  safeReturn,
  staticOnly,
  useApp,
  useRoute,
  type AppState,
  type Catalog,
  type Member,
} from './core'
import { Pending } from './ui'
import { Home, SearchPage } from './home'
import {
  AuthorPage,
  CasePage,
  Install,
  Missing,
  Prompts,
  ResourceDetail,
  Resources,
  SkillPage,
  Skills,
  Updates,
} from './library-pages'
import './styles.css'
import './night.css'
const Community = lazy(() => import('./community'))
const Account = lazy(() => import('./account'))
const Studio = lazy(() => import('./studio'))
const Guest = lazy(() => import('./guest'))
const Admin = lazy(() => import('./admin'))
function Screen({ route }: { route: ReturnType<typeof useRoute> }) {
  const { page, id, params } = route
  const { status, catalog } = useApp()
  if (
    status === 'loading' &&
    ((page === 'resource' && !catalog.files.find((f) => f.id === id)) ||
      (page === 'skill' && !catalog.projects.find((p) => p.id === id)) ||
      page === 'author')
  )
    return <Pending />
  switch (page) {
    case 'shelf':
      return <Guest />
    case 'skills':
      return <Skills params={params} />
    case 'skill':
      return <SkillPage id={id} params={params} />
    case 'author':
      return <AuthorPage id={id} />
    case 'cases':
      return <CaseIndex />
    case 'case':
      return <CasePage id={id} />
    case 'install':
      return <Install />
    case 'resources':
      return <Resources params={params} />
    case 'resource':
      return <ResourceDetail id={id} />
    case 'prompts':
      return <Prompts params={params} />
    case 'search':
      return <SearchPage params={params} />
    case 'updates':
      return <Updates params={params} />
    case 'forum':
    case 'thread':
    case 'report':
    case 'contributions':
      return <Community page={page} id={id} params={params} />
    case 'login':
    case 'privacy':
    case 'me':
    case 'submit':
    case 'about':
      return <Account page={page} params={params} />
    case 'studio':
      return <Studio id={id || 'new'} params={params} />
    case 'admin':
      return <Admin params={params} />
    default:
      return <Missing />
  }
}
function Root() {
  const route = useRoute(),
    { page } = route
  const [catalog, setCatalog] = useState<Catalog>(initial),
    [user, setUser] = useState<Member | null>(null),
    [status, setStatus] = useState<AppState['status']>(staticOnly ? 'static' : 'loading')
  const rev = useRef(0),
    [message, toast] = useState('')
  const refresh = useCallback(async () => {
    if (staticOnly) return
    const id = ++rev.current
    const [pub, profile] = await Promise.allSettled([
      request<Catalog>('/catalog'),
      cross ? Promise.resolve({ user: null }) : request<{ user: Member | null }>('/member'),
    ])
    if (id !== rev.current) return
    if (profile.status === 'fulfilled') setUser(profile.value.user)
    if (pub.status === 'fulfilled' && isCatalog(pub.value)) {
      setCatalog(publicCatalog(pub.value))
      setStatus('ready')
    } else {
      setCatalog(initial)
      setStatus('error')
    }
  }, [])
  useEffect(() => {
    void refresh()
    const onShow = (e: PageTransitionEvent) => {
      if (e.persisted) {
        setUser(null)
        void refresh()
      }
    }
    const unwatch = watchAuthChange(() => {
      ++rev.current
      setUser(null)
      setStatus('loading')
      if (/^(me|studio|submit|admin|report)([/?]|$)/.test(readHash())) navigate('')
      void refresh()
    })
    const onOnline = () => void refresh()
    window.addEventListener('pageshow', onShow)
    window.addEventListener('online', onOnline)
    return () => {
      unwatch()
      window.removeEventListener('pageshow', onShow)
      window.removeEventListener('online', onOnline)
    }
  }, [refresh])
  useEffect(() => {
    document.title = page ? (titles[page] || '浏览') + ' · 研页 Folio' : '研页 Folio · 管理学论文写作'
    if (page) document.getElementById('main')?.focus({ preventScroll: true })
  }, [route.route, page])
  useEffect(() => {
    if (message) {
      const t = setTimeout(() => toast(''), 3600)
      return () => clearTimeout(t)
    }
  }, [message])
  const login = (dest?: string) => {
    const next = safeReturn(dest ?? readHash())
    const path = 'login?next=' + encodeURIComponent(next || 'me')
    if (cross && status === 'ready' && (catalog.access.email || catalog.access.github))
      location.assign(apiRoot + '/#/' + path)
    else navigate(path)
  }
  const state: AppState = {
    catalog,
    user,
    status,
    refresh,
    rememberDraft: (owner, id, data) => {
      setUser((current) =>
        current?.id === owner
          ? { ...current, drafts: [{ id, data }, ...current.drafts.filter((d) => d.id !== id)] }
          : current,
      )
    },
    toast,
    login,
    go: navigate,
    requireUser: (dest?: string) => {
      if (user?.accepted) return true
      login(dest)
      return false
    },
    logout: async () => {
      try {
        await request('/auth/sign-out', {})
        notifyAuthChange()
        ++rev.current
        setUser(null)
        navigate('')
        toast('已退出登录。')
        void refresh()
      } catch (e) {
        toast(msg(e))
      }
    },
  }
  const header = <Header page={page} key={route.visit} />
  return (
    <App.Provider value={state}>
      <a
        className="skip"
        href="#main"
        onClick={(e) => {
          e.preventDefault()
          document.getElementById('main')?.focus()
        }}
      >
        跳到正文
      </a>
      {page ? (
        <>
          <div className="topline">{header}</div>
          <main key={route.visit} id="main" tabIndex={-1} className="inner" data-page={page}>
            <Suspense fallback={<Pending />}>
              <Screen route={route} />
            </Suspense>
          </main>
          <Footer />
        </>
      ) : (
        <>
          <div className="topline">{header}</div>
          <Home />
          <Footer />
        </>
      )}
      {message && (
        <div role="status" className="toast">
          {message}
        </div>
      )}
    </App.Provider>
  )
}
createRoot(document.getElementById('root')!).render(<Root />)

import './community.css'
import './navigation.css'
import './catalog.css'
