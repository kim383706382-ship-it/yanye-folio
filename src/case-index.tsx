import { ArrowRight, ChevronRight } from 'lucide-react'
import { tasks } from './cases'
import { Link, Banner } from './ui'

const topicNotes = [
  '比较不同研究的观点',
  '补全变量之间的推理',
  '区分意愿与实际行为',
  '把握研究结论的边界',
]

/** The four small diagrams also identify the corresponding chapters in the case index. */
export function Plate({ index }: { index: number }) {
  return (
    <svg
      className={'plate plate-' + index}
      aria-hidden="true"
      fill="none"
      viewBox="0 0 112 100"
      stroke="currentColor"
      strokeWidth="1.16"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {index === 0 && (
        <g transform="translate(-3,1)">
          <path opacity=".35" d="M21 77H100M16 28H33M41 10V20M94 28V62" strokeDasharray="1 3" />
          {[0, 1, 2].map((n) => (
            <g key={n} transform={'translate(0 ' + -n * 9 + ')'}>
              <path className="paper-face" d="M16 60L52 42L98 56L64 79Z" />
              <path d="M16 60v3l48 19 34-23v-3M64 79v3" />
              <path d="M19 62.8L62 79.6" opacity=".57" strokeWidth=".65" />
            </g>
          ))}
          <path
            d="M43 34L72 44M39 37L82 51M35 39L78 54M31 41L58 51M28 43L54 53M33 47L49 53"
            strokeWidth=".92"
            opacity=".76"
          />
          <path d="M58 54l6-4 7.5 2.6-6 4.3zM47 29l6-3 33 10" opacity=".38" />
        </g>
      )}
      {index === 1 && (
        <g transform="translate(2,-1)">
          <g opacity=".5" strokeWidth=".8">
            <circle cx="53" cy="52" r="36.5" strokeDasharray="1 3" />
            <path d="M10 52h89M53 8v86M14 78L94 25" strokeDasharray="2 3" />
          </g>
          <ellipse cx="53" cy="52" rx="43" ry="16" transform="rotate(-30 53 52)" />
          <ellipse cx="53" cy="52" rx="21" ry="37" transform="rotate(-36 53 52)" />
          <path d="M19 61l26-38 38 44-64-6 60-39 4 45M45 23l34-1" opacity=".7" strokeWidth=".86" />
          {[
            [19, 61, 3],
            [45, 23, 3.4],
            [83, 67, 3.5],
            [79, 22, 2.8],
            [53, 52, 4.8],
            [37, 79, 2],
          ].map(([cx, cy, r]) => (
            <circle key={cx} cx={cx} cy={cy} r={r} className="paper-face" />
          ))}
          <circle cx="53" cy="52" r="1.7" fill="currentColor" />
        </g>
      )}
      {index === 2 && (
        <g>
          <g strokeWidth=".8" opacity=".52">
            <path d="M13 78H101M52 8V93M16 42h77M22 15l62 69M16 78l76-46" strokeDasharray="2 3" />
            <ellipse cx="53" cy="76" rx="39" ry="11" />
            <path d="M12 63a45 45 0 0 1 86 5M21 76V35h66v41" strokeDasharray="1 3" />
          </g>
          <g className="paper-face">
            <path d="M49.5 16V8h6v8M47 23L25 68l-1 10 6-7 22-43M58 22l23 44 .5 10-5.5-7L53 28" />
            <path d="M46 24v-5l4-4h6l3 4v5l-6 8Z" />
            <circle cx="52.5" cy="22" r="3" />
          </g>
          <path d="M29 38a37 37 0 0 0 47 0M30 40a37 37 0 0 0 45 0M50 44h5v6h-5zM26 68l4 2M76 68l4-2" />
        </g>
      )}
      {index === 3 && (
        <g>
          <path d="M18 17v62h83M14 21l4-5 4 5M97 75l5 4-5 4" />
          <g strokeWidth=".77" opacity=".43">
            {[0, 1, 2, 3].map((n) => (
              <path
                key={n}
                d={'M' + (35 + n * 17) + ' 16v69M13 ' + (25 + n * 13) + 'h84'}
                strokeDasharray="1.8 3"
              />
            ))}
          </g>
          <path d="M20 72C37 71 42 61 48 49S59 48 65 48 81 38 93 18" strokeWidth="1.5" />
          {[
            [25, 71],
            [36, 66],
            [48, 49],
            [64, 48],
            [77, 40],
            [92, 20],
          ].map(([cx, cy]) => (
            <g key={cx}>
              <path d={'M' + cx + ' ' + (cy + 4) + 'V78'} opacity=".7" />
              <circle className="paper-face" cx={cx} cy={cy} r="2.5" />
            </g>
          ))}
          <path d="M22 65L95 25M22 78L95 36" strokeDasharray="3 3" opacity=".68" />
        </g>
      )}
    </svg>
  )
}
export function CaseShelf() {
  return (
    <section aria-labelledby="case-shelf">
      <div className="collection-title">
        <h2 id="case-shelf">改稿案例</h2>
        <Link to="cases">
          全部案例 <ArrowRight size={16} />
        </Link>
      </div>
      <nav className="rs-topics" aria-label="按写作任务查找">
        {tasks.map((t, i) => (
          <Link className="topic-link" key={t.label} to={'case/' + i}>
            <div>
              <h3>{t.label}</h3>
              <p>{topicNotes[i]}</p>
            </div>
            <Plate index={i} />
          </Link>
        ))}
      </nav>
    </section>
  )
}

export function CaseIndex() {
  return (
    <>
      <Banner
        title="改稿案例"
        intro="围绕员工建言这一研究问题，对照原稿和修订稿，点开关键句查看修改理由。"
        art="none"
      />
      <div className="case-index">
        {tasks.map((t, i) => (
          <Link className="case-line" key={t.label} to={'case/' + i}>
            <Plate index={i} />
            <div className="case-identity">
              <span className="case-type">{t.label}</span>
              <h2>{t.article}</h2>
              <p>{t.problem}</p>
            </div>
            <div className="case-fragment">
              <span className="eyebrow">原稿节选</span>
              <p>{t.draft}</p>
            </div>
            <span className="read-link">
              对照阅读 <ChevronRight size={16} />
            </span>
          </Link>
        ))}
      </div>
      <p className="note">案例为虚构的教学材料。写自己的论文时，请对照原始文献与研究数据核实结论。</p>
    </>
  )
}
