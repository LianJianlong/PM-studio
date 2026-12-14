// SQL relation: an active account must still belong to the parent workspace.
// Never accept a dangling role or a role bound to a different project.
export const memberSql = `
 SELECT m.*, r.name AS project_role_name, r.grant_config->'department_ids' AS department_ids
 FROM memberships m
 JOIN users u ON u.id=m.user_id AND u.active
 JOIN projects p ON p.id=m.project_id
 JOIN workspace_members wm ON wm.workspace_id=p.workspace_id AND wm.user_id=u.id
 LEFT JOIN project_roles r ON r.id=m.project_role_id AND r.project_id=m.project_id
 WHERE m.project_id=$1 AND m.user_id=$2
 AND (m.expires_at IS NULL OR m.expires_at>now())
 AND (m.project_role_id IS NULL OR (r.id IS NOT NULL AND r.grant_config->>'role'=m.role
   AND NOT EXISTS (
     SELECT FROM jsonb_each(r.grant_config) policy
     WHERE policy.key IN ('department_id','table_ids','hidden_columns','row_scope','can_export','crud_permissions')
       AND policy.value IS DISTINCT FROM to_jsonb(m)->policy.key
   )))`;

export const nativeChecksSql = `
 SELECT NOT (rolsuper OR rolcreaterole OR rolcreatedb OR rolbypassrls) AS limited,
 NOT has_schema_privilege('public','CREATE') AS schema_locked,
 NOT EXISTS (SELECT FROM (VALUES ('audit_log'),('security_events'),('operation_events')) AS logs(t)
   WHERE has_table_privilege(t,'UPDATE,DELETE,TRUNCATE')) AS immutable_logs,
 NOT EXISTS (SELECT FROM (VALUES ('memberships'),('project_roles'),('records')) AS objects(t)
   WHERE has_table_privilege(t,'TRUNCATE') OR pg_has_role((SELECT relowner FROM pg_class WHERE oid=t::regclass),'USAGE')) AS protected_tables
 FROM pg_roles WHERE rolname=current_user`;
