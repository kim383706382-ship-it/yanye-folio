import { useEffect, useRef, useState } from 'react'
import {
  MessageSquareText,
  Plus,
  CornerDownRight,
  Triangle,
  Send,
  Feather,
  ArrowUpRight,
  Trash,
  UserRound,
  FilePenLine,
  Flag,
  History,
  ChevronRight,
  SquarePen,
} from 'lucide-react'
import {
  useApp,
  request,
  useWork,
  localRead,
  localWrite,
  readHash,
  navigate,
  gitFetch,
  msg,
  type CommentItem,
  type Post,
} from './core'
import { categories, dateText, issueApi, repo } from './library'
import { kindLabels, stages } from './contracts'
import { tasks } from './cases'
import {
  Alert,
  Back,
  Banner,
  Button,
  Empty,
  External,
  Query,
  RowLink,
  Save,
  Section,
  Tabs,
  Link,
  Pending,
  Dialog,
} from './ui'
import { Confirm, GitForum, PrivateGate, Unavailable } from './gate'
import { postsToRows } from './thread-links'

type Params = { page: string; id: string; params: URLSearchParams }
export default function Community({ page, id, params }: Params) {
  if (page === 'thread') return <Thread id={id} params={params} />
  if (page === 'report')
    return (
      <PrivateGate title="举报或申请下架">
        <Report params={params} />
      </PrivateGate>
    )
  if (page === 'contributions') return <Contributions />
  return <Forum params={params} />
}
function AuthRecovery() {
  const { login } = useApp()
  return (
    <p className="note">
      如果登录已失效，可在此标签页{' '}
      <button className="text-link" type="button" onClick={() => login()}>
        重新登录
      </button>{' '}
      后继续。未发送的公开讨论暂存在本标签页。
    </p>
  )
}
function ExternalForum() {
  const [issues, set] = useState<{ title: string; url: string; number: number; comments: number }[]>([])
  useEffect(() => {
    let active = true
    gitFetch<any[]>(issueApi + '?state=open&per_page=24')
      .then((r) => {
        if (active && Array.isArray(r))
          set(
            r
              .filter((x) => !x.pull_request)
              .map((x) => ({ title: x.title, number: x.number, url: x.html_url, comments: x.comments })),
          )
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])
  return (
    <div className="panel">
      <h3>GitHub 公开讨论</h3>
      <p className="muted">
        站内发布暂不可用。可以用 GitHub 账号提出公开问题、回复和功能建议。请勿附上私稿或个人资料。
      </p>
      {issues.map((x) => (
        <External key={x.number} className="row-link" href={x.url}>
          <MessageSquareText />
          <div>
            <strong>{x.title}</strong>
            <small>GitHub · {x.comments} 条回复</small>
          </div>
          <ArrowUpRight size={14} />
        </External>
      ))}
      <div className="actions">
        <GitForum />
        <GitForum newPost />
      </div>
    </div>
  )
}
function Forum({ params }: { params: URLSearchParams }) {
  const { catalog, user, requireUser, status } = useApp()
  const wish = params.get('tab') === 'wish',
    chosen = params.get('project') || ''
  const [project, select] = useState(chosen),
    [q, set] = useState(''),
    [category, pick] = useState('全部')
  const [compose, write] = useState(params.get('new') === '1' && !!user)
  const [road, map] = useState('全部')
  const items = catalog.posts.filter(
    (p) =>
      (!wish || p.stage) &&
      (wish ? road === '全部' || road === p.stage : category === '全部' || p.category === category) &&
      (!project || project === p.project) &&
      (p.subject + p.author + p.body).toLowerCase().includes(q.toLowerCase().trim()),
  )
  if (wish) items.sort((a, b) => b.votes - a.votes || b.time - a.time)
  const route = 'forum?tab=' + (wish ? 'wish' : 'posts') + '&project=' + encodeURIComponent(project)
  const topic = (params.get('topic') || '').slice(0, 108)
  const offline = status !== 'loading' && (status !== 'ready' || !catalog.access.posting)
  const open = () => {
    if (requireUser(route + '&new=1&topic=' + encodeURIComponent(topic))) write(true)
  }
  useEffect(() => {
    if (params.get('new') === '1' && user) write(true)
  }, [user?.id, params.get('new')])
  return (
    <>
      <Banner
        title={wish ? '许愿墙与路线图' : '写作论坛'}
        art={wish ? 'road' : 'dialog'}
        intro={
          wish
            ? '提出你希望增加的功能，给建议投票，追踪作者的处理进度。'
            : '讨论论文里的具体难题，交流 Skill 用法，向作者提出改进建议。'
        }
        actions={
          <>
            {offline ? (
              <GitForum newPost title={topic} />
            ) : (
              <Button className="primary" onClick={open}>
                <Plus size={17} />
                {wish ? '许个愿' : '发起讨论'}
              </Button>
            )}
            <Link className="btn" to={'forum?project=' + project + (wish ? '' : '&tab=wish')}>
              {wish ? '全部讨论' : '许愿墙与路线图'}
            </Link>
          </>
        }
      />
      {topic && !compose && (
        <div className="callout">
          <div>
            <span className="eyebrow">来自改稿案例</span>
            <h3>{topic}</h3>
          </div>
          {!offline && <Button onClick={open}>以此为题</Button>}
        </div>
      )}
      <div className="workspace">
        <article>
          <div className="toolbar">
            <select aria-label="按项目查看" value={project} onChange={(e) => select(e.target.value)}>
              <option value="">所有项目</option>
              {catalog.projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <Query value={q} onChange={set} placeholder="搜索标题或内容" />
          </div>
          {wish ? (
            <Tabs names={['全部', ...stages]} value={road} onSelect={map} />
          ) : (
            <Tabs names={['全部', ...categories]} value={category} onSelect={pick} />
          )}
          <div className="rows">
            {items.map((p) => (
              <div className="feed-row" key={p.id}>
                {p.stage ? <Vote post={p} /> : <MessageSquareText size={20} />}
                <Link to={'thread/' + p.id} className="feed-link">
                  <div>
                    <strong>{p.subject}</strong>
                    <small>
                      {p.stage || p.category} · {p.author} · {dateText(p.time)}
                      {p.project
                        ? ' · ' + (catalog.projects.find((x) => x.id === p.project)?.name || '项目讨论')
                        : ''}
                    </small>
                  </div>
                  <span className="meta">{p.replies} 回复</span>
                  <ChevronRight size={16} />
                </Link>
              </div>
            ))}
            {status === 'loading' ? (
              <Pending />
            ) : !items.length && (!offline || q || project || category !== '全部' || road !== '全部') ? (
              <Empty
                title={
                  q || category !== '全部' || road !== '全部'
                    ? '暂时没有匹配的内容'
                    : wish
                      ? '还没有公开的愿望'
                      : '这里还没有公开讨论'
                }
              >
                {!offline && (
                  <Button className="quiet" onClick={open}>
                    {wish ? '添加一条愿望' : '分享你的第一个问题'}
                  </Button>
                )}
              </Empty>
            ) : null}
          </div>
          {offline && <ExternalForum />}
          <Section title="从改稿案例开始" sub="先看看其他研究情境中，同一个问题可以怎样处理。">
            {tasks.map((t, i) => (
              <RowLink key={i} title={t.problem} to={'case/' + i} meta={t.label} />
            ))}
          </Section>
        </article>
        <aside>
          <h3>{wish ? '愿望如何推进' : '讨论提示'}</h3>
          <p className="muted">
            {wish
              ? '登录后可以投票和撤回。作者和站长可更新进度，已发布的建议会标明对应的更新记录。'
              : '请交代写作任务、已尝试的方法和具体困难。公开讨论请隐去研究对象、未发表数据和个人信息。'}
          </p>
          <Link to="submit" className="side-link">
            私人投稿给站长 <ChevronRight size={15} />
          </Link>
          <Link to="contributions" className="side-link">
            社区贡献 <ChevronRight size={15} />
          </Link>
          <Link to="privacy" className="side-link">
            社区规则 <ChevronRight size={15} />
          </Link>
        </aside>
      </div>
      {compose && user && catalog.access.posting && (
        <Compose
          project={project}
          wish={wish}
          topic={topic}
          close={() => {
            write(false)
            if (params.has('new')) navigate(route)
          }}
        />
      )}
    </>
  )
}
function Compose({
  project,
  wish,
  topic,
  close,
}: {
  project: string
  wish: boolean
  topic: string
  close: () => void
}) {
  const { user, catalog, refresh, toast } = useApp()
  const cache = 'post-' + user!.id + '-' + project + '-' + (wish ? 'wish' : 'post')
  const [initial] = useState(() => {
    try {
      return JSON.parse(localRead(cache) || '{}')
    } catch {
      return {}
    }
  })
  const [subject, set] = useState<string>(initial.subject || topic),
    [body, write] = useState<string>(initial.body || ''),
    [cat, pick] = useState(initial.cat || (wish ? '功能建议' : categories[0])),
    [pid, link] = useState(initial.pid || project)
  const { run, busy, error } = useWork(),
    token = useRef<string>(initial.token || crypto.randomUUID())
  useEffect(
    () =>
      localWrite(
        cache,
        subject || body ? JSON.stringify({ subject, body, cat, pid, token: token.current }) : '',
      ),
    [subject, body, cat, pid],
  )
  return (
    <Dialog title={wish ? '许个愿' : '发起讨论'} onClose={() => !busy && close()}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void run(async () => {
            const v = await request('/posts', {
              token: token.current,
              subject,
              body,
              category: cat,
              project: pid,
            })
            localWrite(cache, '')
            await refresh()
            toast('已发布。')
            navigate('thread/' + v.id)
          })
        }}
      >
        <div className="form-grid">
          <label className="field">
            <span>分类</span>
            <select value={cat} onChange={(e) => pick(e.target.value)}>
              {categories.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>关联项目</span>
            <select value={pid} onChange={(e) => link(e.target.value)}>
              <option value="">全站讨论</option>
              {catalog.projects.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="field">
          <span>标题</span>
          <input
            value={subject}
            onChange={(e) => set(e.target.value)}
            required
            minLength={3}
            maxLength={108}
            placeholder="用一句话概括你的问题"
          />
        </label>
        <label className="field">
          <span>正文</span>
          <textarea
            rows={6}
            value={body}
            onChange={(e) => write(e.target.value)}
            placeholder={
              cat === '功能建议' ? '希望改进哪一步，解决什么问题？' : '说说你的写作场景、尝试和困惑。'
            }
            required
            minLength={5}
            maxLength={6000}
          />
        </label>
        <p className="note">以「{user?.name}」公开发布。请勿粘贴未发表的原稿。草稿暂存在当前标签页。</p>
        <Alert text={error} />
        {error && <AuthRecovery />}
        <div className="actions">
          <Button className="primary" busy={busy} type="submit">
            <Send size={16} />
            公开发布
          </Button>
          <Button disabled={busy} onClick={close}>
            稍后再写
          </Button>
          <Button
            disabled={busy}
            className="quiet"
            onClick={() => {
              localWrite(cache, '')
              close()
            }}
          >
            丢弃草稿
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
function Vote({ post, changed }: { post: Post; changed?: () => Promise<void> }) {
  const { user, refresh, requireUser } = useApp(),
    { busy, run, error } = useWork()
  const voted = !!user?.votes.includes(post.id)
  return (
    <div>
      <button
        type="button"
        className="vote"
        disabled={busy}
        aria-label={voted ? '撤回投票' : '为建议投票'}
        aria-pressed={voted}
        onClick={() => {
          if (requireUser())
            void run(async () => {
              await request('/vote', { post: post.id, enabled: !voted })
              await refresh()
              await changed?.()
            })
        }}
      >
        <Triangle size={12} />
        {post.votes}
      </button>
      <Alert text={error} />
    </div>
  )
}

function Thread({ id, params }: { id: string; params: URLSearchParams }) {
  const { user, status, requireUser, catalog, refresh, toast } = useApp()
  const [value, set] = useState<{ post: Post; comments: CommentItem[] } | null>(null),
    [failure, fail] = useState('')
  const { error, busy, run } = useWork()
  const draft = 'reply-' + (user?.id || '') + '-' + id
  const [body, write] = useState('')
  const token = useRef(crypto.randomUUID())
  const load = async () => {
    fail('')
    try {
      set(await request('/thread/' + encodeURIComponent(id)))
    } catch (e) {
      fail(msg(e))
    }
  }
  useEffect(() => {
    void load()
  }, [id])
  useEffect(() => {
    if (user) write(localRead(draft))
  }, [user?.id])
  if (failure && !value)
    return (
      <>
        <Back href="forum" name="写作论坛" title="帖子" />
        <Empty title={failure}>
          <div className="actions">
            <Button onClick={load}>重新加载</Button>
            <Link className="btn" to="forum">
              回到论坛
            </Link>
          </div>
        </Empty>
      </>
    )
  if (!value) return <Pending />
  const { post: p, comments } = value
  const project = catalog.projects.find((x) => x.id === p.project)
  const manager = user && (user.admin || project?.ownerId === user.id)
  const reload = async () => {
    await Promise.all([load(), refresh()])
  }
  const release = p.resolution && catalog.news.find((n) => n.id === p.resolution)
  return (
    <>
      <Back
        href={'forum?project=' + p.project + (p.stage ? '&tab=wish' : '')}
        name={p.stage ? '许愿墙' : '写作论坛'}
        title={p.category}
      />
      <div className="narrow reading-thread">
        <div className="reading">
          <div className="reading-meta">
            <span>{p.category}</span>
            {project && (
              <Link to={'skill/' + p.project} className="text-link">
                {project.name}
              </Link>
            )}
            {p.stage && <span className="tag">{p.stage}</span>}
          </div>
          <h1>{p.subject}</h1>
        </div>
        <div className="message">
          <div className="row-between">
            <div className="meta">
              {p.author} · {dateText(p.time)} {p.edited ? ' · 已编辑' : ''}
            </div>
            {p.stage && <Vote post={p} changed={load} />}
          </div>
          <p className="prose">{p.body}</p>
          <div className="actions">
            <Save target={'thread/' + p.id} />
            <ManageText kind="post" item={p} update={reload} />
          </div>
        </div>
        {release && (
          <RowLink
            to={'updates?project=' + p.project + '&item=' + release.id}
            title={release.title}
            sub="这条建议对应的发布记录"
          />
        )}
        {!!(manager && p.stage) && <Stage key={p.stage} post={p} update={reload} />}
        <Alert text={failure} />
        <Section title={'回复 · ' + comments.length}>
          {comments.map((r) => (
            <div className="message" key={r.id}>
              <div className="row-between">
                <span className="meta">
                  {r.author} · {dateText(r.time)} {r.edited ? ' · 已编辑' : ''}
                </span>
                <ManageText kind="reply" item={r} update={reload} />
              </div>
              <p className="prose">{r.body}</p>
            </div>
          ))}
          {!comments.length && <p className="muted">还没有人回复。可以分享具体做法，或补充研究情境。</p>}
        </Section>
        {status === 'ready' && catalog.access.posting ? (
          user ? (
            <form
              className="panel"
              onSubmit={(e) => {
                e.preventDefault()
                void run(async () => {
                  await request('/replies', { post: id, body, token: token.current })
                  localWrite(draft, '')
                  write('')
                  token.current = crypto.randomUUID()
                  await reload()
                  toast('回复已发布。')
                })
              }}
            >
              <label className="field">
                <span>以「{user.name}」回复</span>
                <textarea
                  required
                  value={body}
                  rows={4}
                  maxLength={4000}
                  placeholder="公开讨论请隐去个人信息和未发表的数据。"
                  onChange={(e) => {
                    write(e.target.value)
                    localWrite(draft, e.target.value)
                  }}
                />
              </label>
              <Alert text={error} />
              {error && <AuthRecovery />}
              <div className="actions">
                <Button type="submit" className="primary" busy={busy}>
                  发布回复
                </Button>
              </div>
            </form>
          ) : (
            <Button className="primary" onClick={() => requireUser('thread/' + id + '?reply=1')}>
              登录后回复
            </Button>
          )
        ) : (
          <Unavailable />
        )}
      </div>
    </>
  )
}
function ManageText({
  kind,
  item,
  update,
}: {
  kind: 'post' | 'reply'
  item: Post | CommentItem
  update: () => Promise<void>
}) {
  const { user, refresh, toast } = useApp()
  const [action, select] = useState(''),
    [body, write] = useState(item.body)
  const { run, busy, error } = useWork()
  if (user?.id !== item.authorId)
    return (
      <Link className="text-link" to={'report?kind=' + kind + '&id=' + item.id}>
        <Flag size={14} />
        举报
      </Link>
    )
  return (
    <div className="inline">
      <Button
        className="quiet"
        onClick={() => {
          write(item.body)
          select('edit')
        }}
      >
        编辑
      </Button>
      <Button className="quiet" onClick={() => select('remove')}>
        撤下
      </Button>
      {action === 'edit' && (
        <Dialog title="编辑正文" onClose={() => select('')}>
          <textarea
            value={body}
            rows={5}
            maxLength={kind === 'post' ? 6000 : 4000}
            aria-label="正文"
            onChange={(e) => write(e.target.value)}
          />
          <Alert text={error} />
          <div className="actions">
            <Button
              className="primary"
              busy={busy}
              onClick={() =>
                run(async () => {
                  await request('/manage-post', { id: item.id, kind, body })
                  await update()
                  select('')
                  toast('已修改。')
                })
              }
            >
              保存
            </Button>
          </div>
        </Dialog>
      )}
      {action === 'remove' && (
        <Confirm
          title={'撤下这条' + kindLabels[kind]}
          onClose={() => select('')}
          act={async () => {
            await request('/manage-post', { id: item.id, kind, hide: true })
            if (kind === 'post') {
              await refresh()
              navigate('forum')
            } else await update()
            toast('已从公开页面撤下。')
          }}
        >
          <p>这条内容将不再对其他读者展示。</p>
        </Confirm>
      )}
    </div>
  )
}
function Stage({ post, update }: { post: Post; update: () => Promise<void> }) {
  const { catalog, toast } = useApp(),
    { run, busy, error } = useWork()
  const [stage, set] = useState(post.stage),
    [resolution, pick] = useState(post.resolution || '')
  return (
    <div className="panel">
      <h3>更新路线图</h3>
      <div className="form-grid">
        <label className="field">
          <span>当前进度</span>
          <select value={stage} onChange={(e) => set(e.target.value)}>
            {stages.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        {stage === '已发布' && (
          <label className="field">
            <span>项目发布记录</span>
            <select value={resolution} onChange={(e) => pick(e.target.value)}>
              <option value="">请选择记录</option>
              {catalog.news
                .filter((n) => n.project === post.project)
                .map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.title}
                  </option>
                ))}
            </select>
          </label>
        )}
      </div>
      <Alert text={error} />
      <div className="actions">
        <Button
          busy={busy}
          disabled={stage === '已发布' && !resolution}
          onClick={() =>
            run(async () => {
              await request('/stage', { post: post.id, stage, resolution })
              await update()
              toast('路线图已更新。')
            })
          }
        >
          更新进度
        </Button>
      </div>
    </div>
  )
}
function Report({ params }: { params: URLSearchParams }) {
  const { toast } = useApp(),
    { run, busy, error } = useWork(),
    [body, write] = useState(''),
    [done, mark] = useState(false)
  const kind = params.get('kind') || '',
    target = params.get('id')
  return (
    <div className="narrow">
      <Banner
        title="举报或申请下架"
        art="none"
        intro="仅站长可见。请说明问题和你希望如何处理，不需要提交身份证件或敏感信息。"
      />
      {done ? (
        <Empty title="已收到，处理结果会通过站内消息告知你。">
          <Link to="me" className="text-link">
            我的研页
          </Link>
        </Empty>
      ) : (
        <form
          className="panel"
          onSubmit={(e) => {
            e.preventDefault()
            void run(async () => {
              await request('/reports', { kind, target, body })
              mark(true)
            })
          }}
        >
          <span className="meta">
            {kindLabels[kind]} · {target}
          </span>
          <label className="field">
            <span>具体原因</span>
            <textarea
              rows={6}
              value={body}
              required
              minLength={4}
              maxLength={1600}
              onChange={(e) => write(e.target.value)}
            />
          </label>
          <Alert text={error} />
          <div className="actions">
            <Button className="primary" type="submit" busy={busy}>
              发送给站长
            </Button>
          </div>
        </form>
      )}
    </div>
  )
}
function Contributions() {
  const { catalog } = useApp()
  return (
    <>
      <Back title="社区贡献" href="forum" name="写作论坛" />
      <Banner
        title="社区贡献"
        intro="感谢愿意分享工具、资源与写作经验的研究者。这里只列出主动选择展示的成员。"
        art="book"
      />
      <div className="narrow">
        {catalog.contributors.length ? (
          catalog.contributors.map((person, i) => (
            <RowLink
              title={person.name}
              key={person.id}
              icon={<span className="rank">{String(i + 1).padStart(2, '0')}</span>}
              meta={person.total + ' 项公开贡献'}
              to={'author/' + person.id}
            />
          ))
        ) : (
          <Empty title="还没有成员选择展示公开贡献">
            <Link className="text-link" to="me?tab=profile">
              管理我的展示偏好
            </Link>
          </Empty>
        )}
        <p className="note">
          每项已上架的项目、公开资源、帖子和回复各计一次。私人来稿、未发布材料和投票不参与统计。
        </p>
      </div>
    </>
  )
}
