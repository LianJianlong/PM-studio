PM studio is an open-source, self-hosted project-management workspace built by a project manager, with AI assistance, for small engineering and construction teams.

## What changed since the first public release

- Searchable project/table choices, more consistent table outputs and column ordering, status-first layout and wrapping rows.
- MD autosave, two-minute document autosave, browser recovery copies and personal avatars.
- Secondary backup copy support and a read-only access correction.
- Clean-install fixes for runtime-role initialization, PostgreSQL client packaging and unassigned approval templates.
- Compact Gantt default, corrected English engineering terms, bilingual README, actual-interface screenshots and a 90-second screen tour.
- Local startup helper, CI, first-run feedback forms and clearer contribution/security guidance.

Tour: https://lianjianlong.github.io/PM-studio/

Start: download/clone source, install Node.js 22+ and Docker with Compose, then run `node scripts/quickstart.mjs`. Keep generated credentials private. Read the README before remote or business use.

Verification: 388 unit tests, production type/build checks, fresh schema/application startup, hospital project template creation, fictional data and resource-assignment workflow, restricted-role backup validation, deployed-browser screenshot checks and desktop/mobile product-page checks. Full cross-platform and production certification are not claimed.

Screens are real application interfaces with fictional display data. The tour is static and does not expose a hosted business application. No original user records, private files, credentials, API keys or uploaded images are included.

## 中文

本轮公开版同步近期表格、输出、自动保存、头像与备份改进；修复全新安装的账号初始化、客户端包及缺少审批人的模板问题；增加中英双语介绍、真实界面脱敏截图、90秒界面导览和首次使用反馈入口。

源码继续采用Apache-2.0，保留数据库结构、通用模板和业务计算，不包含原部署业务数据。当前为早期版本，正式业务使用前请先验证；欢迎项目经理、计划工程师和工程建设团队反馈使用体验。
