# 研页部署与站长手册

## 公开站

1. 在干净的工作目录安装依赖，执行 `npm ci`、`npm test` 和 `npm run build:static`。该构建不会连接工作区。
2. 准备启用工作区时，在本地忽略文件 `.env.production.local` 中配置 `VITE_FOLIO_API` 为已核实的 HTTPS 工作区域名，只填源地址。用 `VITE_FOLIO_REV=$(git rev-parse HEAD) npm run build` 构建。页脚源码链接会指向这一版。
3. 在 GitHub Pages 设置中选择 `gh-pages` 分支根目录，以正常提交发布 `dist/` 的内容，包括 `.nojekyll`。不要将工作目录或数据库推到发布分支。发布前可用 `npm run preview` 预览。
4. 验证仓库子路径、刷新项目链接、资源预览、作者链接、下载和小屏菜单。网络异常时用公开资料版；经常变化或需要撤回的社区文件不写入静态历史。

### 同站下载

原项目作者在研页发布的版本可以使用同站下载，减少访问 GitHub 文件域名时的等待。只需在构建命令前将 `FOLIO_RELEASE_ARCHIVE` 设为已授权的 LD Skill 原版 ZIP 路径。构建会先验证整包 SHA-256，再从中读取两个模板和两张预览图，逐份核对 `src/release.ts` 中的校验值。任意一项不符会停止构建。浏览器也会核对模板与预览图。更新时要同步检查固定提交、安装说明、权限和文件清单。

普通部署默认只链接原项目，无须下载或复制任何文件。获得相应许可后才可发布副本。网站源码的 AGPL-3.0 许可不改变 LD Skill、模板或图片的使用条件。不要把私人投稿、待审附件或未经许可的第三方制品放进静态站。

## 工作区

使用免费配额前先核实当前额度。下列命令会创建实际云端资源，只在自己的 Cloudflare 账户里执行一次。原站已有资源时应复用其绑定。

```sh
npx wrangler login
npx wrangler whoami
npx wrangler d1 create yanye-folio
npx wrangler kv namespace create FOLIO_FILES
```

准备只在本地使用的环境变量。通过终端安全方式提供值，不在 Issues、聊天或源码中填写凭据。

| 环境项 | 用途 |
| --- | --- |
| DB_ID、KV_ID | 新建或现有的数据库与存储空间标识 |
| SITE_ORIGIN | 只填 Worker 的 HTTPS 源地址 |
| PAGES_ORIGIN | 公开站点的源，例如 https://example.github.io 不含项目路径 |
| OWNER_GITHUB_ID | 站长本人 GitHub 账户的数字 ID，不能使用用户名 |
| POSTING_ENABLED、UPLOADS_ENABLED | 分别控制发布及附件。默认为 false，开放时设为 true |

```sh
node scripts/production.mjs
npx wrangler d1 migrations apply DB --remote -c wrangler.production.json
npx wrangler deploy --dry-run -c wrangler.production.json
npx wrangler deploy --keep-vars -c wrangler.production.json
```

配置文件 `wrangler.production.json` 仅在本地生成。生产部署不要使用含本地测试账户的 `.dev.vars`。如需改 Worker 名称，在生成生产配置前同步修改 `wrangler.jsonc`。

### 登录设置

- 使用 `npx wrangler secret put BETTER_AUTH_SECRET -c wrangler.production.json` 设置高熵随机值，至少 32 字符。后续登录维护时保留相同的值。
- 为站点注册 GitHub App，主页指向 Pages，登录回调指向 `SITE_ORIGIN/api/auth/callback/github`，只读已验证邮箱，不申请代码写入或 Webhook。配置 `GITHUB_CLIENT_ID` 和 `GITHUB_CLIENT_SECRET` 两个 Worker Secret。也可以通过下方的本机注册工具一次完成这两项配置。
- 在 Brevo 验证发件人并确认有事务邮件发送资格，配置 `BREVO_SENDER` 和 `BREVO_API_KEY`。每个用户触发的一次性邮件使用 6 位验证码，5 分钟过期。发送次数、错误次数和地址有节流。没有配置的方式会被关闭。
- 在生产域名以站长本人授权并核实「管理中心」。另用普通账户验证不能访问。邮箱相同的不同登录方式不自动合并，需要在已登录的个人设置中明确绑定。
- 检查工作区的 `/api/health` 与 `/api/catalog`。前者只列开关，不能代替实际登录、邮件实收和上传验证。确认服务账户、隐私说明、数据处理、访问范围及授权符合部署条件后，再分开打开发布和附件开关，重新生成配置并部署。未完成检查时可以保留公开入口。

参考文档包括 [Cloudflare 账号邮箱验证](https://developers.cloudflare.com/fundamentals/user-profiles/verify-email-address/)、[Wrangler Secrets](https://developers.cloudflare.com/workers/configuration/secrets/)、[GitHub 应用注册](https://docs.github.com/en/apps/creating-github-apps/registering-a-github-app/registering-a-github-app) 和 [Brevo 事务邮件](https://developers.brevo.com/docs/send-a-transactional-email)。

### 在本机注册 GitHub 登录

在生产 Worker 已部署、`BETTER_AUTH_SECRET` 已设置且尚未绑定 GitHub 时运行。命令中的网址改为站点真实首页，保留最后的斜杠。

```sh
npm run setup:github -- https://example.github.io/yanye-folio/ --open
```

1. 该命令在本机开启一次性注册页面。GitHub 会显示应用名称和权限。在 GitHub 本人页面核对站长账号，只读邮箱，无仓库写入，确认无误后点击创建。名称已被占用时可在 GitHub 页面改名。
2. 浏览器会自动返回本机。工具核对回调来源、状态、浏览器会话、数字账号和权限，仅将客户端 ID 与密钥经 Wrangler 标准输入写入工作区。不会把应用私钥写入项目。临时页面 45 分钟后关闭，勿转发链接。
3. 若 GitHub 已经创建应用但配置未完成，先去开发者设置核对现有应用。必要时重新生成客户端密钥，用 `wrangler secret put` 逐项配置。请勿多次重复创建应用。
4. 正式开放前，以站长和普通账号分别测试「登录后返回原页」「取消授权」「退出后重新进入」和「访问管理中心」。

相关步骤可查阅 [GitHub App 注册清单](https://docs.github.com/en/apps/sharing-github-apps/registering-a-github-app-from-a-manifest)。

## 日常操作

| 想做的事 | 进入位置和核对点 |
| --- | --- |
| 提交项目 | 我的研页 → 创作者中心。先保存草稿。GitHub 导入会显示 Release 说明、附件和固定版本，确认后带入草稿。 |
| 更新介绍与发公告 | 项目介绍仅修改文字。站点公告在管理中心发布，项目公告由相应作者维护。 |
| 处理新版 | 项目审核中并列核对来源、许可、指令、安装位置、网络权限和下载包。检查通过后填写意见并确认。退回后旧版继续有效。 |
| 处理私稿 | 私人收件中查看和回复。公开资源只能在资源审核中发布，逐件检查元数据、修订记录和授权。 |
| 处理举报 | 举报与下架 → 核查原条目 → 保留或下架。下架后的公开下载应立即拒绝访问。 |
| 更新路线图 | 在许愿帖里选择处理阶段。选择已发布时必须关联同一项目的发布记录。 |
| 恢复旧项目 | 版本与回退 → 比较目标版本 → 验证文件和安装行为 → 填写原因 → 确认恢复。 |
| 核实操作 | 查看操作记录、项目详情、更新记录和无痕窗口中的真实下载结果。 |

## 限额与恢复

- 在 Cloudflare 管理台查看 Workers 请求与错误、D1 读写与容量、KV 读写和存储。另查邮件配额。附件使用 25 MB 单份、50 MB 单次、最多 8 份的站内限制，纯文本单份 4 MB。接近免费额度时优先关闭新增附件，再关闭发布。外部服务限额以 [KV 官方说明](https://developers.cloudflare.com/kv/platform/limits/) 和 [Workers 官方说明](https://developers.cloudflare.com/workers/platform/limits/) 为准。
- 做数据库迁移前，用 [D1 导出或恢复功能](https://developers.cloudflare.com/d1/best-practices/import-export-data/) 生成受保护的恢复点。备份含个人资料，禁止进入公开仓库。私稿原件不做永久备份。已授权的公共制品可单独保留带校验值的受控副本。
- 故障时先关闭写入。公开站回退时将稳定版本的完整静态目录作为新提交发布，不强推。工作区可从已知源码版本重新构建并保留现有 Secret。数据库变更单独评估。恢复前核对当前撤回、下架和到期清单，不能把失效附件、旧会话和验证码重新开放。隔离复测后再开启写入。
- 站内收件、项目和更新均有分页前的读取上限。当前版本适合小型社区。扩大规模前增加游标分页、专用文件安全扫描和独立审计保留策略。
