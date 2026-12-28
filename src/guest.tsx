import { useState } from 'react'
import { Bookmark, Plus } from 'lucide-react'
import { Banner, RowLink, Button, Link, Empty, Section, External, Alert } from './ui'
import { useApp, useWork } from './core'
import { readingList, markPublic } from './reading-list'
import { tasks } from './cases'
import { repo } from './library'
export default function Guest() {
  const { catalog, status, login } = useApp()
  const [list, show] = useState(readingList)
  const { run, error } = useWork()
  const offline =
    status === 'static' || status === 'error' || (status === 'ready' && !catalog.access.posting)
  return (
    <>
      <Banner
        title="我的书架"
        kicker="本机收藏"
        art="library"
        intro="把常用的工具、案例和模板留在手边。书架只在当前浏览器保存公开条目的编号，清除站点数据后会一并移除。"
        actions={
          <>
            <Link className="btn primary" to="skills">
              <Plus size={16} />
              挑选工具
            </Link>
            <Link className="btn" to="resources">
              浏览模板
            </Link>
            {!offline && (
              <Button className="quiet" onClick={() => login('me?tab=saves')}>
                查看账户收藏
              </Button>
            )}
          </>
        }
      />
      <div className="narrow">
        <Section title="保存在此设备上">
          <Alert text={error} />
          {list.length ? (
            list.map((x) => {
              const follow = x.kind === 'follow',
                [kind, id] = x.target.split('/')
              const title = follow
                ? catalog.projects.find((p) => (p.ownerId || p.owner) === x.target)?.owner
                : kind === 'case'
                  ? tasks[Number(id)]?.article
                  : kind === 'skill'
                    ? catalog.projects.find((p) => p.id === id)?.name
                    : kind === 'resource'
                      ? catalog.files.find((f) => f.id === id)?.title
                      : catalog.posts.find((p) => p.id === id)?.subject
              const tag = follow
                ? '作者'
                : kind === 'case'
                  ? '改稿案例'
                  : kind === 'thread'
                    ? '讨论'
                    : kind === 'resource'
                      ? '模板'
                      : 'Skill'
              return (
                <div className="item-actions" key={x.target + x.kind}>
                  <RowLink
                    to={follow ? 'author/' + x.target : x.target}
                    icon={<Bookmark size={16} />}
                    title={title || '暂时找不到原内容'}
                    meta={tag}
                  />
                  <Button className="quiet" onClick={() => run(async () => show(markPublic(x, false)))}>
                    移除
                  </Button>
                </div>
              )
            })
          ) : (
            <Empty title="还没有收藏">
              <p>在工具、模板或改稿案例中点击「收藏」，就可以在这里找到它。</p>
              <Link to="case/1" className="text-link">
                阅读第一篇改稿案例
              </Link>
            </Empty>
          )}
        </Section>
        {offline && (
          <Section title="参与公开讨论">
            <p>公开提问和回复使用 GitHub 账号。站内身份服务暂未开放，本机书架也不会同步到其他设备。</p>
            <div className="actions">
              <Link className="btn" to="forum">
                写作论坛
              </Link>
              <External href={repo + '/issues'}>在 GitHub 上交流</External>
            </div>
          </Section>
        )}
      </div>
    </>
  )
}
