import { translateUiValue as ui } from "./i18n";
import { useState } from "react";
import { useApi, useApp, ErrorBox, Loading, roles, timestamp } from "./lib";

function Rights({ items }: { items: any[] }) {
  return (
    <div className="grid-scroll">
      <table className="data-grid">
        <thead>
          <tr>
            {["对象", "查", "增", "改", "删", "依据 / 限制"].map((h) => (
              <th key={h}>{ui(h)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {items.map((row) => (
            <tr key={row.id || row.key}>
              <td>{row.name}</td>
              {["read", "create", "update", "delete"].map((k) => (
                <td key={k} aria-label={ui(row[k] ? "允许" : "禁止")}>
                  {row[k] ? "✓" : "—"}
                </td>
              ))}
              <td style={{ whiteSpace: "normal" }}>{row.reason}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export default function PermissionExplanation({
  tableId,
  recordId,
  userId,
}: {
  tableId?: string;
  recordId?: string;
  userId?: string;
}) {
  const { project, tick, boot } = useApp();
  const [open, setOpen] = useState(!!userId),
    [search, setSearch] = useState("");
  const query = new URLSearchParams();
  if (tableId) query.set("table_id", tableId);
  if (recordId) query.set("record_id", recordId);
  if (userId) query.set("user_id", userId);
  if (!userId && !tableId && boot.user.system_admin) query.set("native", "1");
  const { data, error } = useApi(
    open && project
      ? `/projects/${project.id}/permission-explanation?${query}`
      : null,
    tick,
  );
  const tables = data?.scope.tables.filter((t: any) =>
    t.name.toLowerCase().includes(search.trim().toLowerCase()),
  );
  return (
    <details
      className="panel permission-explanation"
      open={open}
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary>
        {ui(
          userId ? "已保存的权限 · 不含未提交修改" : "查看权限来源与限制原因",
        )}
      </summary>
      {open &&
        (error ? (
          <ErrorBox message={error} />
        ) : !data ? (
          <Loading />
        ) : (
          <>
            <dl>
              <dt>权限来源</dt>
              <dd>
                {project.name} →{" "}
                {data.source.role_name ||
                  ui(roles[data.source.role] || data.source.role)}{" "}
                ·{" "}
                {data.source.expires_at
                  ? timestamp(data.source.expires_at)
                  : "长期"}
              </dd>
              <dt>部门范围</dt>
              <dd>{data.scope.department}</dd>
              <dt>记录范围</dt>
              <dd>{data.scope.rows}</dd>
              <dt>数据范围</dt>
              <dd>
                可读 {data.scope.tables.length} 张表 · 隐藏{" "}
                {data.scope.hidden_column_count} 个字段标识 ·{" "}
                {data.capabilities.export ? "允许导出" : "禁止导出"}
              </dd>
            </dl>
            {data.table && (
              <>
                <Rights
                  items={[{ key: "current", name: "当前源表", ...data.table }]}
                />
                <p>
                  可见字段 {data.table.visible_columns.length} 个 ·{" "}
                  {data.table.export ? "允许导出" : "禁止导出"}
                </p>
              </>
            )}
            {data.record && (
              <p>
                当前记录 · {data.record.read ? "可读" : "不可读"} ·{" "}
                {data.record.write ? "可修改" : "不可修改"}。
                {data.record.reason}
              </p>
            )}
            <p className="help">
              ✓
              表示具备对应操作资格。实际操作还需检查记录归属、状态和字段权限。公开视图只读。
            </p>
            <details>
              <summary>模块权限与使用条件</summary>
              <Rights items={data.module_capabilities} />
            </details>
            <details>
              <summary>可读表与授权来源（{data.scope.tables.length}）</summary>
              <input
                placeholder="按表名筛选"
                aria-label="按表名筛选"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              {tables.length ? (
                <Rights items={tables} />
              ) : (
                <p>没有匹配的可读表</p>
              )}
            </details>
            <details>
              <summary>继承与限制说明</summary>
              <ul>
                {[...data.reasons, ...data.shared_modules].map((r) => (
                  <li key={r}>{ui(r)}</li>
                ))}
              </ul>
            </details>
            {data.native && (
              <details>
                <summary>
                  数据库运行账号检查 ·{" "}
                  {Object.values(data.native).every(Boolean)
                    ? "通过"
                    : "需复核"}
                </summary>
                {Object.entries({
                  limited: "无超级用户、建库、建角色或绕过行安全能力",
                  schema_locked: "禁止在 public 建对象",
                  immutable_logs: "禁止修改、删除或清空审计日志",
                  protected_tables: "授权表和记录表无所有权及清空权限",
                }).map(([k, label]) => (
                  <p key={k}>
                    {data.native[k] ? "✓" : "需复核"} {label}
                  </p>
                ))}
              </details>
            )}
          </>
        ))}
    </details>
  );
}
