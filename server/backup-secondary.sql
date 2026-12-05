ALTER TABLE database_backup_settings ADD COLUMN IF NOT EXISTS secondary_directory text NOT NULL DEFAULT '';
ALTER TABLE database_backup_runs ADD COLUMN IF NOT EXISTS secondary_filename text;
ALTER TABLE database_backup_runs ADD COLUMN IF NOT EXISTS secondary_status text;
ALTER TABLE database_backup_runs ADD COLUMN IF NOT EXISTS secondary_error text;
ALTER TABLE database_backup_runs ADD COLUMN IF NOT EXISTS secondary_sha256 text;
ALTER TABLE database_backup_runs ADD COLUMN IF NOT EXISTS secondary_retained boolean NOT NULL DEFAULT true;
