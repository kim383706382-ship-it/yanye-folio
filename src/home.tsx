import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Files,
  MessageSquareText,
  Layers2,
  Search,
  ChevronRight,
} from 'lucide-react'
import { tasks } from './cases'
import { topics, notices } from './library'
import { useApp, navigate, type Catalog } from './core'
import { Banner, Empty, Query, Tabs, Link } from './ui'
import { mountNight } from './journal.js'

type Match = { title: string; kind: string; to: string; desc: string; terms: string }
export function buildSearch(c: Catalog): Match[] {
  return [
    ...tasks.map((t, i) => ({
      title: t.article,
      kind: '改稿案例',
      to: 'case/' + i,
      desc: t.problem,
      terms: t.label + t.terms + t.draft + ' 员工建言 改稿',
    })),
    ...c.projects.map((p) => ({
      title: p.name,
      kind: '写作工具',
      to: 'skill/' + p.id,
      desc: p.subtitle,
      terms:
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
      to: 'updates?project=' + n.project,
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
      terms: '提示词 prompt 模版 示例 模板',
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
  return items
    .map((r) => {
      let scores = q.map((x) => {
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
export function Home({ header }: { header: React.ReactNode }) {
  const home = useRef<HTMLDivElement>(null),
    field = useRef<HTMLInputElement>(null)
  const { catalog } = useApp()
  const [q, setQ] = useState(''),
    [i, setI] = useState(1),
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
  const select = (j: number) => navigate(j >= 0 && result[j] ? result[j].to : searchRoute)
  return (
    <div className={'stage' + (open ? ' looking' : '')} ref={home}>
      <div className="scene" aria-hidden="true">
        <canvas />
        <canvas />
        <canvas />
        <canvas />
        <canvas />
      </div>
      {header}
      <main id="main" tabIndex={-1} className="hero">
        <div className="kicker">
          开源 <em>Skill</em> 社区
        </div>
        <h1>管理学论文写作</h1>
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
              placeholder={
                window.innerWidth < 415 ? '搜索 Skill、模板或问题' : '搜索 Skill、论文模板或写作问题'
              }
              maxLength={96}
              onFocus={() => setFocus(true)}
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
          <div className="suggest" id="suggestions" role="listbox" aria-label="匹配结果" hidden={!open}>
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
        <Link to={'case/' + i} className="example">
          <span>改稿示例</span>
          <span>{tasks[i].article}</span>
          <ArrowUpRight size={15} />
        </Link>
      </main>
      <nav className="rs-topics" aria-label="按写作任务查找">
        {topics.map((name, j) => (
          <button
            key={name}
            onFocus={() => setI(j)}
            onPointerEnter={(e) => {
              if (e.pointerType === 'mouse') setI(j)
            }}
            onClick={() => navigate('case/' + j)}
          >
            <span>{name}</span>
          </button>
        ))}
      </nav>
    </div>
  )
}
export function SearchPage({ params }: { params: URLSearchParams }) {
  const { catalog } = useApp()
  const [q, set] = useState((params.get('q') || '').slice(0, 96))
  const [f, filter] = useState('全部')
  const all = search(buildSearch(catalog), q),
    categories = ['全部', ...new Set(all.map((m) => m.kind))]
  const rows = all.filter((r) => f === '全部' || f === r.kind)
  return (
    <>
      <Banner
        kicker="研页 Folio"
        title="站内检索"
        intro="从写作问题出发，查找相关案例、Skill、模板和讨论。"
        art="library"
      />
      <div className="toolbar">
        <Query
          value={q}
          onChange={(s) => {
            set(s)
            filter('全部')
            history.replaceState(null, '', '#/search?q=' + encodeURIComponent(s))
          }}
          placeholder="输入写作问题或关键词"
        />
        <span className="meta">{rows.length} 条结果</span>
      </div>
      <Tabs value={f} names={categories} onSelect={filter} />
      <div className="rows">
        {rows.map((m, j) => (
          <Link to={m.to} className="row-link" key={m.to + j}>
            {matchIcon(m)}
            <div>
              <strong>{m.title}</strong>
              <small>{m.desc}</small>
            </div>
            <span className="meta">{m.kind}</span>
            <ChevronRight size={17} />
          </Link>
        ))}
        {!rows.length && (
          <Empty title="没有找到相关内容">
            <p>试试「员工建言」「研究设计」或「文献综述」。</p>
            <Link to="skills" className="text-link">
              浏览 Skill 广场
            </Link>
          </Empty>
        )}
      </div>
    </>
  )
}
