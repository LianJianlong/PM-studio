<div align="center">

# PM studio

### From scattered spreadsheets to connected project delivery.
### 从分散的表格，走向关联的项目交付。

Open-source, self-hosted project management for engineering & construction teams.

### [Try PM Studio · 在线试用](https://macmac-mini.tailfa49cc.ts.net/)

**Guest / 访客账号** `guest` &nbsp; **Password / 密码** `guestJLL`

我的工程工作空间 → 滨海港区建设项目（示例）
可浏览、筛选材料目录快照，追加试用记录。每个访客浏览器独享 1 KB（1024 字节），每条记录保存 7 天，期间不可删除。清除 Cookie 后无法找回。请勿输入个人或机密信息。

Browse and filter the sample port project's materials snapshot. Each browser profile has its own 1 KB of append-only storage. Entries expire individually after 7 days. Clearing cookies loses access. Please do not enter sensitive information.

[**Product tour · 产品导览**](https://lianjianlong.github.io/PM-studio/) · [**90-second screen tour · 90秒导览**](https://lianjianlong.github.io/PM-studio/images/pm-studio-tour.mp4) · [**Latest release · 最新版本**](https://github.com/LianJianlong/PM-studio/releases/latest) · [**中文介绍**](#简体中文)

[![CI](https://github.com/LianJianlong/PM-studio/actions/workflows/ci.yml/badge.svg)](https://github.com/LianJianlong/PM-studio/actions/workflows/ci.yml)
**Apache-2.0 · Chinese / English · V1.0.28 · Early access**

</div>

![Actual PM studio interface: project overview with fictional display data](docs/images/screenshots/01-overview.png)

*Actual deployed interface, captured in a read-only browser with fictional display data. No private project records, identities, credentials or uploaded images are included. The product tour is a screenshot walkthrough, not a hosted application.*

## Why this exists

I am a project manager without a coding background. With AI assistance, I built the tool I wanted for day-to-day engineering work: one place to connect the schedule, site records, procurement, resources and reports.

If your team manages work in many spreadsheets, you may recognize the problem: each file looks reasonable, while the links between them disappear. PM studio makes those relationships explicit and lets teams customize tables around how they actually work.

**The goal is practical: less repeated entry, clearer project information, and better project-management efficiency for small teams.** This is an evolving project, not a claim of full Primavera P6 parity or a production certification. Try it with fictional data and help shape it.

## Three connected workflows

| Start with… | Connect it to… | See the result in… |
|---|---|---|
| WBS, activities and dependencies | Project calendar, progress and resource assignments | Gantt, criticality, resource load and cost |
| Daily records, procurement, safety and quality | Explicit table references and authorized status confirmation | Shared views, project overview and reports |
| A question or writing task | Authorized project data; optional configured AI provider | An answer or a proposed change, with review before writes |

### 1. Tables you can shape around your project

Custom columns and types, formulas, references, filters, grouping, automatic codes, drag-and-drop column order, column widths, inline editing, import/export and printable forms. Required fields stay visible; authorized supervisors confirm record status before shared calculations.

![Actual data-entry interface with fictional display data](docs/images/screenshots/05-data-entry.png)

### 2. A plan connected to the work breakdown

Hierarchical WBS up to 50 levels; activities and logical relationships; project calendars; CPM, float and criticality; constraints; baselines; resource assignments and time-phased analysis. Gantt reads the activity data, with a compact timeline by default and optional full columns.

![WBS and activity records in the actual interface, fictional display data](docs/images/screenshots/02-activities.png)

![Compact Gantt with WBS, task bars and dependency arrows, fictional display data](docs/images/screenshots/03-gantt.png)

### 3. Resources, cost and reports in the same workspace

Review assignments and cost together. For duration-based assignments, **planned cost = unit rate × daily assigned quantity × working duration**. Actual and remaining quantities/cost use their separate recorded inputs; do not treat progress-based estimates as accounting actuals.

Reports are grouped into progress, safety, quality, procurement, inventory, issues, commercial, finance and people. Templates support reporting periods, charts, tables, assessments, printing and recurring generation.

![Actual cost interface with fictional display data](docs/images/screenshots/04-cost.png)

![Actual report preview with fictional display data](docs/images/screenshots/06-reports.png)

<details><summary>More capabilities and boundaries</summary>

- Workspace/project isolation, roles and table/record permissions, audit logs, record-status confirmation and backups.
- Separate AI assistant and AI writing entry points. Read-only queries by default. Business writes require opt-in, preview and final confirmation; AI writing changes documents rather than business tables.
- Documents, Markdown notes with recovery caches, offline draw.io, files, calendar and organization charts.
- MD debounced autosave; documents check dirty content every two minutes. Browser recovery storage is not a server backup.
- Optional Ollama and supported cloud model protocols. No API keys, model weights or paid AI quota are included.
- External database connection configuration is an interface/reservation feature; selecting a target does **not** yet relocate all workspace data. The standard deployment uses PostgreSQL.
- Public-view and calculation results still depend on source permissions, effective-record status and the configured business rules.

</details>

## Quick start

Requires **Docker Engine/Desktop with Compose v2+** and **Node.js 22+** on the host. Clone or download the source, then:

```sh
git clone https://github.com/LianJianlong/PM-studio.git
cd PM-studio
node scripts/quickstart.mjs
```

Open **http://localhost:9090**. Initial random credentials are in **`secrets/initial-accounts.txt`**; keep this file private and change passwords after first use. The script generates private configuration only when missing, builds the application inside Docker, initializes PostgreSQL, and waits for application health. A host `npm install` is not required for this path.

If port 9090 is occupied:

```sh
node scripts/quickstart.mjs --port 9190 --project pm-studio
```

Create a workspace/project and apply the standard templates. A fresh installation does not contain customer data or pre-created department accounts. Approval templates without assigned approvers stay **disabled** until an administrator configures them.

For a **fresh disposable installation only**, you may create a fictional hospital example:

```sh
# Default port. Refuses an installation that already contains projects.
node scripts/seed-demo.mjs --confirm-demo
```

For a non-default port, set `STUDIO_HTTP_PORT` before running the seeder. For normal business use, enter your own records instead.

[中文安装指南](docs/INSTALL.zh-CN.md) · [Native PostgreSQL setup](docs/INSTALL.md) · [Verification scope](docs/SOURCE_EXPORT.md)

### Keep your data

PostgreSQL and backups use Docker volumes. `docker compose stop` stops services without deleting data. **Do not use `docker compose down -v` on a business installation:** it deletes its volumes. Preserve `.env` and encryption configuration securely; test backup and restore before remote use.

Default binding is local-only. Remote deployment requires HTTPS, appropriate proxy/origin configuration, secure cookies, changed initial passwords and your own backup policy. [Security guidance](SECURITY.md).

## Help make the first ten minutes better

We are looking for early feedback from project managers, planners and small engineering teams:

1. Can you install and log in?
2. Can you create a project and enter your first WBS/activity?
3. Where does the workflow feel confusing or slow?

[**Share first-run feedback**](https://github.com/LianJianlong/PM-studio/issues/new?template=first-run.yml) · [Report a bug](https://github.com/LianJianlong/PM-studio/issues/new?template=bug_report.yml) · [Contribution guide](CONTRIBUTING.md) · [Discussions](https://github.com/LianJianlong/PM-studio/discussions)

Use fictional examples and redacted screenshots. Never submit passwords, keys, private project files or personal records. Stars help others discover the project; useful feedback and real pilot experience help it improve.

## Development and documentation

```sh
npm ci
npm test
npm run build
```

Database/UI integration scripts require an isolated test installation; do not run them against production. The repository includes database schema/migrations, reusable templates, business calculations and tests. [Offline HTML manual](docs/MANUAL_GUIDE.html) · [User guide](docs/USER_GUIDE.md) · [Release history](CHANGELOG.md) · [Third-party notices](docs/THIRD_PARTY_NOTICES.md).

## License, sponsorship and services

Source code is **Apache-2.0**. Study, use and contribute under that license. Sponsorship is welcome; deployment, training and maintenance may be offered as paid services. Payment is not required for rights granted by the license. A payment/sponsorship channel has not yet been configured; do not share financial or private information in public discussions.

---

## 简体中文

**这是一个不懂代码的项目经理，在AI帮助下，围绕实际工程管理问题做出来的小团队项目管理工具。** 希望把分散的Excel表格、计划、采购、资源、日报和报告联系起来，减少重复录入，提高管理效率。

它特别强调：

- **表格高度自定义**：列、类型、公式、引用、筛选、归类、顺序、列宽和打印表单。
- **计划与数据互联**：WBS、作业逻辑、项目日历、横道图、资源分配、费用和报表。
- **信息有状态、有权限、有依据**：主管确认后共享计算；AI查询默认只读，增删改先预览、再最终确认。

上面的图片来自实际部署的软件界面，截图浏览器使用虚构展示数据，不公开原用户的账号、业务记录、密钥或上传图片。中英文产品导览与90秒界面视频均可从页面顶部打开；导览不是在线业务系统。

**安装**：准备Docker和Node.js 22或以上，下载源码后执行 `node scripts/quickstart.mjs`；打开 `http://localhost:9090`，在本机 `secrets/initial-accounts.txt` 查看随机初始账号信息。第一次使用先改密码，再创建空间、项目并应用模板。缺少审批人的流程模板保持停用，管理员配置后再启用。

当前是持续完善中的早期版本。请先用示例数据试用，不承诺完整替代P6或已经通过所有生产场景验证。欢迎工程项目经理、计划工程师和小团队反馈首次使用体验。源码采用Apache-2.0；免费研究、使用，接受赞助，也可提供有偿部署、培训和维护服务。

[产品导览](https://lianjianlong.github.io/PM-studio/?lang=zh) · [中文安装说明](docs/INSTALL.zh-CN.md) · [首次使用反馈](https://github.com/LianJianlong/PM-studio/issues/new?template=first-run.yml)
