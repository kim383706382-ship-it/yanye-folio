// Visitors may keep a local list of public resource identifiers, never submissions or files.
export type BookmarkEntry = { target: string; kind: 'save' | 'follow' }
const storage = 'folio:public-list:v1'
const valid = ({ target, kind }: BookmarkEntry) =>
  typeof target === 'string' &&
  target.length <= 135 &&
  ((kind === 'save' && /^(case|thread|resource|skill)\/[\w-]+$/.test(target)) ||
    (kind === 'follow' && /^[\w-]+$/.test(target)))
export function readingList(): BookmarkEntry[] {
  try {
    const items = JSON.parse(localStorage.getItem(storage) || '[]')
    return Array.isArray(items) ? items.filter((x) => x && valid(x)).slice(0, 250) : []
  } catch {
    return []
  }
}
export function markPublic(entry: BookmarkEntry, add: boolean) {
  if (!valid(entry)) throw Error('此内容暂不支持本机收藏。')
  const list = readingList().filter((x) => x.kind !== entry.kind || x.target !== entry.target)
  if (add) list.unshift(entry)
  if (list.length > 250) throw Error('本机收藏最多保留 250 项。请先移除不需要的条目。')
  try {
    localStorage.setItem(storage, JSON.stringify(list))
  } catch {
    throw Error('浏览器阻止了本地保存。请检查存储设置。')
  }
  return list
}
