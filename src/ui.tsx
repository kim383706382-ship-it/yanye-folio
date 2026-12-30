import { markPublic, readingList } from './reading-list'
import { useEffect, useRef, useState, type ReactNode, type ComponentProps } from 'react'
import {
  ArrowUpRight,
  Bookmark,
  Check,
  Copy as CopyIcon,
  Download,
  LoaderCircle,
  Plus,
  Search,
  X,
  Feather,
  BookOpen,
  ChevronRight,
  UserPlus,
  Star,
} from 'lucide-react'
import { apiRoot, request, useApp, useWork, routeLink } from './core'
import { urlOK, ldZip } from './library'
import { releaseDir, archiveName } from './release'
export function Brand() {
  return (
    <Link className="brand" to="" aria-label="研页 Folio 首页">
      <svg
        viewBox="0 0 42 36"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M3 9c7-1 13 1.5 18 6 3-5 9-10 17-11v19.3c-6.8 1.2-12 3.3-17 8C15.7 27 10 25 3 25z" />
        <path d="M3 13.8c7.4 0 12.4 1.7 18 6 5-5.3 10.6-8.7 17-10.5M3 19.1c7.2 0 12.6 2.3 18 6 4.5-4.3 10-7.7 17-9.4M21 15v16.2" />
      </svg>
      <b>研页</b>
      <em>Folio</em>
    </Link>
  )
}
export function Link({ to, children, className = '', ...rest }: { to: string } & ComponentProps<'a'>) {
  return (
    <a
      className={className}
      href={routeLink(to)}
      {...rest}
      onClick={(event) => {
        rest.onClick?.(event)
        if (
          event.defaultPrevented ||
          event.button !== 0 ||
          event.metaKey ||
          event.ctrlKey ||
          event.altKey ||
          event.shiftKey ||
          event.currentTarget.href !== location.href
        )
          return
        // Hash navigation has no native target on an already-open chapter.
        event.preventDefault()
        window.scrollTo({ top: 0, behavior: 'instant' })
        document.getElementById('main')?.focus({ preventScroll: true })
      }}
    >
      {children}
    </a>
  )
}
export function External({ href, children, className = 'text-link', ...props }: ComponentProps<'a'>) {
  const url = urlOK(href || '')
  return url ? (
    <a href={url} rel="noopener noreferrer" target="_blank" className={className} {...props}>
      {children}
    </a>
  ) : null
}
export function Button({
  className = '',
  busy = false,
  children,
  disabled,
  ...props
}: ComponentProps<'button'> & { busy?: boolean }) {
  return (
    <button type="button" className={'btn ' + className} disabled={disabled || busy} {...props}>
      {busy ? <LoaderCircle size={16} className="spin" /> : null}
      {children}
    </button>
  )
}
export function Back({
  title,
  href = '',
  name = '首页',
}: {
  title: string
  href?: string
  name?: string
}) {
  return (
    <nav className="crumb" aria-label="当前位置">
      <Link to={href}>{name}</Link>
      <ChevronRight size={14} />
      <span>{title}</span>
    </nav>
  )
}
export function Banner({
  title,
  intro,
  kicker,
  actions,
  art = 'sheets',
}: {
  title: string
  intro?: ReactNode
  kicker?: string
  actions?: ReactNode
  art?: 'sheets' | 'book' | 'dialog' | 'library' | 'road' | 'none'
}) {
  return (
    <div className="banner">
      <div>
        {kicker && <span className="eyebrow">{kicker}</span>}
        <h1>{title}</h1>
        {intro && <p>{intro}</p>}
      </div>
      {actions ? <div className="actions">{actions}</div> : art !== 'none' && <Artwork type={art} />}
    </div>
  )
}
export function Artwork({ type = 'sheets' }: { type?: string }) {
  return (
    <svg
      className="art"
      viewBox="0 0 248 139"
      fill="none"
      aria-hidden="true"
      stroke="currentColor"
      strokeWidth="1.15"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <g opacity=".38">
        {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
          <path
            key={i}
            d={
              'M 0 ' +
              (105 + i * 2) +
              ' C 54 ' +
              (84 - i * 4) +
              ', 151 ' +
              (168 - i * 4) +
              ', 248 ' +
              (68 + i * 4)
            }
            strokeWidth=".55"
          />
        ))}
      </g>
      {type === 'book' ? (
        <g transform="translate(16,4)">
          <path
            fill="var(--surface)"
            d="M25 32Q65 20 106 50Q159 21 195 29L195 102Q150 93 106 123Q69 99 25 105Z"
          />
          {[0, 1, 2].map((i) => (
            <path
              key={i}
              d={
                'M' +
                (25 - 3 * i) +
                ' ' +
                (105 + i * 3) +
                ' Q69 ' +
                (99 + i * 3) +
                ' 106 ' +
                (123 + i * 2) +
                ' Q150 ' +
                (93 + i * 3) +
                ' ' +
                (195 + 3 * i) +
                ' ' +
                (102 + i * 3)
              }
            />
          ))}
          <path d="M106 50V123M115 47V86L124 79L132 82V39" />
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <g key={i} transform={'translate(0,' + i * 8 + ')'} opacity=".6">
              <path d="M39 48Q72 46 96 63M141 53Q155 47 181 45" />
            </g>
          ))}
        </g>
      ) : type === 'dialog' ? (
        <g transform="translate(32 11)">
          <path
            d="M6 9H129Q137 9 137 17V71Q137 79 129 79H47L20 97L24 79H6Q-1 79 -1 71V17Q-1 9 6 9Z"
            fill="var(--surface)"
          />
          <path d="M20 28H102M20 40H113M20 52H57" />
          <path
            d="M80 56H181Q187 56 187 62V101Q187 107 181 107H159L162 119L142 107H80Q74 107 74 101V62Q74 56 80 56Z"
            fill="var(--surface2)"
          />
          <path d="M98 75H167M98 87H141" />
        </g>
      ) : type === 'road' ? (
        <g>
          <path d="M15 70Q68 10 109 51T226 24" strokeDasharray="3 5" />
          {[
            [15, 70],
            [65, 36],
            [109, 51],
            [167, 71],
            [226, 24],
          ].map(([x, y], i) => (
            <circle
              key={i}
              cx={x}
              cy={y}
              r={i === 2 ? 7 : 4}
              fill={i === 2 ? 'currentColor' : 'var(--surface)'}
            />
          ))}
        </g>
      ) : type === 'library' ? (
        <g transform="translate(50 17)">
          <path d="M-18 99H173" />
          {[0, 1, 2, 3, 4].map((i) => (
            <g key={i} transform={'translate(' + i * 24 + ',99) rotate(' + (i === 4 ? 20 : 0) + ')'}>
              <rect
                x="0"
                y={-(92 - (i % 3) * 10)}
                width={i % 2 ? 21 : 17}
                height={92 - (i % 3) * 10}
                fill="var(--surface)"
              />
              <path d="M4 -65H13M4 -61H13M4 -15H13M4 -10H13" />
            </g>
          ))}
        </g>
      ) : (
        <g>
          <g transform="translate(50 29) rotate(-11)">
            <rect width="93" height="102" fill="var(--surface)" />
            <path d="M13 20H58M13 34H76M13 44H71M13 54H80M13 64H57M13 74H77M13 84H47" />
          </g>
          <g transform="translate(111 8) rotate(8)">
            <path d="M0 0H80L98 18V114H0Z" fill="var(--surface2)" />
            <path d="M80 0V18H98M13 18H42M13 29H65M13 42H84M13 53H84M13 65H84M13 77H84M13 89H84M33 42V89M62 42V89" />
            <path d="M13 42H84V53H13Z" fill="currentColor" opacity=".14" />
          </g>
        </g>
      )}
    </svg>
  )
}
export function Section({
  title,
  children,
  action,
  sub,
}: {
  title: string
  children?: ReactNode
  action?: ReactNode
  sub?: ReactNode
}) {
  return (
    <section className="section">
      <div className="section-head">
        <h2>{title}</h2>
        {action}
      </div>
      {sub && <p className="intro">{sub}</p>}
      {children}
    </section>
  )
}
export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <Feather size={25} />
      <strong>{title}</strong>
      {children && <div>{children}</div>}
    </div>
  )
}
export function Alert({ text }: { text?: string }) {
  return text ? (
    <p className="error" role="alert">
      {text}
    </p>
  ) : null
}
export function Copy({
  text,
  label = '复制指令',
  simple = false,
}: {
  text: string
  label?: string
  simple?: boolean
}) {
  const [done, setDone] = useState(false),
    [manual, setManual] = useState(false)
  useEffect(() => {
    if (done) {
      const t = setTimeout(() => setDone(false), 2000)
      return () => clearTimeout(t)
    }
  }, [done])
  return (
    <>
      <Button
        className={simple ? 'quiet' : ''}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text)
            setDone(true)
          } catch {
            setManual(true)
          }
        }}
      >
        {done ? <Check size={16} /> : <CopyIcon size={16} />}
        {done ? '已复制' : label}
      </Button>
      {manual && (
        <Dialog title="选择并复制" onClose={() => setManual(false)}>
          <textarea autoFocus readOnly rows={5} value={text} onFocus={(e) => e.target.select()} />
        </Dialog>
      )}
    </>
  )
}
export function Save({
  kind = 'save',
  target,
  label,
}: {
  kind?: 'save' | 'follow'
  target: string
  label?: string
}) {
  const { user, requireUser, refresh, toast, status, catalog } = useApp(),
    { run, busy, error } = useWork()
  const guest =
    !user &&
    (status === 'static' || status === 'error' || (status === 'ready' && !catalog.access.posting))
  const [local, show] = useState(readingList)
  const saved = (guest ? local : user?.marks)?.some((m) => m.kind === kind && m.target === target)
  const title = guest && kind === 'follow' ? '收藏作者' : label || (kind === 'save' ? '收藏' : '关注'),
    Icon = kind === 'save' ? Bookmark : UserPlus
  return (
    <>
      <Button
        className={saved ? 'selected' : ''}
        aria-pressed={!!saved}
        busy={busy}
        onClick={() => {
          if (guest) {
            void run(async () => {
              show(markPublic({ target, kind }, !saved))
              toast(saved ? '已从本机书架移除。' : '已加入本机书架。')
            })
            return
          }
          if (!requireUser()) return
          void run(async () => {
            await request('/marks', { target, kind, enabled: !saved })
            await refresh()
            toast(saved ? '已取消' + title : '已' + title)
          })
        }}
      >
        <Icon size={16} />
        {saved ? '已' : ''}
        {title}
      </Button>
      <Alert text={error} />
    </>
  )
}
export function Tabs({
  names,
  value,
  onSelect,
  label = '筛选',
}: {
  names: string[]
  value: string
  onSelect: (s: string) => void
  label?: string
}) {
  return (
    <div className="tabs" role="group" aria-label={label}>
      {names.map((x) => (
        <button type="button" key={x} aria-pressed={value === x} onClick={() => onSelect(x)}>
          {x}
        </button>
      ))}
    </div>
  )
}
export function Query({
  value,
  onChange,
  placeholder = '搜索',
  label,
}: {
  value: string
  onChange: (s: string) => void
  placeholder?: string
  label?: string
}) {
  return (
    <div className="query">
      <Search size={17} />
      <input
        type="search"
        aria-label={label || placeholder}
        placeholder={placeholder}
        maxLength={96}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  )
}
export function Dialog({
  title,
  children,
  onClose,
  wide = false,
}: {
  title: string
  children: ReactNode
  onClose: () => void
  wide?: boolean
}) {
  const r = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = r.current!
    d.showModal()
    const before = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      d.close()
      document.body.style.overflow = before
    }
  }, [])
  return (
    <dialog
      aria-label={title}
      className={wide ? 'wide' : ''}
      ref={r}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => {
        if (e.target === r.current) {
          const box = e.currentTarget.getBoundingClientRect()
          if (
            e.clientX < box.left ||
            e.clientX > box.right ||
            e.clientY < box.top ||
            e.clientY > box.bottom
          )
            onClose()
        }
      }}
    >
      <div className="dialog-title">
        <h2>{title}</h2>
        <button className="icon" onClick={onClose} aria-label="关闭" type="button">
          <X size={22} />
        </button>
      </div>
      {children}
    </dialog>
  )
}
export function RowLink({
  title,
  sub,
  to,
  meta,
  icon,
}: {
  title: string
  sub?: string
  to: string
  meta?: string
  icon?: ReactNode
}) {
  return (
    <Link to={to} className="row-link">
      {icon || <BookOpen size={20} />}
      <div>
        <strong>{title}</strong>
        {sub && <small>{sub}</small>}
      </div>
      {meta && <span className="meta">{meta}</span>}
      <ChevronRight size={17} />
    </Link>
  )
}
export function DownloadLink({
  href,
  label,
  primary,
}: {
  href: string
  label: string
  primary?: boolean
}) {
  const cls = 'btn ' + (primary ? 'primary' : '')
  const inner = (
    <>
      <Download size={17} />
      {label}
    </>
  )
  if (href === ldZip && import.meta.env.VITE_FOLIO_DIRECT === 'yes')
    return (
      <a className={cls} href={releaseDir + archiveName} download={archiveName}>
        {inner}
      </a>
    )
  if (href.startsWith(apiRoot + '/api/public/') || href.startsWith('/api/'))
    return (
      <a href={href} className={cls} download>
        {inner}
      </a>
    )
  return (
    <External className={cls} href={href}>
      {inner}
    </External>
  )
}
export function SourceLink({ href, label = '原始项目' }: { href: string; label?: string }) {
  return (
    <External href={href}>
      {label}
      <ArrowUpRight size={15} />
    </External>
  )
}
export function Pending() {
  return (
    <div role="status" className="busy">
      <LoaderCircle size={20} className="spin" />
      载入中…
    </div>
  )
}
export function CheckField({
  checked,
  onChange,
  children,
  required = false,
  disabled = false,
}: {
  checked: boolean
  onChange: (value: boolean) => void
  children: ReactNode
  required?: boolean
  disabled?: boolean
}) {
  return (
    <label className="check">
      <input
        required={required}
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.currentTarget.checked)}
        disabled={disabled}
      />
      <span>{children}</span>
    </label>
  )
}
