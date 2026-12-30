import {
  ArrowRight,
  ArrowUpRight,
  ChevronRight,
  Files,
  FileSpreadsheet,
  Presentation,
  ScrollText,
  Layers2,
} from 'lucide-react'
import { Link } from './ui'
import { useApp } from './core'
import { CaseShelf } from './case-index'

export function HomeShelves() {
  const { catalog } = useApp()
  const tools = catalog.projects
    .slice()
    .sort((a, b) => Number(a.kind === 'index') - Number(b.kind === 'index'))
    .slice(0, 3)
  return (
    <div className="page-frame shelves">
      <CaseShelf />
      <div className="shelf-columns">
        <section aria-labelledby="tools-title">
          <div className="collection-title">
            <h2 id="tools-title">写作工具</h2>
            <Link to="skills">
              Skill 广场 <ArrowRight size={16} />
            </Link>
          </div>
          {tools.map((s, i) => (
            <Link className="shelf-row" key={s.id} to={'skill/' + s.id}>
              <span className={'shelf-mark mark-' + i}>
                {s.id === 'ld-skill' ? (
                  <em>LD</em>
                ) : s.id === 'citation-management' ? (
                  <Files />
                ) : (
                  <Layers2 />
                )}
              </span>
              <div>
                <h3 lang="en">{s.name}</h3>
                <p>{s.subtitle}</p>
              </div>
              <ChevronRight size={17} />
            </Link>
          ))}
        </section>
        <section aria-labelledby="guides-title">
          <div className="collection-title">
            <h2 id="guides-title">模板与指令</h2>
            <Link to="resources">
              资源库 <ArrowRight size={16} />
            </Link>
          </div>
          {catalog.files
            .filter((f) => f.cover)
            .slice(0, 2)
            .map((f) => (
              <Link className="shelf-row" key={f.id} to={'resource/' + f.id}>
                <span className={'shelf-mark mark-' + f.id}>
                  {f.id === 'ppt' ? <Presentation /> : <FileSpreadsheet />}
                </span>
                <div>
                  <h3>{f.title}</h3>
                  <p>
                    {f.id === 'excel' ? '按研究设计、变量与发现比较文献' : '用论文原文和批注汇报研究结果'}
                  </p>
                </div>
                <span className="format-tag">{f.id === 'excel' ? 'XLSX' : 'PPTX'}</span>
                <ChevronRight size={17} />
              </Link>
            ))}
          <Link className="shelf-row" to="prompts">
            <span className="shelf-mark">
              <ScrollText />
            </span>
            <div>
              <h3>写作指令库</h3>
              <p>选择写作任务，复制对应指令</p>
            </div>
            <ChevronRight size={17} />
          </Link>
        </section>
      </div>
      <div className="forum-invite">
        <div>
          <h2>写作论坛</h2>
          <p>和同行讨论写作问题，给工具作者提建议。</p>
        </div>
        <div className="inline">
          <Link to="forum" className="btn">
            浏览讨论 <ArrowUpRight size={16} />
          </Link>
          <Link to="forum?tab=wish" className="text-link">
            许愿墙与路线图 <ChevronRight size={15} />
          </Link>
        </div>
      </div>
    </div>
  )
}
