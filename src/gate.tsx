import { useState, type ReactNode } from 'react'
import { ArrowUpRight, LockKeyhole, ShieldCheck } from 'lucide-react'
import {
  useApp,
  notifyAuthChange,
  request,
  useWork,
  readHash,
  navigate,
  apiRoot,
  cross,
  safeReturn,
} from './core'
import { Banner, Button, CheckField, Alert, Pending, Link, External, Empty, Dialog } from './ui'
import { repo } from './library'
export function GitForum({ newPost = false, title = '' }: { newPost?: boolean; title?: string }) {
  const href = repo + '/issues' + (newPost ? '/new?title=' + encodeURIComponent(title) : '')
  return (
    <External href={href} className="btn">
      {newPost ? '在 GitHub 公开提问' : '前往 GitHub 讨论'}
      <ArrowUpRight size={15} />
    </External>
  )
}
export function PrivateGate({
  children,
  title = '我的研页',
  admin = false,
  posting = false,
}: {
  children: ReactNode
  title?: string
  admin?: boolean
  posting?: boolean
}) {
  const { user, status, catalog, login, refresh } = useApp()
  if (status === 'loading') return <Pending />
  if (!user)
    return (
      <div className="narrow">
        <Banner
          title={title}
          art="none"
          intro="登录后在独立的社区工作区继续。浏览公开内容和下载已发布文件无需登录。"
        />
        {status === 'ready' && (catalog.access.github || catalog.access.email) ? (
          <Button className="primary" onClick={() => login()}>
            <LockKeyhole size={16} />
            登录后继续
          </Button>
        ) : (
          <Unavailable />
        )}
      </div>
    )
  if (!user.accepted) return <Consent next={readHash()} />
  if (admin && !user.admin)
    return (
      <Empty title="当前账户没有管理权限">
        <Link to="me" className="text-link">
          返回我的研页
        </Link>
      </Empty>
    )
  if (posting && !catalog.access.posting) return <Unavailable />
  return <>{children}</>
}
export function Unavailable() {
  const { status, refresh, catalog } = useApp(),
    loginReady = status === 'ready' && (catalog.access.github || catalog.access.email),
    { busy, run } = useWork()
  return (
    <div className="panel">
      <h2 className="notice-heading">{status === 'error' ? '社区服务暂时无法连接' : '公开浏览已开放'}</h2>
      <p>
        {loginReady ? '投稿和发布暂未开放。' : '站内登录、投稿和发布暂不可用。'}
        现在可以下载模板、查看案例，也可以在 GitHub 提出公开建议。
      </p>
      <p className="note">GitHub 上的内容是公开的。私人稿件、截图和联系信息请勿发布。</p>
      <div className="actions">
        <GitForum />
        <Link to="resources" className="btn">
          浏览资源库
        </Link>
        {status === 'error' && (
          <Button busy={busy} className="quiet" onClick={() => run(refresh)}>
            重新连接
          </Button>
        )}
      </div>
    </div>
  )
}
export function Agreement({ value, set }: { value: boolean; set: (v: boolean) => void }) {
  return (
    <CheckField checked={value} onChange={set} required>
      我已阅读{' '}
      <Link to="privacy" target="_blank" className="text-link">
        隐私与社区规则
      </Link>
      ，单独同意使用境外服务处理登录所需身份信息和我主动提交的内容。
    </CheckField>
  )
}
export function Consent({ next }: { next: string }) {
  const { run, busy, error } = useWork(),
    [ok, set] = useState(false),
    { refresh, logout } = useApp()
  return (
    <div className="narrow">
      <Banner
        title="确认社区隐私说明"
        intro="研页使用境外的身份、邮件和存储服务。你可以继续免登录浏览和下载。"
      />
      <Agreement value={ok} set={set} />
      <Alert text={error} />
      <div className="actions">
        <Button
          className="primary"
          disabled={!ok}
          busy={busy}
          onClick={() =>
            run(async () => {
              await request('/consent', { consent: true })
              notifyAuthChange()
              await refresh()
              navigate(safeReturn(next) || 'me')
            })
          }
        >
          同意并继续
        </Button>
        <Button onClick={logout}>退出登录</Button>
      </div>
    </div>
  )
}
export function Confirm({
  title,
  children,
  onClose,
  act,
  label = '确认',
}: {
  title: string
  children: ReactNode
  onClose: () => void
  act: () => Promise<void>
  label?: string
}) {
  const { run, busy, error } = useWork()
  return (
    <Dialog
      title={title}
      onClose={() => {
        if (!busy) onClose()
      }}
    >
      {children}
      <Alert text={error} />
      <div className="actions">
        <Button
          className="primary"
          busy={busy}
          onClick={() =>
            run(async () => {
              await act()
              onClose()
            })
          }
        >
          {label}
        </Button>
        <Button disabled={busy} onClick={onClose}>
          取消
        </Button>
      </div>
    </Dialog>
  )
}
export function ReleaseNote({ project = '', onDone }: { project?: string; onDone?: () => void }) {
  const { run, busy, error } = useWork(),
    [title, set] = useState(''),
    [body, write] = useState(''),
    { refresh, toast } = useApp()
  return (
    <form
      className="panel"
      onSubmit={(e) => {
        e.preventDefault()
        void run(async () => {
          await request('/announce', { project, title, body })
          set('')
          write('')
          await refresh()
          toast('公告已发布。')
          onDone?.()
        })
      }}
    >
      <h3>{project ? '项目公告' : '站点公告'}</h3>
      <p className="muted">这里可以直接发布文字动态。涉及安装、下载或指令变更时，请先提交新版。</p>
      <label className="field">
        <span>标题</span>
        <input
          value={title}
          required
          minLength={2}
          maxLength={100}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      <label className="field">
        <span>内容</span>
        <textarea
          value={body}
          required
          rows={5}
          minLength={4}
          maxLength={3500}
          onChange={(e) => write(e.target.value)}
        />
      </label>
      <Alert text={error} />
      <div className="actions">
        <Button type="submit" busy={busy} className="primary">
          发布公告
        </Button>
        <Link to={'updates' + (project ? '?project=' + project : '')} className="text-link">
          查看已发布内容
        </Link>
      </div>
    </form>
  )
}
