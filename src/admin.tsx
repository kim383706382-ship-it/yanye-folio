import { useEffect, useState } from 'react'
import {
  Check,
  ChevronRight,
  Clock,
  Download,
  ExternalLink,
  FileText,
  History,
  Inbox,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react'
import { type Mail, type Upload, type Version, request, useApp, useWork, navigate } from './core'
import { dateText, type Skill, sizeText } from './library'
import { fieldLabels, kindLabels, sensitive } from './contracts'
import {
  Alert,
  Back,
  Banner,
  Button,
  CheckField,
  Dialog,
  Empty,
  External,
  Link,
  Pending,
  Section,
  Tabs,
  RowLink,
} from './ui'
import { PrivateGate, ReleaseNote } from './gate'
import { Attachment } from './account'

type Entry = Upload & { author: string }
type Report = {
  id: string
  kind: string
  target: string
  parent?: string
  author: string
  body: string
  time: number
}
type Log = {
  id: string
  time: number
  kind: string
  target: string
  action: string
  reviewer: string
  reason: string
}
type Queue = {
  versions: Version[]
  resources: Entry[]
  submissions: Mail[]
  reports: Report[]
  history: (Version & { hidden: number })[]
  decisions: Log[]
  packages: Upload[]
}
type Refresh = { reload: () => Promise<void> }
const sections = {
  versions: '项目审核',
  resources: '资源审核',
  letters: '私人收件',
  reports: '举报与下架',
  publish: '站点公告',
  history: '版本与回退',
  logs: '操作记录',
}
function Value({ field, value, files }: { field: string; value: unknown; files: Upload[] }) {
  if (!value) return <span className="muted">未填写</span>
  if (field === 'file') {
    const f = files.find((x) => x.id === value)
    if (!f) return <span>安装包原件不可用</span>
    return (
      <div>
        {f.name} · {sizeText(f.size)}
        <br />
        {f.expires > Date.now() && f.status !== 'withdrawn' ? (
          <a className="text-link" href={'/api/files/' + f.id} download>
            下载检查
          </a>
        ) : (
          <span>原件已到期</span>
        )}
        {f.publicId && (
          <a className="text-link" href={'/api/public/' + f.publicId} download>
            公开版本
          </a>
        )}
      </div>
    )
  }
  if (field === 'download' || field === 'source')
    return (
      <External href={String(value)}>
        {String(value)} <ExternalLink size={13} />
      </External>
    )
  return <span className="preserve">{Array.isArray(value) ? value.join(' · ') : String(value)}</span>
}
function VersionReview({
  entry: v,
  files,
  reload,
  rollback = false,
}: Refresh & { entry: Version; files: Upload[]; rollback?: boolean }) {
  const { catalog, toast } = useApp(),
    { run, busy, error } = useWork()
  const [note, set] = useState(''),
    [checked, verify] = useState(false),
    [confirm, ask] = useState('')
  const base = catalog.projects.find((p) => p.id === v.project),
    next = v.data
  const decide = () =>
    run(async () => {
      await request('/admin/version', { id: v.id, action: confirm, reason: note, checked })
      ask('')
      await reload()
      toast(
        confirm === 'return'
          ? '已退回作者。'
          : confirm === 'rollback'
            ? '已回退到指定版本。'
            : '新版已发布。',
      )
    })
  const title = confirm === 'return' ? '退回修改' : confirm === 'rollback' ? '恢复此版本' : '批准并上架'
  const fields = Object.keys(fieldLabels) as (keyof Skill)[]
  return (
    <article className="panel review-version">
      <div className="row-between">
        <h3>
          {next.name} · {next.version}
        </h3>
        <span className="tag">{rollback ? '历史版本' : base ? '项目更新' : '首次上架'}</span>
      </div>
      <p className="muted">
        {v.author} · {dateText(v.time)} · {v.project}
      </p>
      <div className="version-grid">
        <div className="diff-header">
          <span>字段</span>
          <span>当前公开版</span>
          <span>{rollback ? '拟恢复版' : '待审核版'}</span>
        </div>
        {fields.map((k) => {
          if (!base?.[k] && !next[k]) return null
          const change = JSON.stringify(base?.[k]) !== JSON.stringify(next[k]),
            priority = change && sensitive.some((x) => x === k)
          return (
            <div className={'diff-row' + (priority ? ' critical' : change ? ' changed' : '')} key={k}>
              <div>
                {fieldLabels[k]}
                {change && <small>{priority ? '重点核查' : '有变动'}</small>}
              </div>
              <div>
                <small>当前版</small>
                <Value field={k} value={base?.[k]} files={files} />
              </div>
              <div>
                <small>{rollback ? '拟恢复' : '待审核'}</small>
                <Value field={k} value={next[k]} files={files} />
              </div>
            </div>
          )
        })}
      </div>
      <label className="field">
        <span>审核意见或回退原因</span>
        <textarea
          rows={3}
          maxLength={950}
          value={note}
          onChange={(e) => set(e.target.value)}
          placeholder="意见会发给作者，并写入站内审核记录。"
        />
      </label>
      <CheckField checked={checked} onChange={verify}>
        已核实作者授权、下载地址、安装包和指令。我已实际检查可用性与权限变化，确认可以公开。
      </CheckField>
      <div className="actions">
        <Button
          className="primary"
          disabled={!checked || note.trim().length < 2}
          onClick={() => ask(rollback ? 'rollback' : 'approve')}
        >
          {rollback ? '恢复此版本' : '批准并上架'}
        </Button>
        {!rollback && (
          <Button disabled={note.trim().length < 2} onClick={() => ask('return')}>
            退回修改
          </Button>
        )}
      </div>
      {confirm && (
        <Dialog
          title={title}
          onClose={() => {
            if (!busy) ask('')
          }}
        >
          <p>
            {v.data.name} · {v.data.version}
          </p>
          <p className="note">
            {confirm === 'return'
              ? '作者会收到审核意见，当前公开版保持不变。'
              : '确认后，项目下载与更新记录将同步改变，关注者会收到消息。'}
          </p>
          <Alert text={error} />
          <div className="actions">
            <Button className="primary" busy={busy} onClick={decide}>
              确认{title}
            </Button>
            <Button disabled={busy} onClick={() => ask('')}>
              取消
            </Button>
          </div>
        </Dialog>
      )}
    </article>
  )
}
function ResourceReview({ file: f, reload }: Refresh & { file: Entry }) {
  const { run, busy, error } = useWork(),
    { toast } = useApp()
  const [name, title] = useState(f.name.replace(/\.[^.]+$/, '')),
    [ok, verify] = useState(false),
    [reason, set] = useState(''),
    [confirm, ask] = useState(false)
  const decide = (action: string) =>
    run(async () => {
      await request('/admin/resource', { id: f.id, action, title: name, reason })
      ask(false)
      await reload()
      toast(action === 'approve' ? '已发布审核过的独立副本。' : '资源已退回。')
    })
  return (
    <div className="panel">
      <h3>{f.name}</h3>
      <p className="meta">
        {f.author} · {sizeText(f.size)} · {dateText(f.expires)} 到期
      </p>
      <p className="prose">{f.note}</p>
      <p className="note">提交人逐件授权 · {f.license}</p>
      <div className="actions">
        <a className="btn" href={'/api/files/' + f.id} download>
          <Download size={16} />
          核对原件
        </a>
      </div>
      <label className="field">
        <span>公开标题</span>
        <input value={name} maxLength={90} onChange={(e) => title(e.target.value)} />
      </label>
      <label className="field">
        <span>处理意见</span>
        <textarea rows={3} maxLength={800} value={reason} onChange={(e) => set(e.target.value)} />
      </label>
      <CheckField checked={ok} onChange={verify}>
        已检查授权、附件内容、文件名、元数据和说明，确认可以公开。
      </CheckField>
      {!confirm && <Alert text={error} />}
      <div className="actions">
        <Button
          className="primary"
          disabled={!ok || reason.trim().length < 2 || name.trim().length < 2 || busy}
          onClick={() => ask(true)}
        >
          发布副本
        </Button>
        <Button disabled={reason.trim().length < 2 || busy} onClick={() => decide('return')}>
          退回
        </Button>
      </div>
      {confirm && (
        <Dialog title="确认公开副本" onClose={() => !busy && ask(false)}>
          <p>{name} 将可以公开下载。投稿原件仍按原定期限清理，私人信件不会公开。</p>
          <Alert text={error} />
          <div className="actions">
            <Button className="primary" busy={busy} onClick={() => decide('approve')}>
              确认发布
            </Button>
          </div>
        </Dialog>
      )}
    </div>
  )
}
function LetterReview({ item, reload }: Refresh & { item: Mail }) {
  const { run, busy, error } = useWork(),
    { toast } = useApp()
  const [reply, write] = useState(item.reply || '')
  return (
    <div className="panel">
      <div className="row-between">
        <h3>{item.subject}</h3>
        <span className="tag">私人来稿</span>
      </div>
      <p className="meta">
        {item.author} · {dateText(item.time)}
      </p>
      <p className="prose">{item.body}</p>
      {item.files.map((f) => (
        <Attachment key={f.id} file={f} />
      ))}
      <label className="field">
        <span>{item.reply ? '修改给投稿人的回复' : '仅回复投稿人'}</span>
        <textarea rows={4} value={reply} maxLength={3200} onChange={(e) => write(e.target.value)} />
      </label>
      <Alert text={error} />
      <div className="actions">
        <Button
          busy={busy}
          disabled={!reply.trim() || reply === item.reply}
          onClick={() =>
            run(async () => {
              await request('/admin/reply', { id: item.id, reply })
              await reload()
              toast('回复已送达投稿人的站内信箱。')
            })
          }
        >
          发送回复
        </Button>
      </div>
    </div>
  )
}
function Moderation({
  report: r,
  subject,
  kind,
  target,
  reload,
}: Refresh & { report?: Report; subject?: string; kind?: string; target?: string }) {
  const { run, busy, error } = useWork(),
    { toast } = useApp()
  const [reason, set] = useState(''),
    [confirm, ask] = useState(false)
  const k = r?.kind || kind!,
    id = r?.target || target!
  const href =
    k === 'reply'
      ? 'thread/' + (r?.parent || '')
      : k === 'post'
        ? 'thread/' + id
        : k === 'resource'
          ? 'resource/' + id
          : k === 'news'
            ? 'updates?item=' + id
            : 'skill/' + id
  const act = (action: string) =>
    run(async () => {
      await request('/admin/moderate', { report: r?.id, kind: k, target: id, action, reason })
      ask(false)
      await reload()
      toast('处理结果已记录。')
    })
  return (
    <div className="panel">
      <div className="row-between">
        <strong>
          {kindLabels[k]} · {subject || id}
        </strong>
        <Link className="text-link" target="_blank" to={href}>
          查看原内容 <ExternalLink size={15} />
        </Link>
      </div>
      {r && (
        <>
          <p className="meta">
            {r.author} · {dateText(r.time)}
          </p>
          <p className="prose">{r.body}</p>
        </>
      )}
      <div className="import-form">
        <input
          value={reason}
          maxLength={800}
          onChange={(e) => set(e.target.value)}
          aria-label="处理原因"
          placeholder="填写处理原因，切勿披露举报人"
        />
        <Button className="danger" disabled={busy || reason.trim().length < 2} onClick={() => ask(true)}>
          下架
        </Button>
        {r && (
          <Button busy={busy} disabled={reason.trim().length < 2} onClick={() => act('dismiss')}>
            保留
          </Button>
        )}
      </div>
      {!confirm && <Alert text={error} />}
      {confirm && (
        <Dialog title="确认下架" onClose={() => !busy && ask(false)}>
          <p>
            将停止公开展示{kindLabels[k]}。涉及的托管副本将停止下载并清理，已在站外取得的副本不受影响。
          </p>
          <Alert text={error} />
          <div className="actions">
            <Button busy={busy} className="danger" onClick={() => act('remove')}>
              确认下架
            </Button>
          </div>
        </Dialog>
      )}
    </div>
  )
}
function AdminBody({ params }: { params: URLSearchParams }) {
  const { catalog, refresh } = useApp(),
    { busy, error, run } = useWork()
  const [data, set] = useState<Queue | null>(null),
    [back, choose] = useState(''),
    [filter, pick] = useState('待核查')
  const param = params.get('tab') || 'versions',
    key = (Object.hasOwn(sections, param) ? param : 'versions') as keyof typeof sections
  const reload = async () => {
    const d = await request<Queue>('/admin/queue')
    set(d)
    choose('')
    await refresh()
  }
  useEffect(() => {
    void run(reload)
  }, [])
  if (!data)
    return error ? (
      <Empty title={error}>
        <Button onClick={() => run(reload)}>重新读取</Button>
      </Empty>
    ) : (
      <Pending />
    )
  const counts: Record<string, number> = {
    versions: data.versions.length,
    resources: data.resources.length,
    letters: data.submissions.filter((s) => !s.reply).length,
    reports: data.reports.length,
  }
  const nav = Object.entries(sections).map(([v, k]) => k + (counts[v] ? ' · ' + counts[v] : ''))
  const focus = data.history.find((v) => v.id === back)
  return (
    <>
      <Back title="管理中心" href="me" name="我的研页" />
      <Banner
        title="管理中心"
        kicker="站长工作区"
        art="library"
        intro="先核对拟公开内容，再处理私人来稿。每次发布、退回与下架都保留操作记录。"
        actions={
          <Button busy={busy} onClick={() => run(reload)}>
            <RefreshCw size={15} />
            刷新队列
          </Button>
        }
      />
      <Tabs
        names={nav}
        value={nav[Object.keys(sections).indexOf(key)]}
        onSelect={(v) => navigate('admin?tab=' + Object.keys(sections)[nav.indexOf(v)])}
      />
      <Alert text={error} />
      <Section title={sections[key]}>
        {key === 'versions' &&
          (data.versions.length ? (
            data.versions.map((v) => (
              <VersionReview entry={v} key={v.id} files={data.packages} reload={reload} />
            ))
          ) : (
            <Empty title="没有待审项目" />
          ))}
        {key === 'resources' &&
          (data.resources.length ? (
            data.resources.map((f) => <ResourceReview key={f.id} file={f} reload={reload} />)
          ) : (
            <Empty title="没有已授权且待审核的附件" />
          ))}
        {key === 'letters' && (
          <>
            <p className="note">这里仅用于处理私人来稿。已获得单独授权的附件出现在资源审核中。</p>
            <div className="spacing" />
            {data.submissions.length ? (
              data.submissions.map((s) => <LetterReview key={s.id} item={s} reload={reload} />)
            ) : (
              <Empty title="暂无私人来稿" />
            )}
          </>
        )}
        {key === 'reports' && (
          <>
            <div className="tab-space">
              <Tabs
                names={['待核查', '公开帖子', '共享资源', '社区项目', '公告']}
                value={filter}
                onSelect={pick}
              />
            </div>
            {filter === '待核查' &&
              (data.reports.length ? (
                data.reports.map((r) => <Moderation report={r} key={r.id} reload={reload} />)
              ) : (
                <Empty title="没有待处理的举报" />
              ))}
            {filter === '共享资源' &&
              catalog.files
                .filter((f) => !f.cover)
                .map((f) => (
                  <Moderation
                    kind="resource"
                    target={f.id}
                    key={f.id}
                    subject={f.title}
                    reload={reload}
                  />
                ))}
            {filter === '公开帖子' &&
              catalog.posts.map((p) => (
                <Moderation key={p.id} subject={p.subject} target={p.id} kind="post" reload={reload} />
              ))}
            {filter === '社区项目' &&
              catalog.projects
                .filter((s) => s.kind === 'member')
                .map((p) => (
                  <Moderation key={p.id} subject={p.name} target={p.id} kind="project" reload={reload} />
                ))}
            {filter === '公告' &&
              catalog.news.map((n) => (
                <Moderation key={n.id} subject={n.title} target={n.id} kind="news" reload={reload} />
              ))}
          </>
        )}
        {key === 'publish' && <ReleaseNote />}
        {key === 'history' &&
          (focus ? (
            <>
              <div className="tab-space">
                <Button onClick={() => choose('')}>取消比较</Button>
              </div>
              <VersionReview
                key={focus.id}
                rollback
                entry={focus}
                files={data.packages}
                reload={reload}
              />
            </>
          ) : data.history.length ? (
            data.history.map((v) => (
              <div className="panel" key={v.id}>
                <div className="row-between">
                  <div>
                    <strong>
                      {v.data.name} · {v.data.version}
                    </strong>
                    <p className="meta">
                      {v.author} · {dateText(v.time)}
                    </p>
                  </div>
                  {v.hidden ? (
                    <span className="tag">已下架</span>
                  ) : v.active ? (
                    <span className="tag">当前公开版</span>
                  ) : (
                    <Button onClick={() => choose(v.id)}>比较与回退</Button>
                  )}
                </div>
              </div>
            ))
          ) : (
            <Empty title="尚无站内批准版本" />
          ))}
        {key === 'logs' &&
          (data.decisions.length ? (
            data.decisions.map((row) => (
              <div className="panel" key={row.id}>
                <div className="row-between">
                  <strong>{row.action}</strong>
                  <span className="meta">
                    {row.reviewer} · {dateText(row.time)}
                  </span>
                </div>
                <p className="prose">{row.reason}</p>
                <p className="hint">
                  {row.kind} · {row.target}
                </p>
              </div>
            ))
          ) : (
            <Empty title="尚无处理记录" />
          ))}
      </Section>
    </>
  )
}
export default function Admin({ params }: { params: URLSearchParams }) {
  return (
    <PrivateGate admin title="站长管理中心">
      <AdminBody params={params} />
    </PrivateGate>
  )
}
