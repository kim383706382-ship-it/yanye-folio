import { RowLink, Empty } from './ui'
import { dateText } from './library'
import { MessageSquareText } from 'lucide-react'
import type { Post } from './core'
export function postsToRows(items: Post[], empty = '暂无公开帖子') {
  return items.length ? (
    items.map((p) => (
      <RowLink
        icon={<MessageSquareText size={21} />}
        title={p.subject}
        sub={p.category + ' · ' + p.author + ' · ' + dateText(p.time)}
        to={'thread/' + p.id}
        meta={p.replies + ' 条回复'}
        key={p.id}
      />
    ))
  ) : (
    <Empty title={empty} />
  )
}
