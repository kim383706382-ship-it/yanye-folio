<div align="center">

# 研页 <i>Folio</i>

**管理学论文写作的开源 Skill 社区**

从一段难写的论文出发，比较改稿前后，查找合适的工具和模板。

[打开研页](https://kim383706382-ship-it.github.io/yanye-folio/)　·　[浏览 Skill](https://kim383706382-ship-it.github.io/yanye-folio/#/skills)　·　[下载模板](https://kim383706382-ship-it.github.io/yanye-folio/#/resources)　·　[公开讨论](https://github.com/kim383706382-ship-it/yanye-folio/issues)

</div>

[![夜读首页。蓝灰色书页上方是检索框和四项写作任务。](docs/night.jpg)](https://kim383706382-ship-it.github.io/yanye-folio/)

## 先试一个写作问题

在首页搜索「员工建言」，打开[从领导授权到员工建言](https://kim383706382-ship-it.github.io/yanye-folio/#/case/1)。原稿从领导授权直接跳到了员工提出建议。读修订稿时，点一下高亮的句子，看看中间补了哪一步。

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

免登录即可检索、对照改稿案例、复制指令，下载模板和 LD 安装包。研页提供固定版本的站内下载，并保留原始项目入口。社区工作区独立部署，具体开放状态以站内提示为准。

工作区未连接时也能使用以下功能。

- 在[本机书架](https://kim383706382-ship-it.github.io/yanye-folio/#/shelf)收藏公开条目。收藏留在当前浏览器。
- 在[写作论坛](https://kim383706382-ship-it.github.io/yanye-folio/#/forum)阅读 GitHub 公开讨论，选择项目并填写标题，登录 GitHub 后确认发布。请勿公开上传私人稿件、账号信息或未经许可的论文。
- 在[作者入驻](https://kim383706382-ship-it.github.io/yanye-folio/#/studio/new)读取公开 Release 或手填项目。下载 JSON 草稿，下次可继续填写。草稿不会被自动提交。
- 查看研页与 LD Skill 的公开发布说明。发布说明和已审核的安装包分开更新。

### 站内工作区

- **研究者**可以在已启用的工作区发帖、回复、投票，收藏材料并关注作者。
- **项目作者**可以从公开的 GitHub Release 导入草稿。普通介绍和公告直接发布，首次上架、安装包、命令和指令变更需要审核。
- **站长**在独立队列处理项目、私人来稿、资源和举报。原件上传后保留 30 天，公开副本需要逐件授权和审核。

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
