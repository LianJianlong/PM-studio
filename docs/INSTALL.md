# Installation

## Docker (recommended)

Install Docker with Compose and Node.js 22+. From the source directory run `node scripts/quickstart.mjs`. It generates unique private credentials, builds in Docker, initializes the schema and waits for health. Open localhost:9090. Read initial credentials only from `secrets/initial-accounts.txt`. Never commit generated environment or secret files.

Use `--port 9190` for another local port. Run subsequent Compose commands with the same project name (default `pm-studio`) and the same `STUDIO_HTTP_PORT` setting. Example: `docker compose -p pm-studio ps`. Volumes persist data; `down -v` removes them.

## Native PostgreSQL

1. Install Node.js 22 and PostgreSQL 16+, including compatible `pg_dump` and `pg_restore`.
2. Run `npm ci` and `node scripts/setup-env.mjs` (refuses to overwrite existing files).
3. Create a dedicated `project_studio` database and a migration owner, e.g. `studio`. Update `.env.migrate` with this owner's connection; update `.env` for `studio_app`. Migration requires creating schema objects, a restricted runtime role and grants.
4. Keep `APP_DB_PASSWORD` and `ENCRYPTION_KEY` consistent across the two environment files. Existing role passwords are not rotated automatically.
5. Run:

```sh
node --env-file=.env.migrate --import tsx server/migrate.ts
npm run build
node --env-file=.env --import tsx server/index.ts
```

Default native binding is 127.0.0.1:9090. Production runtime must use the restricted `studio_app` role. Set `PG_DUMP_BIN` and `PG_RESTORE_BIN` when tools are not in PATH. Generate fresh secrets for each independent installation.

## First project

Create a workspace and project, select a profile and use standard templates. Enter WBS, activities and dependencies. Confirm effective data before relying on shared calculations. Missing department approvers do not block project creation: their workflow templates remain inactive and require administrator configuration.

## Upgrade

Back up the database and encryption configuration first. Review the release notes, use matching source/migrations, run migration with the owner and restart using the restricted role. Keep your database volumes. Do not copy another installation's keys or credentials.

The standard data store is PostgreSQL. External connection setup does not yet move all workspace business data. Remote deployment and business-specific integration require separate validation.
