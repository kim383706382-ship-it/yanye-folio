import { tasks } from './cases.ts'
export const repo = 'https://github.com/kim383706382-ship-it/yanye-folio'
export const issueApi = 'https://api.github.com/repos/kim383706382-ship-it/yanye-folio/issues'
export const author = 'kim383706382-ship-it'
import { ldRef } from './release.ts'
export { ldRef }
export const ldRepo = 'https://github.com/' + author + '/ld_skill'
export const ldRaw = 'https://raw.githubusercontent.com/' + author + '/ld_skill/' + ldRef
export const ldZip = 'https://codeload.github.com/' + author + '/ld_skill/zip/' + ldRef
const ks = 'cf1d86a151032053f89089b79f24642240b754cb'
const ksRepo = 'https://github.com/K-Dense-AI/scientific-agent-skills'
export const topics = tasks.map((t) => t.label)
export type Skill = {
  id: string
  name: string
  subtitle: string
  summary: string
  owner: string
  ownerId?: string
  topics: string[]
  version: string
  license: string
  source: string
  download?: string
  instructions: string
  kind: 'first' | 'index' | 'member'
  use?: string
  updated?: number
  file?: string
  caseText?: string
  prompt?: string
  notice?: string
  revision?: number
}
const index = (
  id: string,
  name: string,
  subtitle: string,
  summary: string,
  topic: number,
  version: string,
  instructions: string,
): Skill => ({
  id,
  name,
  subtitle,
  summary,
  owner: 'K-Dense-AI',
  topics: [topics[topic]],
  version,
  license: 'MIT',
  source: ksRepo + '/tree/' + ks + '/skills/' + id,
  instructions,
  kind: 'index',
})
export const library: Skill[] = [
  {
    id: 'ld-skill',
    name: 'LD Skill',
    subtitle: '论文写作与文献综述',
    summary: '起草和修改中英文稿件，整理文献证据，制作综述表格与组会汇报。',
    owner: author,
    topics,
    version: ldRef.slice(0, 7),
    license: '原仓库未附开放许可证',
    source: ldRepo + '/tree/' + ldRef,
    download: ldZip,
    kind: 'first',
    instructions:
      '解压后打开 skills 文件夹，把完整的 ld-skill 文件夹复制到项目的 .agents/skills/ 下。已有同名目录时先备份。',
    use: '$ld-skill 请只检查下面这段假设推导。指出缺失的机制，给出一版修订，并保留原文的证据强度。',
  },
  index(
    'citation-management',
    'Citation Management',
    '核对引文与出版信息',
    '根据题名或 DOI 整理书目，检查作者、年份和出版来源。',
    0,
    '2.3',
    '先查看原项目的依赖和联网说明。检索结果仍需回到出版页或原文逐项核对。',
  ),
  index(
    'scientific-critical-thinking',
    'Scientific Critical Thinking',
    '检查理论推理与证据',
    '检查理论主张的证据、混淆因素和替代解释，找出推理缺口。',
    1,
    '1.5',
    '阅读原项目的使用说明。可先用一段不含敏感信息的论述，试着区分观察结果与推论。',
  ),
  index(
    'peer-review',
    'Peer Review',
    '从审稿视角检视研究',
    '核对研究问题、方法与结果的对应关系，为获授权的稿件拟写修改意见。',
    2,
    '2.4',
    '仅使用有权处理的材料。涉及未公开的审稿稿件时，请遵守期刊和所在机构的保密要求。',
  ),
  index(
    'statistical-analysis',
    'Statistical Analysis',
    '选择分析方法与解释结果',
    '按研究设计和变量类型，检查统计假设、效应大小与估计区间。',
    3,
    '2.0',
    '先查看原项目列出的运行依赖。把分析计划、已完成的检验与拟补充的分析分开记录。',
  ),
]
export type Resource = {
  id: string
  title: string
  type: string
  desc: string
  href: string
  cover?: string
  source?: string
  author?: string
  license?: string
  date?: number
}
export const resources: Resource[] = [
  {
    id: 'excel',
    title: '文献梳理表',
    type: 'Excel',
    desc: '把研究目标、设计、变量与发现放在同一行，按字段横向比较论文。',
    href: ldRaw + '/skills/ld-skill/assets/literature-review/literature-review.xlsx',
    cover: ldRaw + '/docs/previews/literature-review-excel.png',
    source: ldRepo + '/blob/' + ldRef + '/skills/ld-skill/references/10-literature-review.md',
  },
  {
    id: 'ppt',
    title: '文献汇报模板',
    type: 'PowerPoint',
    desc: '以论文原题为标题，用原文截图、关键句和批注呈现研究证据。含九种版式。',
    href: ldRaw + '/skills/ld-skill/assets/literature-review/literature-review.pptx',
    cover: ldRaw + '/docs/previews/literature-review-ppt.png',
    source: ldRepo + '/blob/' + ldRef + '/skills/ld-skill/references/10-literature-review.md',
  },
]
export const prompts = [
  '请只使用我提供的论文，围绕同一研究问题比较解释机制、研究设计和结论。逐条标出证据所在页，找不到原文的条目标为待核实。',
  '请找出这段假设推导中被省略的一步。分别写明前因、心理机制和结果变量，指出可能的替代解释，再给出保留原意的修订稿。',
  '请将研究中的构念、操作化方式、测量时间和因变量放在一起核对。区分意愿与实际行为，对超出数据范围的推断提出修改意见。',
  '请对照我提供的统计表核对结果段，保留系数、区间和样本量。区分相关与因果，说明哪些结论需要更强的设计才能支持。',
]
export const secondary = [
  [
    '建立证据矩阵',
    '请按论文原题、年份与期刊、研究目标、理论、方法、变量、主要结果和证据位置整理文献。没有报告的字段保持明确缺失。',
  ],
  [
    '审视竞争性解释',
    '请给出能够解释同一现象的另一种机制，指出现有设计能否区分两种解释，并标出推导最需要新证据的那句话。',
  ],
  [
    '复核实验材料',
    '请比较各组材料，识别除目标操纵外可能同时变化的线索，并提出一段最小幅度的修改。保留原有组别和因变量。',
  ],
  [
    '收紧讨论边界',
    '请对照样本、情境和测量方式检查讨论段，逐句区分直接发现、可能解释和未来研究方向。不要新增实验或引用。',
  ],
]
export const notices = [
  {
    id: 'folio-reading',
    project: '',
    title: '改稿案例有了独立目录，写作工具可按任务筛选',
    date: '2026-12-30',
    body: '在「改稿案例」对照原稿与修订稿，点开高亮句查看批注。到「Skill 广场」按写作任务筛选工具，返回时保留筛选条件。在「资源库」可直接下载文献梳理表和汇报模板。',
    url: repo + '/commits/main/',
  },
  {
    id: 'folio-public',
    project: '',
    title: '研页开放浏览，模板和安装包可以直接下载',
    date: '2026-12-28',
    body: '从首页搜索写作问题，或从四个任务进入改稿案例。资源库提供文献梳理表和汇报模板，安装助手保留 GitHub 备用下载。收藏的公开条目可在本机书架找到。',
    url: repo + '/commit/677317e7cd98441addb744c25fa10e98a8798fc3',
  },
  {
    id: 'ld-notes',
    project: 'ld-skill',
    title: '论文写作与文献综述分列展示',
    date: '2026-12-28',
    body: 'LD Skill 主页按写作任务和文献整理两条路径组织，补充了可直接使用的指令与模板入口。',
    url: ldRepo + '/commit/' + ldRef,
  },
  {
    id: 'ld-review',
    project: 'ld-skill',
    title: '增加文献综述、证据核对和组会汇报',
    date: '2026-12-27',
    body: '可以选择输出 Excel、可编辑的 PPT、汇报 PDF 以及可获取的论文原文。模板和示例可以单独下载查看。',
    url: ldRepo + '/blob/' + ldRef + '/CHANGELOG.md',
  },
]
export const workflow = ['准备材料', '选择任务', '本地安装', '核对结果']
export const categories = ['论文写作', '使用答疑', '研究方法', '功能建议']
export const dateText = (v: number | string) => {
  const d = new Date(v)
  if (!Number.isFinite(d.valueOf())) return ''
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone: 'Asia/Shanghai',
  })
    .format(d)
    .replaceAll('/', '.')
}
export function sizeText(n: number) {
  return n < 1e6 ? Math.max(1, Math.round(n / 1000)) + ' KB' : (n / 1e6).toFixed(1) + ' MB'
}
export function urlOK(value: string) {
  try {
    const u = new URL(value)
    return u.protocol === 'https:' && !u.username && !u.password ? u.href : ''
  } catch {
    return ''
  }
}
export const appLink = (path: string) => location.origin + location.pathname + '#/' + path
export const asName = (s: string) => s.replace(/[\u0000-\u001f/\\]/g, '').slice(0, 100)
