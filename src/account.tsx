import { useEffect, useState, useRef } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  ChevronRight,
  FileText,
  LockKeyhole,
  Mail,
  ShieldCheck,
  Send,
  Trash2,
  Plus,
  LogOut,
  Bookmark,
  Feather,
  Folder,
  UploadCloud,
  FileCheck,
  Pen,
  Info,
  X,
} from 'lucide-react'
import {
  request,
  notifyAuthChange,
  useApp,
  useWork,
  apiRoot,
  navigate,
  cross,
  safeReturn,
  readHash,
  type Upload,
  type Mail as Letter,
  type Member,
  type Version,
} from './core'
import { dateText, sizeText, repo, author, topics } from './library'
import { formats, maxBytes, totalBytes, licenses, statusLabels, emailHost } from './contracts'
import {
  Back,
  Alert,
  Banner,
  Button,
  Dialog,
  CheckField,
  Empty,
  External,
  Link,
  Pending,
  RowLink,
  Section,
  Tabs,
} from './ui'
import { Agreement, Confirm, Consent, GitForum, PrivateGate, Unavailable } from './gate'
import { tasks } from './cases'
import { postsToRows } from './thread-links'
function GitMark() {
  return (
    <svg
      viewBox="0 0 24 24"
      height="19"
      width="19"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.55"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M9 22v-3c-4 1-4-2-6-2m12 5v-4c0-1-.2-1.5-1-2 4 0 7-2 7-6 0-2-1-3-2-4 .4-1 .4-2 0-4-1.5 0-3 1-4 2a13 13 0 0 0-6 0C8 3 6 2 5 2c-.6 1.3-.6 3 0 4-1 1-2 2-2 4 0 4 3 6 7 6-.7.4-1 1-1 2v2" />
    </svg>
  )
}
async function authorize(next: string, link = false, emailOrigin?: string) {
  const r = await request(link ? '/auth/link-social' : '/auth/sign-in/social', {
    provider: emailOrigin ? 'logto' : 'github',
    next,
    consent: true,
  })
  const url = new URL(r.url)
  const target = emailOrigin ? emailOrigin + '/oidc/auth' : 'https://github.com/login/oauth/authorize'
  if (
    (emailOrigin && !emailHost.test(emailOrigin)) ||
    url.username ||
    url.password ||
    url.origin + url.pathname !== target ||
    url.hash ||
    url.searchParams.get('redirect_uri') !==
      location.origin + '/api/auth/callback/' + (emailOrigin ? 'logto' : 'github')
  )
    throw Error('暂时无法打开验证页面，请刷新重试。')
  location.assign(url.href)
}
function Login({ params }: { params: URLSearchParams }) {
  const { user, refresh, status, catalog } = useApp(),
    { busy, error, run } = useWork(),
    [email, set] = useState(''),
    [code, enter] = useState(''),
    [sent, sentTo] = useState(''),
    [ok, agree] = useState(false),
    [wait, count] = useState(0)
  const next = safeReturn(params.get('next')) || 'me',
    access = catalog.access
  const hosted = access.emailOrigin
  const complete = params.has('complete'),
    cancelled = new URLSearchParams(location.search).has('oauth')
  const attempted = useRef(false)
  async function finish() {
    await request('/consent', { consent: true })
    notifyAuthChange()
    await refresh()
    navigate(next)
  }
  useEffect(() => {
    if (!wait) return
    const t = setTimeout(() => count((n) => n - 1), 1000)
    return () => clearTimeout(t)
  }, [wait])
  useEffect(() => {
    if (user && complete && !attempted.current) {
      attempted.current = true
      void run(finish)
    }
  }, [complete, user])
  if (status === 'loading' || (user && complete && !error)) return <Pending />
  if (user && !user.accepted) return <Consent next={next} />
  if (user)
    return (
      <div className="narrow">
        <Banner
          title={'你好，' + user.name}
          art="none"
          actions={
            <Link to={next} className="btn primary">
              继续 <ArrowRight size={16} />
            </Link>
          }
        />
        {cancelled && (
          <p className="error">关联未完成。请使用与当前账号相同的已验证邮箱，再到个人设置重试。</p>
        )}
        <Alert text={error} />
      </div>
    )
  if (status !== 'ready' || (!access.email && !access.github))
    return (
      <div className="narrow">
        <Banner title="社区登录" art="none" intro="浏览 Skill、阅读案例和下载已发布资源无需账号。" />
        <Unavailable />
      </div>
    )
  const send = () =>
    run(async () => {
      await request('/auth/email-otp/send-verification-otp', { email, consent: ok })
      sentTo(email)
      count(60)
      enter('')
    })
  return (
    <div className="sign-layout">
      <div className="sign-copy">
        <span className="eyebrow">研页 Folio</span>
        <h1>回到你的书桌</h1>
        <p>收藏写作工具，跟进项目更新，或与其他研究者讨论论文中难以落笔的段落。</p>
        <div className="small-benefit">
          <ShieldCheck size={20} />
          <p>浏览与下载一直免费。登录后，讨论使用昵称，私人投稿仅你和站长可见。</p>
        </div>
      </div>
      <div className="panel signin">
        <h2>登录研页</h2>
        {cancelled && (
          <p className="error">
            登录未完成。如果该邮箱已有账号，请用原方式登录，再到个人设置关联新方式。
          </p>
        )}
        {complete && !user && <p className="error">未收到有效登录信息，请检查浏览器的 Cookie 设置。</p>}
        {cross ? (
          <>
            <p>将在独立社区工作区继续。登录后返回原页面。</p>
            <a className="btn primary" href={apiRoot + '/#/login?next=' + encodeURIComponent(next)}>
              继续登录
            </a>
          </>
        ) : (
          <>
            {access.email && !hosted && (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  if (sent)
                    void run(async () => {
                      await request('/auth/sign-in/email-otp', { email: sent, otp: code, consent: ok })
                      await finish()
                    })
                  else void send()
                }}
              >
                <label className="field">
                  <span>邮箱</span>
                  <input
                    type="email"
                    required
                    maxLength={254}
                    value={email}
                    autoComplete="email"
                    placeholder="name@university.edu"
                    onChange={(e) => {
                      set(e.target.value)
                      sentTo('')
                      enter('')
                    }}
                  />
                </label>
                {sent && (
                  <>
                    <label className="field">
                      <span>邮箱验证码</span>
                      <input
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        autoFocus
                        placeholder="6 位数字"
                        required
                        pattern="[0-9]{6}"
                        value={code}
                        maxLength={6}
                        onChange={(e) => enter(e.target.value.replace(/\D/g, ''))}
                      />
                    </label>
                    <div className="row-between">
                      <span className="hint">5 分钟内有效</span>
                      <Button className="quiet" disabled={busy || !ok || wait > 0} onClick={send}>
                        {wait > 0 ? wait + ' 秒后重发' : '重新发送'}
                      </Button>
                    </div>
                  </>
                )}
                <Agreement value={ok} set={agree} />
                <Button
                  className="primary"
                  type="submit"
                  disabled={!ok || (!sent && wait > 0)}
                  busy={busy}
                >
                  <Mail size={17} />
                  {sent ? '登录并继续' : wait > 0 ? wait + ' 秒后可重发' : '获取验证码'}
                </Button>
              </form>
            )}
            {hosted && <p className="muted auth-intro">使用邮箱验证码或 GitHub 继续，无需设置密码。</p>}
            {(!access.email || hosted) && <Agreement value={ok} set={agree} />}
            {hosted && (
              <Button
                className="primary"
                disabled={!ok}
                busy={busy}
                onClick={() => run(() => authorize(next, false, hosted))}
              >
                <Mail size={17} /> 使用邮箱验证码
              </Button>
            )}
            {access.github && (
              <Button
                className={access.email ? '' : 'primary'}
                disabled={!ok}
                busy={busy}
                onClick={() => run(() => authorize(next))}
              >
                <GitMark />
                使用 GitHub 登录
              </Button>
            )}
            <p className="hint">
              {hosted
                ? '邮箱验证由 Logto 提供。首次使用请在验证页选择「注册」。已有账号可在个人设置里关联另一种登录方式。'
                : access.email
                  ? '首次登录将自动创建账号。'
                  : '目前先开放 GitHub 登录，邮箱验证码尚未开放。'}
            </p>
          </>
        )}
        <Alert text={error} />
      </div>
    </div>
  )
}
const tabs = {
  notices: '站内消息',
  saves: '收藏与关注',
  mail: '私人投稿',
  studio: '创作者中心',
  posts: '我的讨论',
  profile: '个人设置',
}
type Tab = keyof typeof tabs
function Me({ params }: { params: URLSearchParams }) {
  const { user, logout, refresh, toast, catalog } = useApp(),
    { busy, run, error } = useWork()
  const m = user!,
    param = params.get('tab') || '',
    t: Tab = Object.hasOwn(tabs, param) ? (param as Tab) : 'notices'
  const unread = m.notices.filter((n) => !n.seen).length
  const targetName = (target: string, follow: boolean) => {
    if (follow)
      return (
        catalog.projects.find((s) => (s.ownerId || s.owner) === target)?.owner ||
        catalog.contributors.find((x) => x.id === target)?.name ||
        '关注的作者'
      )
    const [key, id] = target.split('/')
    return key === 'case'
      ? tasks[+id]?.article
      : key === 'skill'
        ? catalog.projects.find((s) => s.id === id)?.name
        : key === 'resource'
          ? catalog.files.find((f) => f.id === id)?.title
          : catalog.posts.find((p) => p.id === id)?.subject
  }
  return (
    <>
      <Banner
        title={m.name}
        kicker="我的研页"
        art="book"
        intro={unread ? '你有 ' + unread + ' 条未读消息。' : '在这里管理收藏、讨论、投稿和项目。'}
        actions={
          <>
            <Link to="studio/new" className="btn primary">
              <Plus size={17} />
              提交 Skill
            </Link>
            {m.admin && (
              <Link className="btn" to="admin">
                管理中心
              </Link>
            )}
            <Button className="quiet" onClick={logout}>
              <LogOut size={15} />
              退出登录
            </Button>
          </>
        }
      />
      <Tabs
        names={Object.values(tabs)}
        value={tabs[t]}
        onSelect={(v) => navigate('me?tab=' + Object.keys(tabs).find((k) => tabs[k as Tab] === v))}
      />
      <Section
        title={tabs[t]}
        action={
          t === 'notices' && unread ? (
            <Button
              className="quiet"
              busy={busy}
              onClick={() =>
                run(async () => {
                  await request('/seen', {})
                  await refresh()
                  toast('已全部标为已读。')
                })
              }
            >
              全部标为已读
            </Button>
          ) : t === 'mail' ? (
            <Link to="submit" className="btn">
              写给站长
            </Link>
          ) : null
        }
      >
        <Alert text={error} />
        {t === 'notices' &&
          (m.notices.length ? (
            m.notices.map((n) => (
              <RowLink
                key={n.id}
                title={n.message}
                sub={dateText(n.time)}
                to={n.target}
                icon={<span className={'unread' + (n.seen ? ' seen' : '')} />}
              />
            ))
          ) : (
            <Empty title="还没有站内消息">回复、审核结果和你关注的作者动态会出现在这里。</Empty>
          ))}
        {t === 'saves' &&
          (m.marks.length ? (
            m.marks.map((k) => (
              <div className="item-actions" key={k.kind + k.target}>
                <RowLink
                  title={targetName(k.target, k.kind === 'follow') || '已收藏的内容'}
                  sub={k.kind === 'follow' ? '已关注作者' : '已收藏'}
                  to={k.kind === 'follow' ? 'author/' + k.target : k.target}
                />
                <Button
                  className="quiet"
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      await request('/marks', { ...k, enabled: false })
                      await refresh()
                    })
                  }
                >
                  取消{k.kind === 'follow' ? '关注' : '收藏'}
                </Button>
              </div>
            ))
          ) : (
            <Empty title="收藏夹里还没有内容">
              <Link to="skills" className="text-link">
                去找一个适合的 Skill
              </Link>
            </Empty>
          ))}
        {t === 'mail' &&
          (m.submissions.length ? (
            m.submissions.map((s) => <LetterCard key={s.id} item={s} />)
          ) : (
            <Empty title="还没有私人投稿">
              <Link to="submit" className="text-link">
                提交建议或附件
              </Link>
            </Empty>
          ))}
        {t === 'profile' && <Profile member={m} />}
        {t === 'posts' &&
          postsToRows(
            catalog.posts.filter((p) => p.authorId === m.id),
            '还没有公开讨论',
          )}
        {t === 'studio' && <AuthorList member={m} />}
      </Section>
    </>
  )
}
function Profile({ member: m }: { member: Member }) {
  const { refresh, toast, catalog } = useApp(),
    { busy, error, run } = useWork()
  const [name, set] = useState(m.name),
    [visible, show] = useState(m.credits)
  return (
    <div className="narrow">
      <form
        className="panel"
        onSubmit={(e) => {
          e.preventDefault()
          void run(async () => {
            await request('/profile', { name, credits: visible })
            await refresh()
            toast('个人设置已保存。')
          })
        }}
      >
        <h3>公开身份</h3>
        <label className="field">
          <span>显示昵称</span>
          <input
            value={name}
            required
            minLength={2}
            maxLength={24}
            onChange={(e) => set(e.target.value)}
          />
          <small>公开内容使用昵称，登录邮箱不会展示给其他读者。</small>
        </label>
        <CheckField checked={visible} onChange={show}>
          我愿意在社区贡献榜上展示昵称和公开贡献数量。
        </CheckField>
        <Alert text={error} />
        <div className="actions">
          <Button type="submit" className="primary" busy={busy}>
            保存设置
          </Button>
          <Link className="text-link" to="contributions">
            查看贡献榜
          </Link>
        </div>
      </form>
      <div className="panel">
        <h3>登录方式</h3>
        <p className="muted">{m.email}</p>
        {m.links.includes('logto') ? (
          <p>邮箱验证码已关联。</p>
        ) : catalog.access.emailOrigin ? (
          <>
            <p className="hint">
              请在 Logto 验证上面的邮箱。首次使用请选择「注册」。关联后，两种方式登录都会回到这个账号。
            </p>
            <div className="actions">
              <Button
                busy={busy}
                onClick={() => run(() => authorize('me?tab=profile', true, catalog.access.emailOrigin))}
              >
                <Mail size={17} /> 关联邮箱验证码
              </Button>
            </div>
          </>
        ) : null}
        {m.links.includes('github') ? (
          <p>GitHub 已关联。</p>
        ) : catalog.access.github ? (
          <div className="actions">
            <Button busy={busy} onClick={() => run(() => authorize('me?tab=profile', true))}>
              <GitMark />
              绑定同邮箱 GitHub
            </Button>
          </div>
        ) : null}
      </div>
    </div>
  )
}
function AuthorList({ member: m }: { member: Member }) {
  const { catalog } = useApp()
  const owned = catalog.projects.filter((t) => t.ownerId === m.id || (m.admin && t.id === 'ld-skill'))
  return (
    <>
      {owned.map((p) => (
        <RowLink
          key={p.id}
          title={p.name}
          to={'studio/' + p.id}
          sub={'当前版本 ' + p.version}
          meta="管理项目"
        />
      ))}
      {m.drafts.map((f) => (
        <RowLink
          key={f.id}
          title={f.data.name || '未命名项目'}
          to={'studio/' + f.id + '?draft=1'}
          meta="继续草稿"
        />
      ))}
      {m.versions.map((v) => (
        <RowLink
          key={v.id}
          title={v.data.name + ' · ' + v.data.version}
          sub={dateText(v.time) + '　' + (v.feedback || '')}
          to={'studio/' + v.project + (v.decision === 'returned' ? '?revise=' + v.id : '')}
          meta={v.active ? '当前版本' : statusLabels[v.decision]}
        />
      ))}
      {!owned.length && !m.drafts.length && !m.versions.length && (
        <Empty title="尚未提交项目">
          提供项目来源、使用示例、安装说明和许可，站长审核通过后即可上架。
          <div>
            <Link className="text-link" to="studio/new">
              创建第一个项目
            </Link>
          </div>
        </Empty>
      )}
    </>
  )
}

export function Attachment({ file, withdraw }: { file: Upload; withdraw?: () => void }) {
  const available = file.expires > Date.now() && !['expired', 'withdrawn'].includes(file.status)
  return (
    <div className="file-row">
      <FileText size={19} />
      <div>
        <strong>{file.name}</strong>
        <p className="hint">
          {sizeText(file.size)} · {statusLabels[file.status]}
          {file.shared ? ' · 已授权公开' : ' · 私人'}
          {available ? ' · ' + dateText(file.expires) + ' 到期' : ''}
        </p>
        {file.note && (
          <p className="hint">
            {file.note} · {file.license}
          </p>
        )}
        <div className="inline">
          {available && (
            <a href={'/api/files/' + file.id} className="text-link" download>
              下载原件
            </a>
          )}
          {file.publicId && (
            <Link className="text-link" to={'resource/' + file.publicId}>
              查看公开副本
            </Link>
          )}
          {withdraw && available && (
            <Button className="quiet" onClick={withdraw}>
              撤回原件
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}
function LetterCard({ item: s }: { item: Letter }) {
  const { refresh, toast } = useApp(),
    [remove, ask] = useState('')
  return (
    <div className="panel">
      <div className="row-between">
        <h3>{s.subject}</h3>
        <span className="meta">{dateText(s.time)}</span>
      </div>
      <p className="prose">{s.body}</p>
      {s.files.map((f) => (
        <Attachment key={f.id} file={f} withdraw={() => ask(f.id)} />
      ))}
      {s.reply && (
        <div className="reply-box">
          <strong>站长回复</strong>
          <p className="prose">{s.reply}</p>
        </div>
      )}
      <div className="actions">
        <Button className="quiet" onClick={() => ask('all')}>
          撤回整封投稿
        </Button>
      </div>
      {remove && (
        <Confirm
          title={remove === 'all' ? '撤回这封投稿？' : '撤回附件原件？'}
          label="确认撤回"
          act={async () => {
            await request(remove === 'all' ? '/remove-mail' : '/withdraw', {
              id: remove === 'all' ? s.id : remove,
            })
            await refresh()
            toast('已撤回。')
          }}
          onClose={() => ask('')}
        >
          <p>
            站长将无法再打开{remove === 'all' ? '这封投稿及其原件' : '该原件'}
            。已批准发布的独立副本如需撤下，请通过公开资源页申请下架。
          </p>
        </Confirm>
      )}
    </div>
  )
}
type Selected = { local: File; shared: boolean; license: string; note: string; uploaded?: Upload }
function Submit({ params }: { params: URLSearchParams }) {
  const { user, catalog, toast, refresh } = useApp()
  const { run, error, busy, setError } = useWork()
  const [files, show] = useState<Selected[]>([]),
    [ok, set] = useState(false),
    project = catalog.projects.find((t) => t.id === params.get('project'))
  const [subject, title] = useState(project ? project.name + ' · ' : ''),
    [body, write] = useState(''),
    [progress, stage] = useState(''),
    [done, submitted] = useState(false),
    [over, hover] = useState(false)
  const token = useRef(crypto.randomUUID()),
    uploads = catalog.access.uploads
  const total = files.reduce((s, x) => s + x.local.size, 0)
  const update = (i: number, x: Partial<Selected>) =>
    show((prev) => prev.map((f, j) => (j === i ? { ...f, ...x } : f)))
  const add = (list: FileList | null) => {
    if (!list || busy || !uploads) return
    const added = Array.from(list)
    if (files.length + added.length > 8 || total + added.reduce((s, f) => s + f.size, 0) > totalBytes)
      return setError('每次最多 8 份附件，合计不超过 50 MB。')
    for (const f of added) {
      if (!formats.split(',').includes('.' + f.name.split('.').pop()!.toLowerCase()))
        return setError('不支持此格式。支持 Word、Excel、PPT、PDF、图片、文本和 ZIP。')
      if (f.size > maxBytes || !f.size) return setError('单个文件需大于 0 且不超过 25 MB。')
    }
    setError('')
    show([...files, ...added.map((local) => ({ local, shared: false, license: licenses[0], note: '' }))])
  }
  if (done)
    return (
      <div className="narrow">
        <Banner
          title="已送达站长"
          art="dialog"
          intro="你可以在私人投稿中阅读站长回复、查看审核状态，或提前撤回原件。"
          actions={
            <Link to="me?tab=mail" className="btn primary">
              查看我的投稿
            </Link>
          }
        />
      </div>
    )
  const submit = async () => {
    try {
      const refs = []
      for (let i = 0; i < files.length; i++) {
        const f = files[i]
        stage('上传附件 ' + (i + 1) + ' / ' + files.length)
        const saved = f.uploaded || (await request<Upload>('/upload', f.local))
        if (!f.uploaded) update(i, { uploaded: saved })
        refs.push({ id: saved.id, shared: f.shared, license: f.license, note: f.note })
      }
      stage('确认投稿…')
      await request('/submissions', { subject, body, files: refs, token: token.current })
      show([])
      write('')
      submitted(true)
      await refresh()
      window.scrollTo(0, 0)
    } finally {
      stage('')
    }
  }
  return (
    <>
      <Back title="私人投稿" />
      <Banner
        title="写给站长"
        intro="提交写作反馈、项目建议或你愿意分享的空白模板。信件正文始终私密，相关项目作者不会自动收到稿件。"
        art="dialog"
      />
      <div className="workspace">
        <form
          className="panel"
          onSubmit={(e) => {
            e.preventDefault()
            void run(submit)
          }}
        >
          <fieldset disabled={busy}>
            <label className="field">
              <span>主题</span>
              <input
                required
                placeholder="想改进什么，或希望分享什么？"
                minLength={2}
                maxLength={90}
                value={subject}
                onChange={(e) => title(e.target.value)}
              />
            </label>
            <label className="field">
              <span>给站长的留言</span>
              <textarea
                rows={6}
                required
                minLength={5}
                maxLength={5000}
                value={body}
                onChange={(e) => write(e.target.value)}
                placeholder="请简要描述需求。不要填写真实研究对象的姓名、邮箱或敏感数据。"
              />
            </label>
            {uploads ? (
              <>
                <label
                  className={'drop-zone' + (over ? ' over' : '')}
                  onDragOver={(e) => {
                    e.preventDefault()
                    hover(true)
                  }}
                  onDragLeave={() => hover(false)}
                  onDrop={(e) => {
                    e.preventDefault()
                    hover(false)
                    add(e.dataTransfer.files)
                  }}
                >
                  <UploadCloud size={25} />
                  <strong>选择附件或拖到这里</strong>
                  <span>单份 25 MB 以内，合计不超过 50 MB</span>
                  <input
                    type="file"
                    multiple
                    accept={formats}
                    onChange={(e) => {
                      add(e.target.files)
                      e.target.value = ''
                    }}
                  />
                </label>
                <p className="hint">
                  可选 · DOCX、XLSX、PPTX、PDF、PNG、JPEG、WebP、ZIP、UTF-8
                  文本、Markdown、CSV。纯文本单份不超过 4 MB。
                </p>
              </>
            ) : (
              <p className="note">附件上传暂未开放，仍可给站长发送文字反馈。</p>
            )}
            {files.length > 0 && (
              <p className="muted">
                {files.length} 份附件 · 约 {sizeText(total)} · 预计 {dateText(Date.now() + 30 * 86400000)}{' '}
                自动删除原件
              </p>
            )}
            {files.map((f, i) => (
              <div className="file-option" key={i}>
                <div className="row-between">
                  <div>
                    <strong>{f.local.name}</strong>
                    <p className="hint">
                      {sizeText(f.local.size)} · {f.shared ? '有条件公开' : '仅你和站长可见'}
                      {f.uploaded ? ' · 已暂存' : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label={'移除 ' + f.local.name}
                    className="icon"
                    onClick={() =>
                      run(async () => {
                        if (f.uploaded) await request('/withdraw', { id: f.uploaded.id })
                        show(files.filter((_, j) => i !== j))
                      })
                    }
                  >
                    <X size={17} />
                  </button>
                </div>
                <CheckField checked={f.shared} onChange={(v) => update(i, { shared: v })}>
                  我拥有公开授权，允许站长审核后把这份文件的副本放进公共资源库。
                </CheckField>
                {f.shared && (
                  <>
                    <label className="field">
                      <span>公开许可</span>
                      <select value={f.license} onChange={(e) => update(i, { license: e.target.value })}>
                        {licenses.map((l) => (
                          <option key={l}>{l}</option>
                        ))}
                      </select>
                    </label>
                    <label className="field">
                      <span>供读者看到的说明</span>
                      <textarea
                        rows={3}
                        value={f.note}
                        minLength={3}
                        maxLength={350}
                        required
                        onChange={(e) => update(i, { note: e.target.value })}
                      />
                    </label>
                    <p className="note">
                      文件名、元数据、正文、公开说明和你的昵称都可能公开。请先清除修订记录、批注、个人资料和隐藏工作表。
                    </p>
                  </>
                )}
              </div>
            ))}
            <CheckField required checked={ok} onChange={set}>
              我有权提交这些内容，已完成必要的匿名处理，同意通过境外服务处理本次来稿。我已了解原件保存期限和公开副本规则。
            </CheckField>
            <Alert text={error} />
            <div className="actions">
              <Button busy={busy} type="submit" disabled={!ok} className="primary">
                <Send size={16} />
                {progress || '发送私人投稿'}
              </Button>
              <Link className="text-link" to="me?tab=mail">
                我的投稿
              </Link>
            </div>
          </fieldset>
        </form>
        <aside>
          <h3>谁能看到</h3>
          <p className="muted">投稿正文与私人附件仅提交人和站长可以访问。未勾选的原件无法单独发布。</p>
          <dl>
            <dt>原件</dt>
            <dd>从上传起 30 天自动到期，可提前撤回。正文和处理记录另行保留。</dd>
            <dt>经批准的副本</dt>
            <dd>可供所有人下载，单独保存。撤回原件不会删除已发布的副本。</dd>
            <dt>本地草稿</dt>
            <dd>私人内容不写入浏览器持久存储，离开本页前请自行保留必要信息。</dd>
          </dl>
          <Link className="side-link" to="privacy" target="_blank">
            隐私与社区规则 <ChevronRight size={15} />
          </Link>
        </aside>
      </div>
    </>
  )
}
function InfoPage({ privacy }: { privacy: boolean }) {
  return (
    <>
      <Back title={privacy ? '隐私与社区规则' : '关于研页'} />
      <Banner
        title={privacy ? '隐私与社区规则' : '关于研页 Folio'}
        art={privacy ? 'sheets' : 'book'}
        intro={
          privacy
            ? '先了解哪些内容会公开，以及你能怎样撤回。'
            : '一个围绕管理学论文写作的开源 Skill 社区。研究者可以从一个具体的写作问题出发，读案例、选工具、分享改进建议。'
        }
      />
      <div className="narrow">
        {privacy ? (
          <>
            <Section title="公开浏览">
              <p>
                免登录即可阅读案例和帖子、查看项目、下载已发布文件。GitHub Pages 托管公开界面。Cloudflare
                提供工作区、数据库和附件存储。访问公开页面、模板预览或外部项目时，相应服务商会收到网络请求及必要的设备信息。
              </p>
            </Section>
            <Section title="登录与身份">
              <p>
                登录由社区工作区处理。选择「使用邮箱验证码」会前往 Logto 进行一次性验证码验证，Logto
                处理邮箱与登录请求，向研页返回账号标识和已验证邮箱。如果自建站点启用了站内「获取验证码」表单，由
                Brevo 发送邮件。选择 GitHub 登录时，研页读取账号标识和已验证邮箱。站点使用登录会话
                Cookie，记录邮箱、关联账号、昵称和必要的会话、防滥用信息。邮箱、附件与未发布稿件不会随公开资料显示。
              </p>
              <p>
                个人设置中可以更改昵称、选择是否加入贡献榜。本机书架只保留你主动收藏的公开条目标识，不做账户同步。公开讨论草稿只暂存在当前标签页，提交或主动丢弃后清除。私人来稿不会作为公开讨论草稿保存。
              </p>
            </Section>
            <Section title="境外服务与资料边界">
              <p>
                上述服务可能在中国大陆境外处理或存储数据。登录前需要确认这一点。你可以不登录，继续使用公开检索和下载。请只提交有权分享、已去除敏感信息的内容。请勿上传可识别个人的原始数据、未经授权的论文全文、保密审稿材料、真实医疗记录或登录凭据。
              </p>
              <div className="actions">
                <External href="https://www.cloudflare.com/privacypolicy/">Cloudflare 隐私说明</External>
                <External href="https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement">
                  GitHub 隐私说明
                </External>
                <External href="https://logto.io/terms/privacy-policy">Logto 隐私说明</External>
                <External href="https://www.brevo.com/legal/privacypolicy/">Brevo 隐私说明</External>
              </div>
            </Section>
            <Section title="私人原件与公共副本">
              <p>
                私人来稿只有投稿人和站长能访问。附件从上传开始保存 30
                天，到期停止下载并由存储服务自动清理。投稿人可在「我的研页」撤回原件或整封来稿。文字、审核状态、操作时间和防滥用记录与原件分开管理，必要的审核记录可继续保留。
              </p>
              <p>
                每一份材料都须单独授权并通过审核才能生成公开副本。资源说明、文件名、提交人昵称和副本内容届时可被任何人下载和转发。已发布副本、已批准的安装包和历史版本独立保留，直至下架。站外已下载的文件无法从站内收回。
              </p>
            </Section>
            <Section title="讨论、举报和资料请求">
              <p>
                请尊重作者和投稿人，明确区分已检验的证据与推测。公开帖子、评论和更新对所有访客可见。可撤下自己的讨论，或在相关条目申请举报与下架。要更正、导出或删除个人资料，可通过私人投稿联系站长并说明所需处理，不要发送证件。
              </p>
              <div className="actions">
                <Link className="btn" to="submit">
                  联系站长
                </Link>
                <Link className="btn" to="me?tab=mail">
                  管理私人投稿
                </Link>
                <External href={repo + '/issues'}>公开问题入口</External>
              </div>
              <p className="note">
                使用公开入口时，只描述不涉及个人信息的服务问题。遇到登录障碍时，可先在此请求站长提供替代联系途径。
              </p>
            </Section>
          </>
        ) : (
          <>
            <Section title="从问题出发">
              <p>
                研页把论文写作、文献综述、研究设计和结果解读放在同一处。LD Skill
                是首批项目之一。其他作者也可以提交自己的项目，由站长核对用途、来源、许可和安装方式后上架。
              </p>
              <RowLink title="读一段论文如何修改" sub="查看员工建言案例中的论证与批注" to="case/1" />
              <RowLink title="选择写作工具" to="skills" />
              <RowLink title="查看和分享模板" to="resources" />
            </Section>
            <Section title="参与社区">
              <p>
                公开问题可以发到写作论坛。给站长的建议和附件走私人投稿。希望发布项目时，先在创作者中心创建草稿，首次上架和影响安装行为的更新都需要审核。
              </p>
              <div className="actions">
                <Link className="btn primary" to="forum">
                  写作论坛
                </Link>
                <Link className="btn" to="studio/new">
                  提交 Skill
                </Link>
                <Link className="text-link" to="privacy">
                  社区规则
                </Link>
              </div>
            </Section>
            <Section title="开放源码">
              <p>
                研页的网站自有代码采用 GNU AGPL-3.0-only。收录的
                Skill、原始模板、论文和社区资源遵循各自的许可。收录外部项目不代表对方入驻或为社区背书。
              </p>
              <div className="actions">
                <External href={repo}>查看源码与部署说明</External>
                <External href={repo + '/blob/main/LICENSE'}>阅读许可证</External>
              </div>
            </Section>
          </>
        )}
      </div>
    </>
  )
}
export default function Account({ page, params }: { page: string; params: URLSearchParams }) {
  if (page === 'privacy' || page === 'about') return <InfoPage privacy={page === 'privacy'} />
  if (page === 'login') return <Login params={params} />
  if (page === 'submit')
    return (
      <PrivateGate title="私人投稿" posting>
        <Submit params={params} />
      </PrivateGate>
    )
  return (
    <PrivateGate>
      <Me params={params} />
    </PrivateGate>
  )
}
