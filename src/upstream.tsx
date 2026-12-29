import { useEffect, useState } from 'react'
import { Download } from 'lucide-react'
import { fileHashes, releaseFile } from './release'
import { author, ldRef, ldRaw, ldZip } from './library'
import { Alert, Button, External } from './ui'
import { useWork } from './core'

const sourceApi = 'https://api.github.com/repos/' + author + '/ld_skill/contents/'
const sourceHeaders = { Accept: 'application/vnd.github.raw+json' }
const cached = new Map<string, Promise<Blob>>()
async function original(href: string) {
  if (!href.startsWith(ldRaw + '/')) throw Error('无法核对模板来源。')
  const file = href.slice(ldRaw.length + 1)
  const api = sourceApi + file + '?ref=' + ldRef
  if (!Object.hasOwn(fileHashes, file)) throw Error('这个版本的文件还没有通过校验。')
  const mirrors = import.meta.env.VITE_FOLIO_DIRECT === 'yes' ? [releaseFile(file)] : []
  const image = href.endsWith('.png')
  for (const url of [...mirrors, api, href]) {
    try {
      const r = await fetch(url, {
        headers: url === api ? sourceHeaders : {},
        signal: AbortSignal.timeout(mirrors.includes(url) ? 18000 : 6500),
        credentials: 'omit',
        redirect: 'error',
        referrerPolicy: 'no-referrer',
      })
      if (!r.ok) continue
      const data = await r.arrayBuffer()
      if (data.byteLength > 3_000_000) continue
      const sha = new Uint8Array(await crypto.subtle.digest('SHA-256', data))
      const actual = Array.from(sha, (x) => x.toString(16).padStart(2, '0')).join('')
      if (actual !== fileHashes[file]) continue
      const signature = image ? [137, 80, 78, 71, 13, 10, 26, 10] : [80, 75, 3, 4]
      const head = new Uint8Array(data)
      if (!signature.every((byte, i) => head[i] === byte)) continue
      const mime = image
        ? 'image/png'
        : href.endsWith('.xlsx')
          ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
          : 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
      return new Blob([data], { type: mime })
    } catch {
      /* Try the remaining verified sources. */
    }
  }
  throw Error('暂时无法取得通过校验的模板。可从同一版完整安装包中取得模板。')
}
function load(href: string) {
  let entry = cached.get(href)
  if (!entry) {
    entry = original(href).catch((e) => {
      cached.delete(href)
      throw e
    })
    cached.set(href, entry)
  }
  return entry
}
export function TemplateCover({
  url,
  alt,
  className,
  onFail,
}: {
  url: string
  alt: string
  className?: string
  onFail?: () => void
}) {
  const [src, set] = useState('')
  useEffect(() => {
    let alive = true,
      object = ''
    load(url)
      .then((blob) => {
        if (alive) {
          object = URL.createObjectURL(blob)
          set(object)
        }
      })
      .catch(() => {
        if (alive) onFail?.()
      })
    return () => {
      alive = false
      if (object) URL.revokeObjectURL(object)
    }
  }, [url])
  return src ? <img className={className} src={src} alt={alt} onError={onFail} /> : null
}
export function TemplateDownload({ url, label }: { url: string; label: string }) {
  const { busy, run, error } = useWork()
  const get = async () => {
    const file = await load(url)
    const a = document.createElement('a'),
      object = URL.createObjectURL(file)
    a.href = object
    a.download = url.split('/').at(-1)!
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(object), 5000)
  }
  return (
    <>
      <Button className="primary" busy={busy} onClick={() => void run(get)}>
        <Download size={17} />
        {busy ? '正在取得模板…' : label}
      </Button>
      {error && (
        <>
          <Alert text={error} />
          <External className="btn" href={ldZip}>
            下载完整 ZIP
          </External>
          <External href={url}>原始文件链接</External>
          <p className="note">
            解压后在 skills/ld-skill/assets/literature-review 中查找 Excel 和 PPT 文件。
          </p>
        </>
      )}
    </>
  )
}
