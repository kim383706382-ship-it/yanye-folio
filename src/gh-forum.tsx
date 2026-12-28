import { useEffect, useState } from 'react'
import {
  ArrowUpRight,
  Plus,
  MessageSquareText,
  ThumbsUp,
  ChevronRight,
  ExternalLink,
  RefreshCw,
} from 'lucide-react'
import { useApp, gitFetch } from './core'
import { issueApi, repo, dateText, categories } from './library'
import { stages } from './contracts'
import { Alert, Button, CheckField, Dialog, Empty, External, Pending, Link } from './ui'
type Filter = { wish: boolean; project: string; q: string; category: string; road: string }
type GitPost = {
  title: string
  url: string
  id: number
  author: string
  date: string
  body: string
  comments: number
  votes: number
  kind: string
  project: string
  stage: string
}
export function parseIssue(x: any): GitPost | null {
  if (
    !x ||
    x.pull_request ||
    !Number.isSafeInteger(x.number) ||
    x.number < 1 ||
    typeof x.title !== 'string'
  )
    return null
  const body = String(x.body || '').slice(0, 12000)
  const labels = (x.labels || []).map((a: any) => a.name)
  const kind =
    categories.find((c) => x.title.startsWith('【' + c + '】') || labels.includes(c)) ||
    (labels.includes('enhancement') ? '功能建议' : '使用答疑')
  const stage =
    kind === '功能建议'
      ? stages.find((s) => labels.includes(s)) || (x.state === 'closed' ? '已关闭' : '待讨论')
      : ''
  return {
    title: x.title.replace(/^【(论文写作|研究方法|使用答疑|功能建议)】\s*/, ''),
    id: x.number,
    url: repo + '/issues/' + x.number,
    author: String(x.user?.login || 'GitHub'),
    date: String(x.created_at),
    body,
    kind,
    stage,
    project: body.match(/^关联项目\s+([a-z0-9-]+)\s*$/m)?.[1] || '',
    comments: Number(x.comments || 0),
    votes: Number(x.reactions?.['+1'] || 0),
  }
}
export function GitHubCompose({
  topic,
  filter,
  close,
}: {
  topic: string
  filter: Filter
  close: () => void
}) {
  const { catalog } = useApp()
  const [subject, set] = useState(topic),
    [category, pick] = useState(
      filter.wish ? '功能建议' : filter.category === '全部' ? '论文写作' : filter.category,
    ),
    [project, select] = useState(filter.project),
    [agreed, approve] = useState(false)
  const body = project ? '关联项目 ' + project + '\n\n' : ''
  const fields =
    category === '功能建议'
      ? ['写作场景', '目前的困难', '希望增加的功能']
      : ['写作情境', '我尝试过的方法', '想请教的问题']
  const query = new URLSearchParams({
    title: '【' + category + '】' + subject.trim(),
    body: body + fields.map((x) => '### ' + x + '\n\n').join('\n'),
  })
  return (
    <Dialog title={filter.wish ? '提出功能建议' : '发起公开讨论'} onClose={close}>
      <p>填写公开标题，再到 GitHub 补充正文。需要登录 GitHub 并确认发布后，帖子才会公开。</p>
      <div className="form-grid">
        <label className="field">
          <span>分类</span>
          <select value={category} onChange={(e) => pick(e.target.value)}>
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>关联项目</span>
          <select value={project} onChange={(e) => select(e.target.value)}>
            <option value="">全站讨论</option>
            {catalog.projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="field">
        <span>公开标题</span>
        <input
          value={subject}
          minLength={3}
          maxLength={108}
          placeholder="例如 如何区分建言意愿和实际行为？"
          onChange={(e) => set(e.target.value)}
        />
      </label>
      <CheckField checked={agreed} onChange={approve}>
        我知道帖子是公开的。标题将随链接传递给 GitHub，不包含私稿或个人信息。
      </CheckField>
      <div className="actions">
        {agreed && subject.trim().length >= 3 ? (
          <External className="btn primary" href={repo + '/issues/new?' + query.toString()}>
            去 GitHub 补充正文 <ArrowUpRight size={15} />
          </External>
        ) : (
          <Button disabled className="primary">
            去 GitHub 补充正文
          </Button>
        )}
        <Button onClick={close}>取消</Button>
      </div>
    </Dialog>
  )
}
export function GitHubThreads({ filter: f, newTopic }: { filter: Filter; newTopic: () => void }) {
  const { catalog } = useApp()
  const [issues, set] = useState<GitPost[]>([]),
    [busy, wait] = useState(true),
    [failure, error] = useState(false),
    [turn, retry] = useState(0)
  useEffect(() => {
    let mounted = true
    wait(true)
    error(false)
    gitFetch<unknown[]>(issueApi + '?state=all&per_page=60&sort=updated')
      .then((data) => {
        if (mounted && Array.isArray(data)) set(data.map(parseIssue).filter((x): x is GitPost => !!x))
      })
      .catch(() => {
        if (mounted) error(true)
      })
      .finally(() => {
        if (mounted) wait(false)
      })
    return () => {
      mounted = false
    }
  }, [turn])
  const active = issues.filter(
    (x) =>
      (!f.wish || x.kind === '功能建议') &&
      (f.wish
        ? f.road === '全部' || x.stage === f.road
        : f.category === '全部' || f.category === x.kind) &&
      (!f.project || x.project === f.project) &&
      (x.title + x.author + x.body).toLowerCase().includes(f.q.toLowerCase().trim()),
  )
  if (f.wish) active.sort((a, b) => b.votes - a.votes)
  const specific = f.project || f.q || f.category !== '全部' || f.road !== '全部'
  return (
    <section className="external-forum">
      <div className="row-between">
        <div className="eyebrow">GitHub · 公开讨论</div>
        <button
          type="button"
          className="icon"
          aria-label="刷新 GitHub 讨论"
          onClick={() => retry(turn + 1)}
          disabled={busy}
        >
          <RefreshCw size={16} className={busy ? 'spin' : ''} />
        </button>
      </div>
      {failure ? (
        <p className="note">暂时无法读取公开帖子。可以在下方直接打开 GitHub 查看或回复。</p>
      ) : busy ? (
        <Pending />
      ) : active.length ? (
        active.map((x) => (
          <External key={x.id} className="row-link" href={x.url}>
            {x.stage ? (
              <span className="inline">
                <ThumbsUp size={16} />
                {x.votes}
              </span>
            ) : (
              <MessageSquareText size={18} />
            )}
            <div>
              <strong>{x.title}</strong>
              <small>
                {x.stage || x.kind} · {x.author} · {dateText(x.date)}
                {x.project
                  ? ' · ' + (catalog.projects.find((p) => p.id === x.project)?.name || x.project)
                  : ''}
              </small>
            </div>
            <span className="meta">{x.comments} 回复</span>
            <ArrowUpRight size={16} />
          </External>
        ))
      ) : (
        <Empty
          title={
            specific ? '还没有匹配的公开帖子' : f.wish ? '暂时没有公开的功能建议' : '这里还没有公开的讨论'
          }
        >
          <Button className="quiet" onClick={newTopic}>
            <Plus size={16} />
            {f.wish ? '分享你希望增加的功能' : '提出一个具体的写作问题'}
          </Button>
        </Empty>
      )}
      <div className="note">
        <p>
          {f.wish
            ? '在 GitHub 的原帖上点 👍 为建议投票。进度来自项目维护者添加的标签。'
            : '站内展示最近更新的 GitHub 公开帖子。点击帖子可在 GitHub 登录后回复。请勿粘贴私稿。'}
        </p>
        <External href={repo + '/issues'}>
          查看全部 GitHub 讨论 <ArrowUpRight size={14} />
        </External>
      </div>
    </section>
  )
}
