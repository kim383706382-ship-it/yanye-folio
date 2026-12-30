<div align="center">

# 研页 <i>Folio</i>

**管理学论文写作的开源 Skill 社区**

从一段难写的论文出发，比较改稿前后，查找合适的工具和模板。

[打开研页](https://kim383706382-ship-it.github.io/yanye-folio/)　·　[改稿案例](https://kim383706382-ship-it.github.io/yanye-folio/#/cases)　·　[浏览 Skill](https://kim383706382-ship-it.github.io/yanye-folio/#/skills)　·　[下载模板](https://kim383706382-ship-it.github.io/yanye-folio/#/resources)　·　[写作论坛](https://kim383706382-ship-it.github.io/yanye-folio/#/forum)　·　[私人投稿](https://yanye-folio.yanye-community.workers.dev/#/submit)

</div>

[![研页夜读首页。打开的书与搜索框并排，下方按文献综述、假设推导、研究设计和结果解读展示改稿案例。](docs/night.jpg)](https://kim383706382-ship-it.github.io/yanye-folio/)

## 先试一个写作问题

在首页按 `/` 或点搜索框，搜索「员工建言」，打开[从领导授权到员工建言](https://kim383706382-ship-it.github.io/yanye-folio/#/case/1)。原稿从领导授权直接跳到了员工提出建议。读修订稿时，点一下高亮的句子，看看中间补了哪一步。

| 正在做的事 | 从这里开始 |
| --- | --- |
| 梳理文献 | [比较不同解释](https://kim383706382-ship-it.github.io/yanye-folio/#/case/0) · [Excel 梳理表](https://kim383706382-ship-it.github.io/yanye-folio/#/resource/excel) · [PPT 汇报模板](https://kim383706382-ship-it.github.io/yanye-folio/#/resource/ppt) |
| 推导假设 | [阅读关键句批注](https://kim383706382-ship-it.github.io/yanye-folio/#/case/1) · [复制写作指令](https://kim383706382-ship-it.github.io/yanye-folio/#/prompts) |
| 设计研究 | [区分意愿与行为](https://kim383706382-ship-it.github.io/yanye-folio/#/case/2) |
| 报告结果 | [检查结论边界](https://kim383706382-ship-it.github.io/yanye-folio/#/case/3) |
| 在本地使用 | [了解 LD Skill](https://kim383706382-ship-it.github.io/yanye-folio/#/skill/ld-skill) · [下载安装与自检](https://kim383706382-ship-it.github.io/yanye-folio/#/install) |

<details>
<summary>预览改稿案例</summary>

![案例中的原稿、修订稿和批注，使用虚构材料。](docs/case.jpg)

</details>

## 参加社区

**浏览和下载免登录。** [进入工作区](https://yanye-folio.yanye-community.workers.dev/#/login)后，可以用邮箱验证码或 GitHub 登录。使用邮箱时，首次请在验证页选择「注册」。如果已有账号，请先用原方式登录，再到[个人设置](https://yanye-folio.yanye-community.workers.dev/#/me?tab=profile)关联同邮箱的另一种方式。

| 想做什么 | 从这里开始 | 谁能看到 |
| --- | --- | --- |
| 讨论写作问题，建议新增功能 | [写作论坛](https://kim383706382-ship-it.github.io/yanye-folio/#/forum) · [更新记录](https://kim383706382-ship-it.github.io/yanye-folio/#/updates) | 公开展示昵称、正文和回复 |
| 给站长发建议、截图或模板 | [私人投稿](https://yanye-folio.yanye-community.workers.dev/#/submit) | 默认只有投稿人和站长可见。附件原件上传 30 天后过期，可提前撤回 |
| 分享自制模板 | 投稿时逐件授权并选择许可 | 站长审核通过后，仅在[资源库](https://kim383706382-ship-it.github.io/yanye-folio/#/resources)发布独立副本 |
| 上架并维护自己的 Skill | [创作者中心](https://yanye-folio.yanye-community.workers.dev/#/studio/new)支持手填或导入 GitHub Release 草稿 | 草稿仅本人可见。首次上架和重要更新需审核，普通介绍和公告可直接发布 |

公开发帖前请去除私人材料和可识别信息。[隐私与社区规则](https://kim383706382-ship-it.github.io/yanye-folio/#/privacy)列出了数据处理方式及投稿边界。

<details>
<summary>工作区连接不稳定时</summary>

可以继续在公开站查看案例、下载内置模板和固定版本安装包，或在[本机书架](https://kim383706382-ship-it.github.io/yanye-folio/#/shelf)收藏公开条目。创作页面支持将草稿保存为本地 JSON。需要公开反馈时请用 [GitHub Issues](https://github.com/kim383706382-ship-it/yanye-folio/issues)，私人稿件请等工作区恢复后再投递。

</details>

## 在本地运行

需要 Node.js 22.19 或更新版本。开发和部署使用两个入口。

```sh
npm ci
npm run build:static
npm run preview
```

纯静态版无需账户。完整工作区在本地运行以下命令，使用 Wrangler 的本地数据库和文件存储。

```sh
npm run local:setup
npm run db:local
npm run build:static
npm run worker:dev
```

另开一个终端，在同一目录运行验证。浏览器测试需要安装 Playwright Chromium，也可用 `CHROMIUM` 指向已安装的浏览器。合成验证码只在测试进程内使用。

```sh
npm test
npm run test:identity
npm run test:api
npx playwright install chromium
npm run test:browser
npm run test:resilience
```

[部署与站长手册](docs/operations.md) · [测试与发布核对](docs/verification.md) · [安全与数据处理](SECURITY.md)

## 参与开发

项目使用 TypeScript、React 和 Vite。公开页面位于 `src/`，服务端权限与审核逻辑位于 `server/`，数据库变更位于 `migrations/`。请使用虚构材料复现问题。提交代码前运行 `npm test`、`npm run typecheck` 和 `npm run build:static`。

网站自有代码按 [GNU AGPL-3.0-only](LICENSE) 开源。收录的 Skill、模板、论文和用户作品遵循各自授权。外部索引指向原项目，不代表原作者入驻。
