import { TemplateDownload, TemplateCover } from './upstream'
import { useEffect, useState } from 'react'
import {
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronRight,
  ClipboardList,
  FileSpreadsheet,
  Highlighter,
  Layers,
  MessageSquare,
  Plus,
  Presentation,
  ScanText,
  Search,
  SquarePen,
  Users,
  RefreshCw,
  Clock3,
} from 'lucide-react'
import { postsToRows } from './thread-links'
import {
  Banner,
  Back,
  Button,
  CheckField,
  Copy,
  Dialog,
  DownloadLink,
  Empty,
  External,
  Link,
  Query,
  RowLink,
  Save,
  Section,
  SourceLink,
  Tabs,
} from './ui'
import { tasks } from './cases'
import {
  dateText,
  topics,
  ldZip,
  ldRepo,
  ldRef,
  notices,
  repo,
  author,
  library,
  prompts,
  secondary,
  type Skill,
} from './library'
import { useApp, navigate, gitFetch, type News } from './core'

const iconMap = [BookOpen, Layers, ClipboardList, ScanText]
export function Skills({ params }: { params: URLSearchParams }) {
  const { catalog, requireUser, status } = useApp()
  const [filter, setF] = useState(
    topics.includes(params.get('task') || '') ? params.get('task')! : '全部',
  )
  const [q, set] = useState('')
  const show = catalog.projects.filter(
    (p) =>
      (filter === '全部' || p.topics.includes(filter)) &&
      [p.name, p.subtitle, p.summary, p.owner, p.topics.join(' ')]
        .join(' ')
        .toLowerCase()
        .replace(/\s/g, '')
        .includes(q.toLowerCase().replace(/\s/g, '')),
  )
  const local = show.filter((p) => p.kind !== 'index'),
    ext = show.filter((p) => p.kind === 'index')
  return (
    <>
      <Banner
        title="Skill 广场"
        intro="按正在写的章节找工具，先看案例，再决定用哪一个。"
        art="book"
        actions={
          status === 'static' || status === 'error' || (status === 'ready' && !catalog.access.posting) ? (
            <Link className="btn primary" to="studio/new">
              <Plus size={17} />
              作者入驻
            </Link>
          ) : (
            <Button
              className="primary"
              onClick={() => {
                if (requireUser('studio/new')) navigate('studio/new')
              }}
            >
              <Plus size={17} />
              提交 Skill
            </Button>
          )
        }
      />
      <div className="toolbar">
        <Tabs names={['全部', ...topics]} value={filter} onSelect={setF} />
        <Query value={q} onChange={set} placeholder="搜索名称或作者" />
      </div>
      {local.length > 0 && (
        <div className="feature-list">
          {local.map((s) => (
            <Link to={'skill/' + s.id} key={s.id} className="feature">
              <div className="feature-mark">
                <BookOpen size={30} strokeWidth={1.1} />
              </div>
              <div>
                <div className="eyebrow">
                  {s.owner}　·　{s.kind === 'member' ? '社区项目' : '首批项目'}
                </div>
                <h2>{s.name}</h2>
                <p>{s.subtitle}</p>
                <p className="summary">{s.summary}</p>
                <div className="chips">
                  {s.topics.map((t) => (
                    <span key={t}>{t}</span>
                  ))}
                </div>
              </div>
              <ChevronRight size={20} />
            </Link>
          ))}
        </div>
      )}
      {ext.length > 0 && (
        <Section title="外部开源项目" sub="按写作任务整理的公开项目索引。可先查看原作者的说明和许可。">
          <div className="skill-grid">
            {ext.map((s) => {
              const Icon = iconMap[Math.max(0, topics.indexOf(s.topics[0]))]
              return (
                <Link className="skill-card" key={s.id} to={'skill/' + s.id}>
                  <div className="card-top">
                    <Icon size={22} strokeWidth={1.55} />
                    <span className="meta">{s.topics[0]}</span>
                  </div>
                  <h3>{s.subtitle}</h3>
                  <div className="english">{s.name}</div>
                  <p>{s.summary}</p>
                  <div className="row-between">
                    <span className="meta">
                      {s.owner} · {s.license}
                    </span>
                    <ChevronRight size={17} />
                  </div>
                </Link>
              )
            })}
          </div>
        </Section>
      )}
      {!show.length && (
        <Empty title="未找到符合条件的 Skill">
          <Button
            onClick={() => {
              set('')
              setF('全部')
            }}
          >
            查看全部
          </Button>
        </Empty>
      )}
    </>
  )
}
export function Missing() {
  return (
    <>
      <Banner
        title="暂未找到这页内容"
        intro="条目可能已移动、下架，或当前无法连接社区。"
        actions={
          <Link className="btn primary" to="">
            回到首页
          </Link>
        }
      />
    </>
  )
}
export function SkillPage({ id }: { id: string }) {
  const { catalog, user } = useApp()
  const s = catalog.projects.find((p) => p.id === id)
  if (!s) return <Missing />
  const ld = id === 'ld-skill',
    ext = s.kind === 'index'
  const authorRoute = 'author/' + encodeURIComponent(s.ownerId || s.owner)
  return (
    <>
      <Back title={s.name} href="skills" name="Skill 广场" />
      <Banner
        title={s.name}
        kicker={ext ? '外部开源项目' : s.subtitle}
        intro={s.summary}
        art="book"
        actions={
          <>
            {ld ? (
              <Link className="btn primary" to="install">
                安装与试用
              </Link>
            ) : s.download ? (
              <DownloadLink primary href={s.download} label="下载当前版" />
            ) : (
              <External className="btn primary" href={s.source}>
                查看原项目
                <ArrowUpRight size={16} />
              </External>
            )}
            <Save target={'skill/' + id} />
            <Link to={'forum?project=' + id} className="btn">
              <MessageSquare size={16} />
              项目讨论
            </Link>
            {user && (user.id === s.ownerId || (user.admin && ld)) && !ext && (
              <Link className="btn" to={'studio/' + s.id}>
                管理项目
              </Link>
            )}
          </>
        }
      />
      <div className="details">
        <article>
          {ld ? (
            <Section title="从哪一步开始">
              <div className="pair">
                <Link to="case/1" className="choice">
                  <SquarePen size={23} />
                  <h3>论文写作</h3>
                  <p>带着研究问题、材料或原稿，尝试中英文起草、假设推导和逐段修改。</p>
                  <span>
                    读改稿案例 <ChevronRight size={15} />
                  </span>
                </Link>
                <Link to="resources" className="choice">
                  <FileSpreadsheet size={23} />
                  <h3>文献综述</h3>
                  <p>整理论文证据，核对原文位置，制作可编辑的 Excel、PPT 与汇报 PDF。</p>
                  <span>
                    看模板与字段 <ChevronRight size={15} />
                  </span>
                </Link>
              </div>
            </Section>
          ) : (
            <Section title="使用说明">
              <p className="prose">{s.instructions}</p>
              {ext && (
                <p className="muted">
                  本条目是公开资料索引。项目由 {s.owner} 独立维护，研页没有代替作者提交或审核其安装包。
                </p>
              )}
            </Section>
          )}
          {s.caseText && (
            <Section title="作者示例">
              <p className="prose">{s.caseText}</p>
            </Section>
          )}
          {s.prompt && (
            <Section title="作者指令">
              <Prompt text={s.prompt} />
            </Section>
          )}
          {s.use && !ld && (
            <Section title="试用方法">
              <p className="prose">{s.use}</p>
            </Section>
          )}
          <Section title={ld ? '改稿案例' : '相关写作案例'}>
            {tasks.map(
              (t, i) =>
                s.topics.includes(t.label) && (
                  <RowLink key={i} title={t.article} sub={t.problem} to={'case/' + i} meta={t.label} />
                ),
            )}
          </Section>
          {ld && (
            <Section title="模板下载">
              <TemplateList />
            </Section>
          )}
          <Section
            title="项目讨论"
            action={
              <Link className="text-link" to={'forum?project=' + s.id}>
                进入论坛
              </Link>
            }
          >
            {postsToRows(
              catalog.posts.filter((p) => p.project === s.id).slice(0, 3),
              '还没有与该项目关联的帖子。',
            )}
          </Section>
        </article>
        <aside>
          <h3>项目信息</h3>
          <dl>
            <dt>作者</dt>
            <dd>
              <Link to={authorRoute} className="text-link">
                {s.owner}
              </Link>
            </dd>
            <dt>当前版本</dt>
            <dd>{s.version}</dd>
            <dt>许可</dt>
            <dd>{s.license}</dd>
            <dt>来源</dt>
            <dd>
              <SourceLink href={s.source} />
            </dd>
          </dl>
          <Save kind="follow" target={s.ownerId || s.owner} label="关注作者" />
          {!ext && (
            <>
              <Link className="side-link" to={'updates?project=' + id}>
                更新记录
                <ChevronRight size={15} />
              </Link>
              <Link className="side-link" to={'forum?project=' + id + '&tab=wish'}>
                许愿与路线图
                <ChevronRight size={15} />
              </Link>
            </>
          )}
          <Link className="side-link" to={'submit?project=' + id}>
            私下反馈给站长
            <ChevronRight size={15} />
          </Link>
          {s.kind === 'member' && (
            <Link className="side-link" to={'report?kind=project&id=' + id}>
              举报或申请下架
              <ChevronRight size={15} />
            </Link>
          )}
        </aside>
      </div>
    </>
  )
}
export function AuthorPage({ id }: { id: string }) {
  const { catalog } = useApp()
  const skills = catalog.projects.filter((s) => (s.ownerId || s.owner) === id)
  const person = catalog.contributors.find((a) => a.id === id)
  if (!skills.length && !person) return <Missing />
  const name = person?.name || skills[0].owner
  return (
    <>
      <Back title="作者档案" href="skills" name="Skill 广场" />
      <Banner
        title={name}
        kicker="公开贡献"
        actions={<Save kind="follow" target={id} label="关注作者" />}
      />
      {skills.length > 0 && (
        <Section title="收录项目">
          {skills.map((s) => (
            <RowLink
              key={s.id}
              to={'skill/' + s.id}
              title={s.name}
              sub={s.subtitle}
              meta={s.kind === 'index' ? '外部索引' : '社区项目'}
            />
          ))}
        </Section>
      )}
      {person && (
        <Section title="社区贡献">
          <p>同意展示的公开贡献共 {person.total} 项。</p>
        </Section>
      )}
    </>
  )
}

function Prompt({ text }: { text: string }) {
  return (
    <div className="prompt">
      <p>{text}</p>
      <Copy text={text} />
    </div>
  )
}
export function Prompts({ params }: { params: URLSearchParams }) {
  const [i, setI] = useState(Math.max(0, topics.indexOf(params.get('task') || '')))
  return (
    <>
      <Back title="指令库" href="resources" name="资源库" />
      <Banner
        title="写作指令库"
        intro="选择当前任务，复制指令，并在本地对话中附上你有权使用的研究材料。"
      />
      <Tabs names={topics} value={topics[i]} onSelect={(s) => setI(topics.indexOf(s))} />
      <Section title={tasks[i].article}>
        <Prompt text={prompts[i]} />
      </Section>
      <Section title={secondary[i][0]}>
        <Prompt text={secondary[i][1]} />
      </Section>
      <RowLink
        title="配合 LD Skill 使用"
        sub="在指令最前方加上 $ld-skill，再附上自己的原稿。"
        to="install"
      />
    </>
  )
}
export function CasePage({ id }: { id: string }) {
  const i = Number(id),
    t = tasks[i]
  const [split, setSplit] = useState(50),
    [visible, set] = useState(true)
  if (!t) return <Missing />
  const mark = (
    <span
      role="button"
      tabIndex={0}
      className="marker"
      aria-expanded={visible}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          set(!visible)
        }
      }}
      onClick={() => set(!visible)}
    >
      {t.edit}
    </span>
  )
  return (
    <>
      <Back title="改稿案例" />
      <div className="reading">
        <div className="reading-meta">
          <span>{t.label}</span>
          <span>教学示例 · 虚构材料</span>
        </div>
        <h1>{t.article}</h1>
        <p className="lead">{t.problem}</p>
      </div>
      <div className="comparison">
        <div className="compare-tools">
          <button onClick={() => setSplit(0)} aria-pressed={split === 0}>
            只看原稿
          </button>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={split}
            aria-label="调整原稿与修订稿的对比宽度"
            aria-valuetext={
              split === 0 ? '只看原稿' : split === 100 ? '只看修订稿' : '修订稿占 ' + split + '%'
            }
            onChange={(e) => setSplit(+e.target.value)}
          />
          <button onClick={() => setSplit(100)} aria-pressed={split === 100}>
            只看修订稿
          </button>
          <button onClick={() => setSplit(50)} aria-pressed={split === 50}>
            对照
          </button>
        </div>
        <div
          className={'versions ' + (split === 0 || split === 100 ? 'single' : '')}
          style={{ '--balance': Math.max(30, Math.min(70, 100 - split)) + '%' } as React.CSSProperties}
        >
          {split < 100 && (
            <article>
              <div className="eyebrow">原稿</div>
              <p>{t.draft}</p>
            </article>
          )}
          {split > 0 && (
            <article>
              <div className="eyebrow">修订稿</div>
              <p>
                {t.before}
                {mark}
                {t.after}
              </p>
            </article>
          )}
        </div>
        {visible && split > 0 && (
          <div className="annotation">
            <Highlighter size={18} />
            <div>
              <strong>修改批注</strong>
              <p>{t.reason}</p>
            </div>
          </div>
        )}
        {!visible && split > 0 && (
          <Button className="quiet" onClick={() => set(true)}>
            查看高亮处批注
          </Button>
        )}
      </div>
      <div className="narrow">
        <Section title="用自己的段落试一遍" action={<Save target={'case/' + i} />}>
          <Prompt text={prompts[i]} />
          <div className="actions">
            <Link className="btn primary" to={'skills?task=' + encodeURIComponent(t.label)}>
              查找相关 Skill
            </Link>
            <Link className="btn" to={'prompts?task=' + encodeURIComponent(t.label)}>
              更多指令
            </Link>
            <Link className="text-link" to={'forum?topic=' + encodeURIComponent(t.problem)}>
              讨论这个问题
            </Link>
          </div>
        </Section>
        <Section title="继续阅读">
          {tasks.map(
            (k, j) => j !== i && <RowLink key={j} title={k.article} to={'case/' + j} meta={k.label} />,
          )}
        </Section>
      </div>
    </>
  )
}
function TemplateList() {
  return (
    <>
      {['excel', 'ppt'].map((key, i) => (
        <RowLink
          key={key}
          title={i ? '文献汇报模板' : '文献梳理表'}
          meta={i ? 'PowerPoint' : 'Excel'}
          icon={i ? <Presentation size={20} /> : <FileSpreadsheet size={20} />}
          to={'resource/' + key}
        />
      ))}
    </>
  )
}
export function Resources() {
  const { catalog } = useApp()
  const [q, set] = useState(''),
    [filter, select] = useState('全部')
  const rows = catalog.files.filter(
    (t) =>
      (filter === '全部' || (filter === '社区共享' ? !t.cover : !!t.cover)) &&
      (t.title + t.type + t.desc + (t.id === 'ppt' ? 'ppt' : ''))
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  )
  return (
    <>
      <Banner
        title="资源库"
        intro="预览学术写作模板、复制指令，或分享你整理的研究工具。"
        art="sheets"
        actions={
          <>
            <Link to="prompts" className="btn primary">
              <ClipboardList size={17} />
              写作指令库
            </Link>
            <Link to="submit" className="btn">
              <Plus size={16} />
              投稿给站长
            </Link>
          </>
        }
      />
      <div className="toolbar">
        <Tabs names={['全部', 'LD 模板', '社区共享']} value={filter} onSelect={select} />
        <Query value={q} onChange={set} placeholder="搜索资源" />
      </div>
      <div className="resource-grid">
        {rows.map((t) => (
          <Link to={'resource/' + t.id} className="resource-card" key={t.id}>
            <div className="thumb">
              <div className="paper-thumb">
                {t.id === 'ppt' ? <Presentation size={38} /> : <FilesArt />}
                <span>{t.type}</span>
              </div>
              {t.cover && <TemplateCover url={t.cover} alt={t.title + '预览'} />}
            </div>
            <div className="card-content">
              <div className="eyebrow">
                {t.type}　·　{t.cover ? 'LD Skill' : '社区共享'}
              </div>
              <h2>{t.title}</h2>
              <p>{t.desc}</p>
            </div>
          </Link>
        ))}
      </div>
      {!rows.length && (
        <Empty title={q ? '没有匹配的资源' : '暂时没有公开的社区投稿'}>
          经过授权和审核的作品会展示在这里。
        </Empty>
      )}
      <Section title="写作任务">
        {tasks.map((t, i) => (
          <RowLink key={i} title={t.article} to={'case/' + i} meta={t.label} />
        ))}
      </Section>
    </>
  )
}
function FilesArt() {
  return <FileSpreadsheet size={36} />
}
export function ResourceDetail({ id }: { id: string }) {
  const { catalog } = useApp()
  const t = catalog.files.find((t) => t.id === id)
  const [view, set] = useState(false),
    [failed, fail] = useState(false)
  if (!t) return <Missing />
  return (
    <>
      <Back title={t.title} href="resources" name="资源库" />
      <Banner
        title={t.title}
        kicker={t.type + '　·　' + (t.cover ? 'LD Skill' : t.author || '社区共享')}
        intro={t.desc}
        art="none"
        actions={
          <>
            {t.cover ? (
              <TemplateDownload url={t.href} label={'下载 ' + t.type} />
            ) : (
              <DownloadLink href={t.href} label={'下载 ' + t.type} primary />
            )}
            <Save target={'resource/' + id} />
            {t.source && <SourceLink href={t.source} label="使用说明" />}
          </>
        }
      />
      {t.cover && !failed && (
        <>
          <button
            className="preview"
            onClick={() => set(true)}
            aria-label={'放大查看' + t.title + '预览'}
          >
            <TemplateCover url={t.cover} alt={t.title} onFail={() => fail(true)} />
            <span>
              <Search size={15} />
              放大查看
            </span>
          </button>
          {view && (
            <Dialog wide title={t.title} onClose={() => set(false)}>
              <TemplateCover className="full-preview" url={t.cover} alt={t.title + '大图'} />
            </Dialog>
          )}
        </>
      )}
      {failed && <p className="muted">暂时无法载入预览图。可以尝试上方的模板下载。</p>}
      <div className="narrow">
        {t.cover ? (
          <Section title="使用建议">
            <p className="prose">
              {id === 'excel'
                ? '每篇文献一行，保留英文原题、合并的年份与期刊、研究主题和变量等字段。可将证据对应到 PDF 页码，方便日后复核。'
                : '以论文题名作为页标题。重点原句放大后配上短批注，清楚区分文章结论与自己的推论。原文截图仅使用有权限的材料。'}
            </p>
            <RowLink title="LD Skill" sub="使用同一套版式整理你的文献" to="skill/ld-skill" />
          </Section>
        ) : (
          <Section title="使用许可">
            <p>{t.license}</p>
            <p className="muted">下载后请核实来源与文件类型，勿启用来历不明的宏。</p>
            <Link className="text-link" to={'report?kind=resource&id=' + id}>
              举报或申请下架
            </Link>
          </Section>
        )}
      </div>
    </>
  )
}
export function Install() {
  const { catalog } = useApp(),
    [tick, set] = useState(false),
    [ready, done] = useState(false)
  const s = catalog.projects.find((p) => p.id === 'ld-skill') || library[0]
  return (
    <>
      <Back title="本地安装" href="skill/ld-skill" name="LD Skill" />
      <Banner
        title="安装 LD Skill"
        intro="把 Skill 放入研究项目目录，之后就能在 Codex 中用同一组指令处理写作与文献。"
        art="sheets"
      />
      <div className="narrow install">
        <Section title="取得安装包">
          <p className="prose">当前收录版本 {s.version}。请先查看来源和说明，再下载完整压缩包。</p>
          <div className="actions">
            {s.download && <DownloadLink href={s.download} primary label="下载 ZIP 安装包" />}
            {s.download === ldZip && import.meta.env.VITE_FOLIO_DIRECT === 'yes' && (
              <External href={ldZip} className="btn">
                GitHub 备用下载
              </External>
            )}
            <SourceLink href={s.source} label="检查项目来源" />
          </div>
        </Section>
        <Section title="复制文件夹">
          <p className="prose">{s.instructions}</p>
          <div className="path-line">
            <code>.agents/skills/ld-skill/SKILL.md</code>
            <Copy simple label="复制路径" text=".agents/skills/ld-skill/SKILL.md" />
          </div>
          <CheckField checked={tick} onChange={set}>
            我已在项目目录下核对这个文件的位置
          </CheckField>
        </Section>
        <Section title="在新会话中试用">
          <Prompt text="$ld-skill 请说明你可以如何帮助我写论文和整理文献。先不要改动任何文件。" />
          <CheckField checked={ready} onChange={done}>
            Codex 已识别 LD Skill，并介绍了两项功能
          </CheckField>
          <p className="note">
            {tick && ready
              ? '两项自检已勾选。可以开始试用写作案例了。'
              : '本页由你手动核对，不读取电脑上的文件。如果未识别，请检查文件夹是否多套了一层，并在正确的项目中新建会话。'}
          </p>
          <div className="actions">
            <Link className="btn" to="prompts">
              选择写作指令
            </Link>
            <Link className="btn" to="forum?project=ld-skill">
              查看使用答疑
            </Link>
          </div>
        </Section>
      </div>
    </>
  )
}
export function Updates({ params }: { params: URLSearchParams }) {
  const { catalog } = useApp()
  const [f, set] = useState(params.get('project') || '')
  const focus = params.get('item')
  const [releaseNotes, updateNotes] = useState<News[]>([])
  useEffect(() => {
    let active = true
    const feeds = [
      ['yanye-folio', ''],
      ['ld_skill', 'ld-skill'],
    ]
    for (const [slug, project] of feeds) {
      void gitFetch<any[]>(
        'https://api.github.com/repos/' + author + '/' + slug + '/releases?per_page=10',
      )
        .then((list) => {
          if (!active || !Array.isArray(list)) return
          const news = list
            .filter((x) => x.published_at && !x.draft && !x.prerelease)
            .map((x) => ({
              id: 'release-' + slug + '-' + x.id,
              project,
              time: Date.parse(x.published_at),
              url: x.html_url,
              version: x.tag_name,
              title: x.name || x.tag_name,
              body:
                String(x.body || '')
                  .trim()
                  .slice(0, 650) || '在原始发布页查看版本信息。',
            }))
          updateNotes((old) => [...old, ...news])
        })
        .catch(() => {})
    }
    return () => {
      active = false
    }
  }, [])
  const data = [
    ...catalog.news,
    ...releaseNotes.filter(
      (n) => !catalog.news.some((c) => c.project === n.project && c.version === n.version),
    ),
    ...notices.map((r) => ({ ...r, time: new Date(r.date + 'T00:00:00+08:00').getTime() })),
  ]
    .filter((r) => !f || (f === '@site' ? !r.project : r.project === f))
    .sort((a, b) => (a.id === focus ? -1 : b.id === focus ? 1 : b.time - a.time))
  const project = (id: string) => catalog.projects.find((p) => p.id === id)?.name || '研页公告'
  return (
    <>
      <Banner
        title="更新记录"
        intro="查看项目发布说明和社区公告，回到对应的安装与讨论页面。"
        art="road"
      />
      <div className="toolbar">
        <select aria-label="选择项目" value={f} onChange={(e) => set(e.target.value)}>
          <option value="">所有更新</option>
          <option value="@site">研页公告</option>
          {catalog.projects
            .filter((s) => s.kind !== 'index')
            .map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
        </select>
        <Link className="text-link" to={'forum?tab=wish&project=' + (f === '@site' ? '' : f)}>
          查看许愿墙与路线图
        </Link>
      </div>
      <div className="timeline">
        {data.map((item) => (
          <article className={item.id === focus ? 'selected-news' : ''} key={item.id}>
            <time>{dateText(item.time)}</time>
            <div>
              <div className="eyebrow">
                {project(item.project)}
                {item.id.startsWith('release-') ? ' · GitHub Release' : ''}
              </div>
              <h2>{item.title}</h2>
              <p>{item.body}</p>
              <div className="actions">
                {item.project && (
                  <Link className="text-link" to={'skill/' + item.project}>
                    查看项目
                  </Link>
                )}
                {item.url ? (
                  <SourceLink href={item.url} label="原始记录" />
                ) : (
                  <Link className="text-link" to={'report?kind=news&id=' + item.id}>
                    反馈该记录
                  </Link>
                )}
              </div>
            </div>
          </article>
        ))}
        {!data.length && <Empty title="还没有发布记录" />}
      </div>
      <p className="note">GitHub 发布说明供查阅，站内安装包只随已核准的版本更新。</p>
      <div className="actions">
        <External href={repo + '/releases'}>研页发布记录</External>
        <External href={ldRepo + '/releases'}>LD Skill 发布记录</External>
      </div>
    </>
  )
}
