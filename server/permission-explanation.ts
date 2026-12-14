import { nativeChecksSql } from "./rbac.ts";
import { departmentScope } from "./auth.ts";
import { projectCapabilities } from "./project-capabilities.ts";
import { editableRecord } from "../shared/record-policy.ts";
import { isSystemField } from "../shared/fields.ts";
import { Router } from "express";
import {
  access,
  canManage,
  canWrite,
  tableDecision,
  isSystemAdmin,
  rowAllowed,
  visibleColumns,
  tableAllowed,
  requireThat,
} from "./auth.ts";
import { pool } from "./db.ts";
import { id } from "./validation.ts";
export const permissionExplanation = Router();
permissionExplanation.get(
  "/projects/:project/permission-explanation",
  async (req, res) => {
    const project = id.parse(req.params.project),
      viewer = await access(req.user.id, project),
      user = req.query.user_id ? id.parse(req.query.user_id) : req.user.id;
    requireThat(user === req.user.id || canManage(viewer));
    const a = user === req.user.id ? viewer : await access(user, project);
    const managed = canManage(a),
      active = a.lifecycle === "active" && a.workspace_lifecycle === "active";
    const departmentIds = departmentScope(a);
    const department = departmentIds.length
      ? (
          await pool.query(
            "SELECT name FROM departments WHERE id=ANY($1::uuid[]) AND project_id=$2 ORDER BY name",
            [departmentIds, project],
          )
        ).rows
          .map((d) => d.name)
          .join("、")
      : null;
    const scopes = (
      await pool.query(
        "SELECT id,name,department_id,lifecycle,is_agenda,project_id FROM data_tables WHERE project_id=$1 ORDER BY name",
        [project],
      )
    ).rows;
    const source = {
      role_name: a.project_role_name,
      type: a.role === "owner" ? "workspace_owner" : "project_membership",
      role: a.role,
      revision: a.revision || null,
      expires_at: a.expires_at || null,
    };
    const reasons = [
      a.role === "owner"
        ? "工作空间所有者身份继承本空间项目的管理访问。"
        : a.role === "manager"
          ? "项目经理角色具有项目内管理访问；部门、表、列和本人行限制不限制经理。"
          : "当前访问来自有效项目成员授权，角色与数据范围共同决定权限。",
      managed
        ? "当前管理角色不受普通成员的部门、表、列和本人行范围限制。"
        : "部门范围与指定数据表范围取交集；隐藏列及本人行限制在该范围内继续生效。",
      active
        ? "工作空间与项目均为活动状态。"
        : "工作空间或项目非活动状态，业务写入被生命周期规则阻止。",
    ];
    const result: any = {
      source,
      capabilities: {
        read: true,
        write: canWrite(a) && active,
        manage: managed,
        export: managed || a.can_export,
      },
      scope: {
        department: managed
          ? "项目内全部部门"
          : departmentIds.length
            ? department || "部门范围已失效"
            : "全部部门",
        tables: scopes
          .filter((t) => tableAllowed(a, t))
          .map((t) => ({ id: t.id, name: t.name, ...tableDecision(a, t) })),
        hidden_column_count: managed ? 0 : a.hidden_columns.length,
        rows:
          managed || a.row_scope !== "own"
            ? "全部授权记录"
            : "本人创建或最近修改的记录，主管确认范围另计",
      },
      reasons,
      module_capabilities: (await projectCapabilities(a)).modules,
      shared_modules: [
        "完整派生计划继承作业源表全部行列读取要求，局部授权仍可使用自己的网格。",
        "项目文件库支持独立增删改查授权；文件夹和文件继承文件库权限，记录附件证据按记录权限读取。",
        "权限来源当前为所有者继承或单条项目授权；尚无多来源授权叠加或显式拒绝。",
      ],
    };
    if (
      user === req.user.id &&
      req.query.native === "1" &&
      (await isSystemAdmin(user))
    ) {
      result.native = (await pool.query(nativeChecksSql)).rows[0];
    }
    if (req.query.table_id) {
      const tableId = id.parse(req.query.table_id),
        t = (
          await pool.query(
            "SELECT * FROM data_tables WHERE id=$1 AND project_id=$2",
            [tableId, project],
          )
        ).rows[0];
      const decision = tableDecision(a, t),
        allowed = decision.read;
      result.table = {
        ...decision,
        allowed,
        write: decision.update,
        export: allowed && (managed || a.can_export),
        visible_columns: allowed
          ? visibleColumns(a, t).map((f: any) => ({
              id: f.id,
              name: f.name,
              readonly:
                (f.lifecycle && f.lifecycle !== "active") ||
                f.type === "formula" ||
                isSystemField(f),
            }))
          : [],
      };
      if (req.query.record_id) {
        const r = (
          await pool.query(
            "SELECT id,table_id,agenda_owner_id,created_by,updated_by,status,lifecycle FROM records WHERE id=$1",
            [id.parse(req.query.record_id)],
          )
        ).rows[0];
        const readable =
          allowed &&
          !!r &&
          r.table_id === t.id &&
          rowAllowed(a, r, user) &&
          r.lifecycle !== "deleted";
        result.record = {
          read: readable,
          write:
            readable &&
            result.table.write &&
            r.lifecycle === "active" &&
            editableRecord(t, r.status),
          reason: !readable
            ? "记录不在当前可读范围内。"
            : !editableRecord(t, r.status)
              ? "待审或正式记录不能直接修改，应撤回或发起变更。"
              : r.lifecycle !== "active"
                ? "记录冻结或停用，不能修改。"
                : "记录位于当前范围；写入还受角色及父级生命周期约束。",
        };
      }
    }
    result.capabilities.write = result.scope.tables.some(
      (t: any) => t.create || t.update || t.delete,
    );
    const grid = result.module_capabilities.find((m: any) => m.key === "data");
    if (grid) {
      const business = scopes
        .filter((t) => !t.is_agenda)
        .map((t) => tableDecision(a, t));
      for (const action of ["read", "create", "update", "delete"] as const)
        grid[action] = business.some((t) => t[action]);
      grid.reason =
        "普通表中至少一张具备该操作权限，具体范围见可读表。个人事项独立判断。";
    }
    res.json(result);
  },
);
