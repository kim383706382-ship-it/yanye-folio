import { unzipSync } from 'fflate'
import { assert, Failure, line } from './base.ts'
export const FILE_MAX = 25_000_000,
  TOTAL_MAX = 50_000_000
export const MONTH_MS = 30 * 24 * 3600 * 1000
export const types: Record<string, string> = {
  pdf: 'PDF',
  docx: 'Word',
  pptx: 'PowerPoint',
  xlsx: 'Excel',
  jpg: 'JPEG',
  jpeg: 'JPEG',
  png: 'PNG',
  webp: 'WebP',
  zip: 'ZIP',
  txt: 'TXT',
  md: 'Markdown',
  csv: 'CSV',
}
export function safeName(s: unknown) {
  const name = line(s, 130)
  assert(
    !/[/\\:*?"<>|\u0000-\u001f\u007f\u200b-\u200f]/.test(name) &&
      !name.startsWith('.') &&
      name.includes('.') &&
      !name.endsWith('.'),
    '请使用常规文件名。',
  )
  const ext = name.split('.').pop()!.toLowerCase()
  assert(Object.hasOwn(types, ext), '不支持此文件类型。')
  return { ext, name: name.normalize('NFC') }
}
const decoder = new TextDecoder()
function zipEntries(bytes: Uint8Array, ext: string, purpose: string) {
  const names = new Set<string>()
  let total = 0,
    hasSkill = false
  try {
    unzipSync(bytes, {
      filter: (file) => {
        const name = file.name.toLowerCase(),
          parts = name.split('/')
        assert(
          file.name.length <= 320 &&
            parts.length <= 16 &&
            !parts.some((x) => x === '.' || x === '..') &&
            !/^[\\/]|:|\\|[\u0000-\u001f]/.test(name),
          '压缩包包含异常路径。',
        )
        assert(
          !/\.(?:exe|dll|jar|com|app|dmg|vbs|msi|hta|ps1|scr|cmd|bat|lnk|apk|docm|xlsm|pptm|7z|rar|zip|tar|gz|html?|svg|js|mjs|cjs|sh|php)$/i.test(
            name,
          ) &&
            !name.includes('vbaproject') &&
            !name.includes('/activex/') &&
            !name.includes('/embeddings/'),
          '压缩包中不能有宏、嵌套压缩包或可执行内容。',
        )
        assert(
          !names.has(name) && names.size < 1024 && [0, 8].includes(file.compression),
          '压缩包结构不受支持。',
        )
        total += file.originalSize
        assert(
          total <= 120_000_000 &&
            file.originalSize <= 65_000_000 &&
            file.originalSize <= Math.max(1_000_000, file.size * 120),
          '压缩包展开后过大。',
        )
        if (parts.at(-1) === 'skill.md' && file.originalSize > 0) hasSkill = true
        names.add(name)
        return false
      },
    })
  } catch (x) {
    if (x instanceof Failure) throw x
    throw new Failure('压缩包结构无法识别。')
  }
  assert(names.size > 0 && total > 0, '请勿上传空压缩包。')
  if (purpose === 'package') assert(ext === 'zip' && hasSkill, '安装包需要包含 SKILL.md 文件。')
  if (ext !== 'zip') {
    const root = { docx: 'word/document.xml', xlsx: 'xl/workbook.xml', pptx: 'ppt/presentation.xml' }[ext]
    assert(
      root && names.has(root) && names.has('[content_types].xml') && names.has('_rels/.rels'),
      'Office 文件内容与扩展名不符。',
    )
  }
}
export function inspectFile(name: unknown, bytes: Uint8Array, purpose = 'mail') {
  const checked = safeName(name),
    ext = checked.ext,
    n = bytes.length
  assert(n > 0 && n <= FILE_MAX, '单个附件须大于 0 且不超过 25 MB。', 413)
  assert(purpose === 'mail' || (purpose === 'package' && ext === 'zip'), '安装包请上传 ZIP 文件。')
  const starts = (...s: number[]) => s.every((v, i) => bytes[i] === v)
  const head = decoder.decode(bytes.subarray(0, 16)),
    tail = decoder.decode(bytes.subarray(Math.max(0, n - 2048)))
  let valid = false
  if (ext === 'pdf') valid = head.startsWith('%PDF-') && tail.includes('%%EOF')
  else if (ext === 'png')
    valid = starts(137, 80, 78, 71, 13, 10, 26, 10) && head.includes('IHDR') && tail.includes('IEND')
  else if (ext === 'jpg' || ext === 'jpeg')
    valid = starts(255, 216, 255) && bytes[n - 2] === 255 && bytes[n - 1] === 217
  else if (ext === 'webp') valid = head.startsWith('RIFF') && head.slice(8, 12) === 'WEBP'
  else if (['txt', 'md', 'csv'].includes(ext)) {
    assert(n <= 4_000_000, '纯文本文件请控制在 4 MB 以内。', 413)
    try {
      const data = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
      valid = !data.includes('\x00') && !/^\s*<(?:!doctype|html|script|svg)\b/i.test(data)
    } catch {
      valid = false
    }
  } else if (starts(80, 75, 3, 4)) {
    zipEntries(bytes, ext, purpose)
    valid = true
  }
  assert(valid, '文件内容与扩展名不符，或格式不受支持。')
  return { name: checked.name, type: types[ext], size: n }
}
