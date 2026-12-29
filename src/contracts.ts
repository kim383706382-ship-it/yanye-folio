export const privacyVersion = '2026-12-v2'
// Allow one HTTPS Logto Cloud tenant, without paths, credentials, ports or custom redirects.
export const emailHost = /^https:\/\/[a-z0-9][a-z0-9-]{0,61}[a-z0-9]\.logto\.app$/
export const stages = ['待讨论', '计划中', '进行中', '已发布', '暂缓']
export const licenses = ['CC BY 4.0', 'CC BY-SA 4.0', 'CC0 1.0', '仅允许在研页下载和个人学习']
export const formats = '.docx,.xlsx,.pptx,.pdf,.png,.jpg,.jpeg,.webp,.zip,.txt,.csv,.md'
export const maxBytes = 25_000_000
export const totalBytes = 50_000_000
export const cleanSlug = /^[a-z][a-z0-9-]{2,53}$/
export const pinned =
  /^https:\/\/codeload\.github\.com\/([a-z\d_.-]+)\/([a-z\d_.-]+)\/zip\/([a-f\d]{40})$/i
export const revisable = ['subtitle', 'summary'] as const
export const sensitive = [
  'name',
  'version',
  'license',
  'topics',
  'source',
  'instructions',
  'download',
  'file',
  'use',
  'caseText',
  'prompt',
] as const
export const actionsInProse =
  /https?:|www\.|[\x60]|\b(curl|wget|pip|npm|bash|powershell|sudo|node|python|git clone)\b/i
export const kindLabels: Record<string, string> = {
  post: '帖子',
  reply: '回复',
  project: '项目',
  resource: '共享资源',
  news: '公告',
}
export const statusLabels: Record<string, string> = {
  private: '私人原件',
  pending: '等待审核',
  approved: '已通过',
  published: '已发布',
  returned: '已退回',
  withdrawn: '已撤回',
  expired: '原件到期',
  staged: '待提交',
  rejected: '已退回',
}
export const fieldLabels: Record<string, string> = {
  name: '项目名称',
  version: '版本',
  subtitle: '一句话用途',
  summary: '项目介绍',
  license: '许可',
  topics: '写作任务',
  source: '来源',
  instructions: '安装步骤与命令',
  download: '下载地址',
  file: '安装包',
  use: '试用方法',
  caseText: '使用示例',
  prompt: 'Skill 指令',
  notice: '发布说明',
}
