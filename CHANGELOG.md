# Release history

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
