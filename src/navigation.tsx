import { useState } from 'react'
import { ArrowUpRight, Bell, Bookmark, ChevronRight, Menu, Search, UserRound } from 'lucide-react'
import { useApp, navigate } from './core'
import { repo } from './library'
import { Brand, Dialog, External, Link } from './ui'

const primary = [
  ['', '首页'],
  ['cases', '改稿案例'],
  ['skills', 'Skill 广场'],
  ['resources', '资源库'],
  ['forum', '写作论坛'],
  ['updates', '更新记录'],
]
const groups = [
  {
    label: '写作与研究',
    list: [
      ['cases', '改稿案例'],
      ['skills', 'Skill 广场'],
      ['resources', '资源库'],
      ['prompts', '写作指令库'],
      ['install', '安装助手'],
    ],
  },
  {
    label: '参与社区',
    list: [
      ['forum', '写作论坛'],
      ['forum?tab=wish', '许愿墙与路线图'],
      ['submit', '私人投稿'],
      ['studio/new', '提交 Skill'],
      ['contributions', '社区贡献'],
    ],
  },
  {
    label: '关于研页',
    list: [
      ['about', '社区介绍'],
      ['updates', '更新记录'],
      ['privacy', '隐私与社区规则'],
    ],
  },
]
export const titles: Record<string, string> = {
  ...Object.fromEntries(groups.flatMap((g) => g.list)),
  ...Object.fromEntries(primary),
  '': '管理学论文写作',
  search: '站内检索',
  about: '关于研页',
  shelf: '我的书架',
  skill: '项目详情',
  author: '作者',
  case: '改稿案例',
  resource: '模板详情',
  thread: '写作论坛',
  login: '登录',
  me: '个人中心',
  studio: '创作者中心',
  admin: '管理中心',
  report: '内容举报',
}

export function Header({ page }: { page: string }) {
  const { user, login, status, catalog } = useApp()
  const [menu, setMenu] = useState(false)
  const group =
    (
      {
        case: 'cases',
        skill: 'skills',
        install: 'skills',
        author: 'skills',
        resource: 'resources',
        prompts: 'resources',
        thread: 'forum',
        contributions: 'forum',
      } as Record<string, string>
    )[page] ?? page
  const unread = user?.notices.filter((n) => !n.seen).length
  const localOnly =
    status === 'static' ||
    status === 'error' ||
    (status === 'ready' && !catalog.access.github && !catalog.access.email)
  const shelves = user ? 'me?tab=saves' : 'shelf'
  return (
    <header className="site-head">
      <Brand />
      <nav aria-label="主导航">
        {primary.map(([key, name]) => (
          <Link key={key} to={key} aria-current={key === group ? 'page' : undefined}>
            {name}
          </Link>
        ))}
      </nav>
      <div className="head-actions">
        {page && page !== 'search' && (
          <Link to="search" className="icon head-search" aria-label="检索" title="检索">
            <Search size={18} />
          </Link>
        )}
        <Link
          to={shelves}
          className={'shelf-link' + (localOnly ? ' local' : '')}
          aria-label="我的书架"
          title="我的书架"
          aria-current={page === 'shelf' ? 'page' : undefined}
        >
          <Bookmark size={17} strokeWidth={1.6} />
          <span>{localOnly ? '我的书架' : '书架'}</span>
        </Link>
        {user ? (
          <Link to="me" className="account-link">
            {unread ? (
              <Bell aria-label={'未读消息 ' + unread + ' 条'} size={16} />
            ) : (
              <UserRound aria-hidden size={16} />
            )}
            我的研页
          </Link>
        ) : (
          !localOnly && (
            <button
              type="button"
              className="account-link"
              onClick={() => (page !== 'login' ? login() : navigate(''))}
            >
              {page === 'login' ? '首页' : '登录'}
            </button>
          )
        )}
        <button
          className="icon burger"
          type="button"
          aria-haspopup="dialog"
          aria-expanded={menu}
          aria-label="打开导航"
          onClick={() => setMenu(true)}
        >
          <Menu size={22} />
        </button>
      </div>
      {menu && (
        <Dialog title="研页 Folio" onClose={() => setMenu(false)}>
          <nav className="drawer" aria-label="移动导航">
            <div className="drawer-start">
              {[
                ['', '首页'],
                ['search', '站内检索'],
                [shelves, '我的书架'],
                ...(user ? [['me', '我的研页']] : []),
                ...(user?.admin ? [['admin', '管理中心']] : []),
              ].map(([key, name]) => (
                <Link key={key} to={key} onClick={() => setMenu(false)}>
                  {name}
                </Link>
              ))}
            </div>
            {groups.map(({ label, list }) => (
              <section key={label}>
                <h3>{label}</h3>
                <div>
                  {list.map(([key, name]) => (
                    <Link
                      key={key}
                      to={key}
                      onClick={() => setMenu(false)}
                      aria-current={key === group ? 'page' : undefined}
                    >
                      {name}
                      <ChevronRight size={14} />
                    </Link>
                  ))}
                </div>
              </section>
            ))}
          </nav>
        </Dialog>
      )}
    </header>
  )
}

export function Footer() {
  const { status } = useApp()
  const version = import.meta.env.VITE_FOLIO_REV || 'main'
  return (
    <footer>
      <div className="foot-content">
        <div className="foot-intro">
          <Brand />
          <p>管理学论文写作的开源 Skill 社区</p>
          <External href={repo + '/tree/' + version}>
            AGPL-3.0 · 源码 <ArrowUpRight size={14} />
          </External>
        </div>
        {groups.map(({ label, list }) => (
          <nav className="foot-links" aria-label={label} key={label}>
            <h2>{label}</h2>
            {list.map(([key, name]) => (
              <Link key={key} to={key}>
                {name}
              </Link>
            ))}
            {label === '关于研页' && <Link to="shelf">本机书架</Link>}
          </nav>
        ))}
        {(status === 'error' || status === 'static') && (
          <small>当前使用公开资料版。可继续查找写作工具、阅读案例和下载模板。</small>
        )}
      </div>
    </footer>
  )
}
