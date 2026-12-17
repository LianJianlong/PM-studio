# Release history

## 1.0.28 · 2026-12-17

- Each guest browser has its own 1 KB of trial storage. Each entry expires after seven days.
- 访客存储按浏览器隔离，每条记录七天后自动释放容量。

## 1.0.26 · 2026-12-14

- Manage approval workflows, startup defaults and release checks in Object Manager.
- Assign project roles from either users or roles and inspect effective permissions.
- Update document import, navigation, indexes, server output and the responsive dashboard.
- 审批流程、默认入口、发布检查迁入对象管理。支持按用户或角色分配权限，改进文档与总览界面。

## 1.0.5 · 2026-12-10

- Added touch pagination, cross-device column layouts, and clearer draft visibility.
- Added bounded-batch processing for large table and planning views, plus incremental XLSX generation.
- Added searchable multi-department role scope and shared permission editors in the data directory.
- Added a 200-account limit and a queue for the 50 concurrent API slots.



## 0.62.38 — Public refresh, 2026-12-05

Since the first public source release (0.62.29):

- Searchable project/table selectors; current column order and custom fields in table outputs.
- Status column defaults to the left; columns can be reordered; per-row wrapping and height respond to content.
- A brighter green theme option and theme-aligned project stages.
- MD autosave, two-minute document autosave and complete browser recovery snapshots; profile picture selection/upload.
- Backup secondary-copy support and a read-only permission query correction.
- Clean-install fixes: create restricted runtime role before migrations that grant it permissions; standard templates keep unassigned approval chains inactive; updated Alpine PostgreSQL client package.
- Gantt defaults to compact timeline; full-column layout remains selectable. Corrected key English domain labels.
- Actual-interface screenshots with fictional display data; bilingual product tour, screen video, installation helper, first-run issue forms and CI.

Verification: 388 unit tests, production type/build checks, fresh isolated PostgreSQL schema initialization and application startup, standard hospital project creation, fictional data/assignment workflow, and restricted-role backup/list verification. Later final presentation changes were verified in the deployed browser; no additional Docker environment was created for screenshots after the owner's instruction. Cross-platform end-to-end testing and production certification are not claimed.

## 0.62.29 — First public source release, 2026-11-23

Apache-2.0, bilingual README, reusable database/schema/templates and business logic. Original user data and secrets excluded. See the original GitHub release for its verification scope.
