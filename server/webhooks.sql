CREATE TABLE IF NOT EXISTS project_webhooks(
  id uuid PRIMARY KEY,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name text NOT NULL,
  url text NOT NULL,
  events jsonb NOT NULL DEFAULT '["report.completed","schedule.delayed","manual.test"]'::jsonb,
  enabled boolean NOT NULL DEFAULT true,
  last_status integer,
  last_error text,
  last_triggered_at timestamptz,
  created_by uuid REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS project_webhooks_project_idx ON project_webhooks(project_id, created_at DESC);
DO $$ BEGIN IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='studio_app') THEN GRANT SELECT,INSERT,UPDATE,DELETE ON project_webhooks TO studio_app; END IF; END $$;
