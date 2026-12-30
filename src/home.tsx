import book from './night-folio.webp'
import { HomeShelves } from './home-shelves'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRight,
  BookOpen,
  Files,
  MessageSquareText,
  Layers2,
  Search,
  ChevronRight,
} from 'lucide-react'
import { tasks } from './cases'
import { notices } from './library'
import { useApp, navigate, updateFilters, type Catalog } from './core'
import { Empty, Query, Tabs, Link } from './ui'
import { mountNight } from './journal.js'

type Match = { title: string; kind: string; to: string; desc: string; terms: string }
export function buildSearch(c: Catalog): Match[] {
  return [
    ...tasks.map((t, i) => ({
      title: t.article,
      kind: '改稿案例',
      to: 'case/' + i,
      desc: t.problem,
      terms: [t.label, t.terms, t.draft, t.before, t.after, t.reason, t.edit, '改稿'].join(' '),
    })),
    ...c.projects.map((p) => ({
      title: p.name,
      kind: '写作工具',
      to: 'skill/' + p.id,
      desc: p.subtitle,
      terms:
        ' Skill ' +
        p.owner +
        p.summary +
        p.topics.join(' ') +
        (p.id === 'ld-skill' ? ' ld skill 假设推导 领导授权 员工建言 管理学 写作 学术' : ''),
    })),
    ...c.files.map((f) => ({
      title: f.title,
      kind: '资源模板',
      to: 'resource/' + f.id,
      desc: f.desc,
      terms:
        f.type +
        ' ' +
        (f.id === 'ppt'
          ? 'PPT 幻灯片 文献综述 汇报 模板 LD Skill'
          : f.id === 'excel'
            ? '文献综述 Excel xlsx 表格 整理 LD Skill'
            : ''),
    })),
    ...c.posts.map((p) => ({
      title: p.subject,
      kind: '社区讨论',
      to: 'thread/' + p.id,
      desc: p.category + ' · ' + p.author,
      terms: p.body,
    })),
    ...[...c.news, ...notices].map((n) => ({
      title: n.title,
      kind: '更新',
      to: 'updates?project=' + encodeURIComponent(n.project) + '&item=' + encodeURIComponent(n.id),
      desc: n.body,
      terms: n.project,
    })),
    {
      title: '本地安装与试用',
      kind: '使用指南',
      to: 'install',
      desc: '下载、安装并核对 LD Skill 是否可用。',
      terms: '安装 下载 布置 部署 setup install Codex 自检',
    },
    {
      title: '写作指令库',
      kind: '使用指南',
      to: 'prompts',
      desc: '按写作任务查找和复制指令。',
      terms: '提示词 prompt 模版 示例 模板 写作指令',
    },
  ]
}
const simplify = (s: string) => s.toLowerCase().replace(/[\s._-]+/g, '')
export function search(items: Match[], query: string) {
  const q = query
    .trim()
    .toLowerCase()
    .split(/[\s,，、]+/)
    .map(simplify)
    .filter(Boolean)
  if (!q.length) return []
  return items
    .map((r) => {
      const scores = q.map((x) => {
        const a = simplify(r.title),
          b = simplify(r.desc),
          c = simplify(r.kind + r.terms)
        return a === x ? 12 : a.includes(x) ? 8 : b.includes(x) ? 4 : c.includes(x) ? 2 : 0
      })
      return { r, score: scores.includes(0) ? -1 : scores.reduce<number>((a, b) => a + b, 0) }
    })
    .filter((x) => x.score !== -1)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.r)
}
function matchIcon(m: Match) {
  const x = m.kind
  return x === '社区讨论' ? (
    <MessageSquareText />
  ) : x === '资源模板' ? (
    <Files />
  ) : x === '写作工具' ? (
    <Layers2 />
  ) : (
    <BookOpen />
  )
}
export function Home() {
  const home = useRef<HTMLDivElement>(null),
    field = useRef<HTMLInputElement>(null)
  const { catalog } = useApp()
  const [q, setQ] = useState(''),
    [focus, setFocus] = useState(false),
    [idx, setIdx] = useState(-1)
  const docs = useMemo(() => buildSearch(catalog), [catalog])
  const result = useMemo(() => search(docs, q).slice(0, 4), [docs, q])
  const open = focus && q.trim().length > 0
  const searchRoute = 'search?q=' + encodeURIComponent(q.trim())
  useEffect(() => {
    const el = home.current!
    let clear: (() => void) | undefined
    const frame = requestAnimationFrame(() => {
      try {
        clear = mountNight(el)
      } catch {
        /* CSS provides a readable fallback */
      }
    })
    const key = (e: KeyboardEvent) => {
      if (
        e.key === '/' &&
        !document.querySelector('dialog[open]') &&
        document.activeElement !== field.current &&
        !e.metaKey &&
        !e.ctrlKey
      ) {
        e.preventDefault()
        field.current?.focus()
      }
    }
    document.addEventListener('keydown', key)
    return () => {
      cancelAnimationFrame(frame)
      clear?.()
      document.removeEventListener('keydown', key)
    }
  }, [])
  useEffect(() => {
    if (open && idx >= 0) document.getElementById('hit' + idx)?.scrollIntoView({ block: 'nearest' })
  }, [open, idx])
  const select = (j: number) => navigate(j >= 0 && result[j] ? result[j].to : searchRoute)
  return (
    <main id="main" tabIndex={-1} className="frontpage">
      <div className="stage" ref={home}>
        <div className="page-frame hero">
          <div className="hero-copy">
            <div className="kicker">
              <span aria-hidden="true" />
              开源 <em>Skill</em> 社区
            </div>
            <h1>管理学论文写作</h1>
            <p className="hero-intro">读改稿案例，找写作工具，与同行讨论研究中的难题。</p>
            <form
              role="search"
              className="hero-search"
              onSubmit={(e) => {
                e.preventDefault()
                select(idx)
              }}
              onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget)) setFocus(false)
              }}
            >
              <div className="search-box">
                <Search strokeWidth={1.65} size={21} />
                <input
                  ref={field}
                  type="search"
                  role="combobox"
                  aria-controls="suggestions"
                  aria-autocomplete="list"
                  aria-expanded={open}
                  aria-activedescendant={open && idx >= 0 ? 'hit' + idx : undefined}
                  aria-label="检索 Skill、论文模板或写作问题"
                  spellCheck={false}
                  autoComplete="off"
                  value={q}
                  placeholder="搜索 Skill、模板或写作问题"
                  aria-keyshortcuts="/"
                  maxLength={96}
                  onFocus={() => setFocus(true)}
                  onClick={() => setFocus(true)}
                  onChange={(e) => {
                    setQ(e.target.value)
                    setFocus(true)
                    setIdx(-1)
                  }}
                  onKeyDown={(e) => {
                    if (e.nativeEvent.isComposing) return
                    if (e.key === 'Escape' && open) {
                      e.preventDefault()
                      setFocus(false)
                      setIdx(-1)
                    }
                    if (open && ['ArrowDown', 'ArrowUp'].includes(e.key)) {
                      e.preventDefault()
                      const n = result.length + 1
                      setIdx((j) =>
                        j === -1 && e.key === 'ArrowUp'
                          ? n - 1
                          : (j + (e.key === 'ArrowUp' ? -1 : 1) + n) % n,
                      )
                    }
                  }}
                />
                <button className="search-submit" aria-label="查看检索结果">
                  <ArrowRight size={20} />
                </button>
              </div>
              <div
                className="suggest"
                id="suggestions"
                role="listbox"
                aria-label="匹配结果"
                hidden={!open}
              >
                {result.map((m, j) => (
                  <button
                    type="button"
                    role="option"
                    key={m.to + j}
                    onMouseDown={(e) => e.preventDefault()}
                    aria-selected={j === idx}
                    id={'hit' + j}
                    onClick={() => select(j)}
                  >
                    <span>
                      {matchIcon(m)}
                      <span>{m.title}</span>
                    </span>
                    <small>{m.kind}</small>
                  </button>
                ))}
                <button
                  type="button"
                  role="option"
                  onMouseDown={(e) => e.preventDefault()}
                  aria-selected={idx === result.length}
                  id={'hit' + result.length}
                  onClick={() => select(-1)}
                >
                  {result.length ? '查看全部匹配结果' : '暂无匹配，查看其他写作任务'}
                  <ChevronRight size={16} />
                </button>
              </div>
            </form>
            <nav className="hero-shortcuts direct-links" aria-label="常用入口">
              <span>常用</span>
              <Link to="skill/ld-skill">LD Skill</Link>
              <Link to="resource/excel">文献梳理表</Link>
              <Link to="resource/ppt">汇报 PPT</Link>
            </nav>
            <nav className="hero-shortcuts compact-links" aria-label="常用栏目">
              <Link to="skills">
                <Layers2 />
                Skill 广场
              </Link>
              <Link to="resources">
                <Files />
                资源库
              </Link>
              <Link to="forum">
                <MessageSquareText />
                写作论坛
              </Link>
            </nav>
          </div>
          <div className="scene" aria-hidden="true">
            <canvas />
            <img src={book} width="1610" height="977" alt="" fetchPriority="high" draggable="false" />
          </div>
        </div>
      </div>
      <HomeShelves />
    </main>
  )
}
export function SearchPage({ params }: { params: URLSearchParams }) {
  const { catalog } = useApp()
  const [q, set] = useState((params.get('q') || '').slice(0, 96))
  const [f, filter] = useState(params.get('kind') || '全部')
  const all = useMemo(() => search(buildSearch(catalog), q), [catalog, q])
  const categories = ['全部', ...new Set(all.map((m) => m.kind))]
  const active = categories.includes(f) ? f : '全部'
  const result = all.filter((m) => active === '全部' || m.kind === active)
  const groups = Array.from(new Set(result.map((m) => m.kind)))
  const query = (value: string) => {
    set(value)
    filter('全部')
    updateFilters({ q: value, kind: '' })
  }
  const typed = !!q.trim()
  return (
    <>
      <div className="finder">
        <h1>站内检索</h1>
        <Query value={q} onChange={query} placeholder="输入写作问题、关键词或 Skill 名称" />
        {!typed && (
          <div className="finder-examples">
            <span>试着搜索</span>
            {['员工建言', '文献综述', 'LD Skill', 'Excel'].map((s) => (
              <button key={s} type="button" onClick={() => query(s)}>
                {s}
              </button>
            ))}
          </div>
        )}
      </div>
      {!typed && (
        <nav className="search-start" aria-label="按类型浏览">
          {[
            ['cases', '改稿案例', '按写作任务对照原稿与修订稿'],
            ['skills', 'Skill 广场', '查看工具用法、来源和安装方式'],
            ['resources', '资源库', '预览和下载研究模板'],
            ['prompts', '写作指令库', '按任务复制可直接使用的指令'],
            ['forum', '写作论坛', '查找讨论或提出问题'],
            ['updates', '更新记录', '查看项目版本和站点公告'],
          ].map(([path, title, desc]) => (
            <Link to={path} key={path}>
              <div>
                <h2>{title}</h2>
                <p>{desc}</p>
              </div>
              <ChevronRight size={17} />
            </Link>
          ))}
        </nav>
      )}
      {typed && all.length > 0 && (
        <div className="toolbar catalogue-filters finder-filter">
          <Tabs
            names={categories}
            value={active}
            label="按内容类型筛选"
            onSelect={(v) => {
              filter(v)
              updateFilters({ kind: v === '全部' ? '' : v })
            }}
          />
          <span aria-live="polite" className="meta">
            {result.length} 条结果
          </span>
        </div>
      )}
      {typed && (
        <div className="result-list">
          {groups.map((kind) => {
            const items = result.filter((m) => m.kind === kind)
            return (
              <section key={kind} className="result-group">
                <div className="list-heading">
                  <h2>{kind}</h2>
                  <span>{items.length} 条</span>
                </div>
                {items.map((m, j) => (
                  <Link to={m.to} className="row-link" key={m.to + j}>
                    {matchIcon(m)}
                    <div>
                      <strong>{m.title}</strong>
                      <small>{m.desc}</small>
                    </div>
                    <ChevronRight size={17} />
                  </Link>
                ))}
              </section>
            )
          })}
          {!result.length && (
            <Empty title="没有找到相关内容">
              <p>可以缩短搜索词，或直接选择写作任务。</p>
              <div className="inline">
                <button className="text-link" type="button" onClick={() => query('')}>
                  清除检索词
                </button>
                <Link to="cases" className="text-link">
                  浏览改稿案例
                </Link>
                <Link className="text-link" to="skills">
                  浏览 Skill 广场
                </Link>
              </div>
            </Empty>
          )}
        </div>
      )}
    </>
  )
}
