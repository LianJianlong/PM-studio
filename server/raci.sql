CREATE TABLE IF NOT EXISTS project_raci_matrices(
  id uuid PRIMARY KEY,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name text NOT NULL,
  scope_type text NOT NULL DEFAULT 'internal' CHECK (scope_type IN ('internal', 'external')),
  include_support boolean NOT NULL DEFAULT false,
  roles jsonb NOT NULL DEFAULT '[]'::jsonb,
  rows jsonb NOT NULL DEFAULT '[]'::jsonb,
  version integer NOT NULL DEFAULT 1,
  created_by uuid REFERENCES users(id),
  updated_by uuid REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS project_raci_matrices_proj_idx ON project_raci_matrices(project_id, updated_at DESC);
DO $$ BEGIN IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='studio_app') THEN GRANT SELECT,INSERT,UPDATE,DELETE ON project_raci_matrices TO studio_app; END IF; END $$;
