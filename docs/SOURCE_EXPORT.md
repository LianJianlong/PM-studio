# Clean public source / 干净公开源码

Updated 2026-12-05, V0.62.38. Independent public checkout; no original database records are exported.

## Included

Frontend/backend/shared code, PostgreSQL schema and migrations, reusable engineering/construction templates, calculation rules, permissions, tests, offline guides, draw.io assets and third-party notices. Public packaging retains strong initial credentials, portable host binding and configurable PostgreSQL tool paths.

## Excluded

Original accounts, personal information, project records, documents, uploaded images, chat/audit history, database backups, API keys, passwords, encryption keys, environment files, deployment logs and private working/release history. Private template instances in the original database are not exported. Generated configuration and temporary demonstration data are not tracked.

## Screenshots and tour

Images are real browser captures of the deployed application. A read-only browser data layer supplies fictional display records; it never writes to the original project. Screenshots do not publish original identities, project records or images. The 90-second video is a silent guided screen tour. The product page is static, not a hosted application.

An isolated clean-install environment was used earlier to verify initialization. At the owner's request, its containers, volumes, network and dedicated image were removed. Final showcase screenshots were taken from the actual deployment surface, without creating another environment. Existing n8n was retained and its original HTTP endpoint checked after Docker recovery.

## Verification

- 388 unit tests passed; type/version/manual checks and production build passed.
- Fresh PostgreSQL initialization and restricted-role application startup succeeded; hospital template creation produced inactive approval templates when approvers were missing.
- Fictional WBS, activities, references, resources, costs and business records were exercised through normal APIs.
- Restricted-role `pg_dump` and `pg_restore --list` succeeded in the disposable installation.
- Actual deployed interface screenshots and report-preview interactions passed browser checks with fictionalized display data; JavaScript errors were absent.
- Product page tested at desktop and mobile widths, including language and tour controls.
- No complete cross-platform or remote-production certification is claimed. Final presentation-only changes were not followed by another Docker build after the owner's instruction.

The manifest lists public source/media files, excluding itself and generated/private files. Scanning is evidence for this revision, not a guarantee about future changes. Apache-2.0 and third-party licenses remain applicable.
