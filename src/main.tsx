import { useCallback, useEffect, useRef, useState, lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { Menu, Search, ChevronRight, ArrowUpRight, Bell, Feather } from 'lucide-react'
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
import { repo } from './library'
import { Brand, Button, Dialog, External, Link, Pending, RowLink } from './ui'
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
const entries = [
  ['skills', 'Skill 广场'],
  ['resources', '资源库'],
  ['forum', '写作论坛'],
  ['updates', '更新记录'],
]
const other = [
  ['search', '站内检索'],
  ['install', '安装助手'],
  ['prompts', '写作指令库'],
  ['submit', '私人投稿'],
  ['studio/new', '提交 Skill'],
  ['shelf', '我的书架'],
  ['about', '关于研页'],
]
const titles: Record<string, string> = {
  ...Object.fromEntries([...entries, ...other]),
  '': '管理学论文写作',
  skill: '项目详情',
  author: '作者',
  case: '改稿案例',
  resource: '模板详情',
  thread: '写作论坛',
  login: '登录',
  me: '个人中心',
  studio: '创作者中心',
  admin: '管理中心',
  privacy: '隐私与社区规则',
  report: '内容举报',
  contributions: '社区贡献',
}
function Header({ page }: { page: string }) {
  const { user, login, status, catalog } = useApp(),
    [menu, set] = useState(false)
  const group =
    (
      {
        skill: 'skills',
        author: 'skills',
        resource: 'resources',
        prompts: 'resources',
        thread: 'forum',
      } as Record<string, string>
    )[page] || page
  const unread = user?.notices.filter((n) => !n.seen).length
  return (
    <header className="site-head">
      <Brand />
      <nav aria-label="主导航">
        {entries.map(([key, name]) => (
          <Link to={key} key={key} aria-current={key === group ? 'page' : undefined}>
            {name}
          </Link>
        ))}
      </nav>
      <div className="head-actions">
        {page && (
          <Link to="search" className="icon head-search" aria-label="检索">
            <Search size={19} />
          </Link>
        )}
        {user ? (
          <Link to="me" className="account-link">
            {unread ? <Bell aria-label={'未读消息 ' + unread + ' 条'} size={15} /> : null}我的研页
          </Link>
        ) : status === 'static' ||
          status === 'error' ||
          (status === 'ready' && !catalog.access.github && !catalog.access.email) ? (
          <Link to="shelf" className="account-link">
            我的书架
          </Link>
        ) : (
          <button
            className="account-link"
            onClick={() => {
              if (page !== 'login') login()
              else navigate('')
            }}
          >
            {page === 'login' ? '首页' : '登录'}
          </button>
        )}
        <button className="icon burger" aria-label="打开导航" onClick={() => set(true)}>
          <Menu size={21} />
        </button>
      </div>
      {menu && (
        <Dialog title="研页 Folio" onClose={() => set(false)}>
          <nav className="drawer" aria-label="移动导航">
            {[
              ...entries,
              ...other,
              ...(user ? [['me', '我的研页']] : []),
              ...(user?.admin ? [['admin', '管理中心']] : []),
            ].map(([key, name]) => (
              <Link key={key} to={key} onClick={() => set(false)}>
                {name}
                <ChevronRight size={16} />
              </Link>
            ))}
          </nav>
        </Dialog>
      )}
    </header>
  )
}
function Footer() {
  const { status } = useApp()
  const version = import.meta.env.VITE_FOLIO_REV || 'main'
  return (
    <footer>
      <div className="foot-content">
        <div>
          <Brand />
          <p>管理学论文写作 · 开源 Skill 社区</p>
        </div>
        <div className="foot-links">
          <Link to="about">关于研页</Link>
          <Link to="shelf">本机书架</Link>
          <Link to="submit">私人投稿</Link>
          <Link to="contributions">社区贡献</Link>
          <Link to="privacy">隐私与社区规则</Link>
          <External href={repo + '/tree/' + version}>
            AGPL-3.0 · 源码 <ArrowUpRight size={13} />
          </External>
        </div>
        {(status === 'error' || status === 'static') && (
          <small>当前使用公开资料版。可继续查找写作工具、阅读案例和下载模板。</small>
        )}
      </div>
    </footer>
  )
}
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
      return <SkillPage id={id} />
    case 'author':
      return <AuthorPage id={id} />
    case 'case':
      return <CasePage id={id} />
    case 'install':
      return <Install />
    case 'resources':
      return <Resources />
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
  const header = <Header page={page} key={route.route} />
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
          <main key={route.route} id="main" tabIndex={-1} className="inner">
            <Suspense fallback={<Pending />}>
              <Screen route={route} />
            </Suspense>
          </main>
          <Footer />
        </>
      ) : (
        <>
          <Home header={header} />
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
