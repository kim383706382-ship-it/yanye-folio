import { useEffect, useRef, useState } from 'react'
import {
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronRight,
  Download,
  FilePlus,
  Save,
  Send,
  Folder,
  FileText,
  GitBranch,
  Upload,
  History,
} from 'lucide-react'
import {
  useApp,
  request,
  useWork,
  navigate,
  gitFetch,
  type Version,
  type Upload as Uploaded,
} from './core'
import { topics, dateText, sizeText, type Skill } from './library'
import { cleanSlug, maxBytes, statusLabels, fieldLabels, pinned } from './contracts'
import {
  Back,
  Banner,
  Button,
  Alert,
  CheckField,
  Dialog,
  Empty,
  External,
  Link,
  Query,
  Section,
  Tabs,
  RowLink,
} from './ui'
import { Confirm, PrivateGate, ReleaseNote } from './gate'

const blank: Skill = {
  id: '',
  name: '',
  subtitle: '',
  summary: '',
  owner: '',
  topics: [],
  version: '',
  license: '',
  source: '',
  instructions: '',
  kind: 'member',
  prompt: '',
  caseText: '',
  download: '',
  use: '',
  notice: '',
}
type Imported = {
  name: string
  tag: string
  notes: string
  source: string
  archive: string
  files: { name: string; url: string }[]
  sha: string
}
export async function readRelease(input: string): Promise<Imported> {
  const m = input
    .trim()
    .replace(/\.git\/?$/, '')
    .match(/^(?:https:\/\/github\.com\/)?([a-zA-Z0-9-]+)\/([a-zA-Z0-9_.-]+)(?:\/.*)?$/)
  if (!m || m[2] === '.' || m[2] === '..') throw Error('请填写公开仓库地址或「作者/仓库」短名。')
  const base = m[1] + '/' + m[2],
    api = 'https://api.github.com/repos/' + base
  const rel = await gitFetch<any>(api + '/releases/latest')
  if (!rel.tag_name || rel.draft || rel.prerelease)
    throw Error('未找到正式 Release。已有内容已保留，可以手填。')
  const commit = await gitFetch<any>(api + '/commits/' + encodeURIComponent(rel.tag_name))
  if (!/^[0-9a-f]{40}$/i.test(commit.sha)) throw Error('未能核对该版本的提交号。')
  return {
    name: m[2],
    tag: rel.tag_name,
    source: 'https://github.com/' + base + '/releases/tag/' + encodeURIComponent(rel.tag_name),
    notes: rel.body || rel.name || rel.tag_name,
    sha: commit.sha,
    archive: 'https://codeload.github.com/' + base + '/zip/' + commit.sha,
    files: (rel.assets || [])
      .slice(0, 20)
      .map((a: any) => ({ name: a.name, url: a.browser_download_url })),
  }
}
function ImportRelease({ value, apply }: { value: string; apply: (r: Imported) => void }) {
  const [source, set] = useState(value),
    [info, show] = useState<Imported | null>(null)
  const { busy, run, error } = useWork()
  return (
    <div className="panel import">
      <div className="row-between">
        <h2 className="notice-heading">从 GitHub 导入</h2>
        <GitBranch size={20} />
      </div>
      <p className="muted">读取最近一次正式 Release。先核对，再把版本、来源和说明带入草稿。</p>
      <div className="import-form">
        <input
          type="text"
          value={source}
          onChange={(e) => set(e.target.value)}
          placeholder="https://github.com/作者/仓库"
          aria-label="GitHub 公开仓库"
        />
        <Button
          disabled={!source}
          busy={busy}
          onClick={() => run(async () => show(await readRelease(source)))}
        >
          读取 Release
        </Button>
      </div>
      <Alert text={error && error + ' 不影响下方手动填写的内容。'} />
      {info && (
        <Dialog title="核对导入内容" onClose={() => show(null)}>
          <div className="prose">
            <strong>
              {info.name} · {info.tag}
            </strong>
            <p className="muted">{info.notes.slice(0, 2400)}</p>
          </div>
          <dl>
            <dt>原始版本</dt>
            <dd>
              <External href={info.source}>{info.source}</External>
            </dd>
            <dt>固定安装包</dt>
            <dd>
              <External href={info.archive}>{info.sha.slice(0, 12)} · 源码 ZIP</External>
            </dd>
            {info.files.length > 0 && (
              <>
                <dt>作者另附的文件，仅供核对</dt>
                {info.files.map((f) => (
                  <dd key={f.url}>
                    <External href={f.url}>{f.name}</External>
                  </dd>
                ))}
              </>
            )}
          </dl>
          <p className="note">
            只覆盖来源、安装包地址、版本和发布说明。正文最多带入 2,400 字。不会自动提交或发布。
          </p>
          <div className="actions">
            <Button
              className="primary"
              onClick={() => {
                apply(info)
                show(null)
              }}
            >
              应用到草稿
            </Button>
            <Button onClick={() => show(null)}>取消</Button>
          </div>
        </Dialog>
      )}
    </div>
  )
}
function Blurb({ skill: s }: { skill: Skill }) {
  const { refresh, toast } = useApp(),
    { run, busy, error } = useWork()
  const [short, set] = useState(s.subtitle),
    [summary, write] = useState(s.summary)
  return (
    <form
      className="panel"
      onSubmit={(e) => {
        e.preventDefault()
        void run(async () => {
          await request('/blurb', { id: s.id, revision: s.revision || 0, subtitle: short, summary })
          await refresh()
          toast('项目介绍已更新。')
        })
      }}
    >
      <h2 className="notice-heading">编辑公开介绍</h2>
      <p className="muted">这里直接修改用途和介绍。涉及安装行为的改动请到「新版本」提交。</p>
      <label className="field">
        <span>一句话用途</span>
        <input
          value={short}
          required
          minLength={2}
          maxLength={80}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      <label className="field">
        <span>项目介绍</span>
        <textarea
          rows={5}
          value={summary}
          required
          minLength={6}
          maxLength={1200}
          onChange={(e) => write(e.target.value)}
        />
      </label>
      <Alert text={error} />
      <div className="actions">
        <Button type="submit" className="primary" busy={busy}>
          发布文字修改
        </Button>
      </div>
    </form>
  )
}
function SubmitVersion({
  base,
  initial,
  draftId,
  offline = false,
}: {
  base?: Skill
  initial: Skill
  draftId: string
  offline?: boolean
}) {
  const { catalog, user, toast, refresh, rememberDraft } = useApp(),
    { busy, error, run } = useWork(),
    [d, set] = useState<Skill>(() => ({ ...blank, ...initial }))
  const [ok, agree] = useState(false),
    [file, pick] = useState<File | null>(null),
    [staged, cache] = useState<Uploaded | null>(null),
    [busyText, stage] = useState('')
  const [method, choose] = useState('链接'),
    [saved, save] = useState(false)
  const existing = !!(base || user?.versions.some((v) => v.project === draftId))
  const update = (patch: Partial<Skill>) => {
    set((old) => ({ ...old, ...patch }))
    save(false)
  }
  const exportDraft = () => {
    const name = cleanSlug.test(d.id) ? d.id : 'new'
    const record = {
      schema: 'folio-project/1',
      id: d.id,
      ...Object.fromEntries(
        Object.keys(fieldLabels)
          .filter((k) => k !== 'file')
          .map((k) => [k, d[k as keyof Skill]]),
      ),
    }
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(record, null, 2)], { type: 'application/json' }),
    )
    const a = document.createElement('a')
    a.download = 'folio-' + name + '.json'
    a.href = url
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 5000)
  }
  const importDraft = async (f: File) => {
    if (!f.name.toLowerCase().endsWith('.json') || f.size > 96000)
      throw Error('请选择研页导出的 JSON 草稿。')
    const data = JSON.parse(await f.text())
    if (data?.schema !== 'folio-project/1' || typeof data.id !== 'string' || !Array.isArray(data.topics))
      throw Error('这不是可读取的研页草稿。')
    if (existing && data.id !== d.id) throw Error('草稿属于其他项目。')
    const copy = Object.fromEntries(
      Object.keys(fieldLabels)
        .filter((k) => k !== 'file' && typeof data[k] === 'string')
        .map((k) => [k, data[k].slice(0, 2500)]),
    )
    set({
      ...blank,
      ...copy,
      id: data.id.slice(0, 54),
      topics: topics.filter((x) => data.topics.includes(x)),
    })
    choose('链接')
    agree(false)
    save(false)
    toast('已读取本机草稿，提交前请核对内容。')
  }
  const submit = async () => {
    if (offline) return exportDraft()
    try {
      if (!cleanSlug.test(d.id) || d.id === 'new') throw Error('请填写合规的项目短名。')
      if (!d.topics.length) throw Error('请选择至少一项写作任务。')
      let data = { ...d, file: undefined } as Skill
      if (method === '上传 ZIP') {
        if (!file) throw Error('请选择含 SKILL.md 的 ZIP 文件。')
        if (file.size > maxBytes || !file.size) throw Error('ZIP 应为 25 MB 以内的非空文件。')
        stage('正在上传…')
        const item = staged || (await request<Uploaded>('/upload?purpose=package', file))
        cache(item)
        data.file = item.id
        delete data.download
      }
      stage('提交中…')
      const r = await request('/versions', {
        id: d.id,
        draft: draftId,
        agreed: ok,
        data,
        revision: base?.revision || 0,
      })
      await refresh()
      toast(r.decision === 'pending' ? '版本已提交，等待站长审核。' : '文字修改已发布。')
      navigate('studio/' + r.id + '?status=1')
    } finally {
      stage('')
    }
  }
  const field = (
    k: Exclude<keyof Skill, 'topics'>,
    max: number,
    placeholder: string,
    rows = 0,
    min = 1,
    kind = 'text',
  ) => {
    const props = {
      value: String(d[k] || ''),
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        update({ [k]: e.target.value }),
      maxLength: max,
      placeholder,
      required: min > 0,
      minLength: min,
    }
    return (
      <label className="field">
        <span>
          {fieldLabels[k] || k}
          {!min && <small>可选</small>}
        </span>
        {rows ? <textarea {...props} rows={rows} /> : <input type={kind} {...props} />}
      </label>
    )
  }
  return (
    <div className="workspace">
      <div>
        <ImportRelease
          value={d.source}
          apply={(r) => {
            choose('链接')
            update({
              name: d.name || r.name,
              version: r.tag,
              source: r.source,
              notice: r.notes.slice(0, 2400),
              download: r.archive,
              id: d.id || (cleanSlug.test(r.name.toLowerCase()) ? r.name.toLowerCase() : ''),
            })
          }}
        />
        <form
          className="panel"
          onSubmit={(e) => {
            e.preventDefault()
            void run(submit)
          }}
        >
          <fieldset disabled={busy}>
            <div className="row-between">
              <h2 className="notice-heading">项目资料</h2>
              {!offline && (
                <Button className="quiet" onClick={exportDraft}>
                  导出草稿
                </Button>
              )}
            </div>
            <details className="open-draft">
              <summary>从本机草稿继续</summary>
              <label className="field">
                <span>打开研页 JSON 草稿</span>
                <input
                  type="file"
                  accept=".json,application/json"
                  onChange={(e) => {
                    const file = e.target.files?.[0]
                    if (file) void run(() => importDraft(file))
                    e.target.value = ''
                  }}
                />
                <small>读入后会替换表单文字，文件只在浏览器中读取。草稿不含安装包。</small>
              </label>
            </details>
            <div className="form-grid">
              {field('name', 64, '读者看到的项目名称', 0, 2)}
              <label className="field">
                <span>项目短名</span>
                <input
                  value={d.id}
                  required
                  disabled={existing}
                  placeholder="例如 field-notes"
                  maxLength={54}
                  onChange={(e) => update({ id: e.target.value.toLowerCase() })}
                />
                <small>短名用于项目网址，使用小写字母、数字和连字符。</small>
              </label>
            </div>
            {field('subtitle', 80, '一句话说明能帮读者做什么', 0, 2)}
            {field('summary', 1200, '适合的论文类型、用途和限制', 4, 6)}
            <div className="field">
              <span>写作任务</span>
              <div className="topic-checks">
                {topics.map((t) => (
                  <CheckField
                    key={t}
                    checked={d.topics.includes(t)}
                    onChange={(v) =>
                      update({ topics: v ? [...d.topics, t] : d.topics.filter((x) => x !== t) })
                    }
                  >
                    {t}
                  </CheckField>
                ))}
              </div>
            </div>
            <h3 className="subhead">版本与许可</h3>
            <div className="form-grid">
              {field('version', 48, '例如 v1.1.0')}
              {field('license', 120, '例如 MIT 或原作者许可说明')}
            </div>
            {field('source', 1024, 'https://… 公开项目或发布说明', 0, 1, 'url')}
            <h3 className="subhead">安装方式</h3>
            {catalog.access.uploads && (
              <Tabs names={['链接', '上传 ZIP']} value={method} onSelect={choose} />
            )}
            {method === '链接' ? (
              <>
                {field('download', 1024, 'https://… 已固定版本的下载地址', 0, 1, 'url')}
                <p className="hint">
                  GitHub 安装包使用固定提交的源码 ZIP。可以通过上面的 Release
                  导入，也可填入其他托管平台的固定版本文件。
                </p>
              </>
            ) : (
              <label className="field">
                <span>上传安装包</span>
                <input
                  required
                  type="file"
                  accept=".zip"
                  onChange={(e) => {
                    pick(e.target.files?.[0] || null)
                    cache(null)
                  }}
                />
                <small>
                  含 SKILL.md 的 ZIP，最多 25 MB。文件和草稿分开保存，重新打开草稿时请重新选文件。
                </small>
              </label>
            )}
            {field('instructions', 2500, '请标明目录、依赖、联网行为、权限、命令和必要的备份。', 5, 3)}
            <h3 className="subhead">示例与指令</h3>
            {field('caseText', 2000, '用虚构材料说明输入与预期输出', 4, 3)}
            {field('prompt', 2200, '一条可以实际试用的 Skill 指令', 4, 3)}
            {field('use', 1600, '如何验证安装和实际结果', 3, 0)}
            <h3 className="subhead">发布与审核</h3>
            {field('notice', 2400, '说明这次增加或修改了什么', 4, 1)}
            {offline ? (
              <>
                <p className="note">本地草稿不会自动提交。请下载保存，工作区开放后可直接导入。</p>
                <Alert text={error} />
                <div className="actions">
                  <Button className="primary" onClick={exportDraft}>
                    <Download size={16} />
                    下载本机草稿
                  </Button>
                </div>
              </>
            ) : (
              <>
                <CheckField required checked={ok} onChange={agree}>
                  我有权提交以上内容和安装材料，同意站长核验。批准后，说明和可公开下载的版本将独立保留，直到下架。
                </CheckField>
                <Alert text={error} />
                <div className="actions">
                  <Button className="primary" type="submit" disabled={!ok} busy={busy}>
                    <Send size={16} />
                    {busyText || '提交审核'}
                  </Button>
                  <Button
                    onClick={() =>
                      run(async () => {
                        if (!user) throw Error('请先登录。')
                        const data = { ...d, file: undefined }
                        await request('/drafts', { id: draftId, data })
                        rememberDraft(user.id, draftId, data)
                        save(true)
                        toast('已保存私人草稿。')
                      })
                    }
                    disabled={busy}
                  >
                    <Save size={15} />
                    {saved ? '草稿已保存' : '保存草稿'}
                  </Button>
                </div>
              </>
            )}
          </fieldset>
        </form>
      </div>
      <aside>
        <h3>上线前核对</h3>
        <dl>
          <dt>首次上架</dt>
          <dd>填写用途、许可、示例、来源和安装材料，由站长审核后发布。</dd>
          <dt>普通文字修改</dt>
          <dd>已发布项目可在「项目介绍」直接更新介绍和用途。</dd>
          <dt>重要变更</dt>
          <dd>新版、命令、指令、外链或安装包的改动需要复审。等待期间保留上次获批的下载。</dd>
        </dl>
        {offline ? (
          <Link to="skills" className="side-link">
            返回 Skill 广场
            <ChevronRight size={16} />
          </Link>
        ) : (
          <Link to="me?tab=studio" className="side-link">
            我的项目和草稿
            <ChevronRight size={16} />
          </Link>
        )}
      </aside>
    </div>
  )
}
function StudioBody({ id, params }: { id: string; params: URLSearchParams }) {
  const { user, catalog, toast, refresh } = useApp(),
    m = user!
  const base = catalog.projects.find((x) => x.id === id),
    versions = m.versions.filter((v) => v.project === id),
    draft = m.drafts.find((f) => f.id === id)
  const [cancel, ask] = useState(false),
    revise = versions.find((v) => v.id === params.get('revise')),
    pending = versions.find((x) => x.decision === 'pending')
  const [tab, pick] = useState(
    params.has('draft') || params.has('revise')
      ? '新版本'
      : pending || params.has('status')
        ? '发布历史'
        : base
          ? '项目介绍'
          : '新版本',
  )
  if (base && !(base.ownerId === m.id || (m.admin && id === 'ld-skill')))
    return <Empty title="你没有这个项目的维护权限。" />
  const initial = revise?.data ||
    draft?.data ||
    (base ? { ...base, notice: '' } : versions[0]?.data) || { ...blank, id: id === 'new' ? '' : id }
  const safe = initial.file ? { ...initial, file: undefined, download: '' } : initial
  const isNew = id === 'new' || (!versions.length && !base)
  return (
    <>
      <Back title="创作者中心" href="me?tab=studio" name="我的项目" />
      <Banner
        title={base?.name || safe.name || '提交 Skill'}
        kicker="创作者中心"
        intro={
          base
            ? '修改项目介绍、发布公告、提交新版本，或核对审核结果。'
            : '先保存为私人草稿。提交后只有站长能查看，审核通过后才会公开。'
        }
        art="sheets"
        actions={
          base ? (
            <>
              <Link className="btn" to={'skill/' + id}>
                查看公开页
              </Link>
              <Link className="text-link" to={'forum?tab=wish&project=' + id}>
                项目路线图
              </Link>
            </>
          ) : null
        }
      />
      {!isNew && (
        <div className="tab-space">
          <Tabs
            names={base ? ['项目介绍', '新版本', '项目公告', '发布历史'] : ['新版本', '发布历史']}
            value={tab}
            onSelect={pick}
          />
        </div>
      )}
      {pending && (
        <div className="callout">
          <div>
            <strong>{pending.data.version} 正在审核</strong>
            <p className="muted">
              如需继续修改，请先撤回此次申请。{base ? '旧版仍可下载。' : '项目暂未公开。'}
            </p>
          </div>
          <Button onClick={() => ask(true)}>撤回申请</Button>
        </div>
      )}
      {cancel && pending && (
        <Confirm
          title="撤回待审版本？"
          label="撤回版本"
          onClose={() => ask(false)}
          act={async () => {
            await request('/cancel-version', { id: pending.id })
            await refresh()
            pick('新版本')
            toast('已撤回，修改后可再提交。')
          }}
        >
          <p>本次上传的待审安装包将失效，已发布的版本保持可用。</p>
        </Confirm>
      )}
      {revise?.feedback && <p className="note">{revise.feedback}</p>}
      {tab === '新版本' && !pending && <SubmitVersion base={base} initial={safe} draftId={id} />}
      {tab === '项目介绍' && base && !pending && <Blurb skill={base} />}
      {tab === '项目公告' && base && <ReleaseNote project={id} />}
      {tab === '发布历史' && (
        <>
          {versions.map((v) => (
            <div className="panel" key={v.id}>
              <div className="row-between">
                <h3>
                  {v.data.name} · {v.data.version}
                </h3>
                <span className="tag">{v.active ? '当前版' : statusLabels[v.decision]}</span>
              </div>
              <p className="meta">{dateText(v.time)}</p>
              <p className="prose">{v.data.notice || v.data.summary}</p>
              {v.feedback && <p className="note">{v.feedback}</p>}
              {v.decision === 'returned' && (
                <Link className="text-link" to={'studio/' + id + '?revise=' + v.id}>
                  按意见修订
                </Link>
              )}
            </div>
          ))}
          {!versions.length && <Empty title="暂无站内发布记录" />}
        </>
      )}
    </>
  )
}
export default function Studio({ id, params }: { id: string; params: URLSearchParams }) {
  const { status, catalog } = useApp()
  if (
    id === 'new' &&
    (status === 'static' || status === 'error' || (status === 'ready' && !catalog.access.posting))
  )
    return (
      <>
        <Back title="作者入驻" href="skills" name="Skill 广场" />
        <Banner
          title="准备项目草稿"
          kicker="作者入驻"
          intro="站内提交暂未开放。你可以先填写项目资料，也可以从 GitHub 导入。草稿只在本机处理，之后登录即可导入并提交审核。"
          art="sheets"
        />
        <SubmitVersion initial={blank} draftId="new" offline />
      </>
    )
  return (
    <PrivateGate posting title="创作者中心">
      <StudioBody id={id} params={params} />
    </PrivateGate>
  )
}
