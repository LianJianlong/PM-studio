import { useEffect, useState } from "react";
import { api, ErrorBox, Loading, useApi, useApp } from "./lib";
import { translateUiValue as ui } from "./i18n";
import {
  allowedRaciCodes,
  RACI_BASE_CODES,
  raciToCsv,
  validateRaciMatrix,
  type RaciCode,
  type RaciRoleCol,
  type RaciScopeType,
  type RaciTaskRow,
} from "../shared/raci";
import "./raci.css";

const EXTERNAL_TEMPLATES: RaciRoleCol[] = [
  { id: "ext_owner", name: "建设单位（业主）", org: "外部单位" },
  { id: "ext_supervision", name: "监理单位", org: "外部单位" },
  { id: "ext_design", name: "设计院", org: "外部单位" },
  { id: "ext_epc", name: "总承包方", org: "外部单位" },
  { id: "ext_sub", name: "专业分包", org: "外部单位" },
  { id: "ext_vendor", name: "设备供应商", org: "外部单位" },
];

export default function RaciMatrix() {
  const { project, tick, notify } = useApp();
  const { data, error, refresh } = useApi<any>(`/projects/${project.id}/raci-matrices`, tick);

  const [selectedId, setSelectedId] = useState<string>("");
  const [name, setName] = useState("");
  const [scopeType, setScopeType] = useState<RaciScopeType>("internal");
  const [includeSupport, setIncludeSupport] = useState(false);
  const [roles, setRoles] = useState<RaciRoleCol[]>([]);
  const [rows, setRows] = useState<RaciTaskRow[]>([]);
  const [version, setVersion] = useState<number>(1);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);

  const [newRoleName, setNewRoleName] = useState("");
  const [newRoleOrg, setNewRoleOrg] = useState("");
  const [newTaskCode, setNewTaskCode] = useState("");
  const [newTaskName, setNewTaskName] = useState("");

  useEffect(() => {
    setSelectedId("");
    setDirty(false);
  }, [project.id]);

  useEffect(() => {
    if (!data?.matrices) return;
    const target = data.matrices.find((m: any) => m.id === selectedId) || data.matrices[0];
    if (target) {
      if (!selectedId || selectedId !== target.id) setSelectedId(target.id);
      if (!dirty) {
        setName(target.name);
        setScopeType(target.scope_type === "external" ? "external" : "internal");
        setIncludeSupport(Boolean(target.include_support));
        setRoles(Array.isArray(target.roles) ? target.roles : []);
        setRows(Array.isArray(target.rows) ? target.rows : []);
        setVersion(Number(target.version || 1));
      }
    }
  }, [data, selectedId, dirty]);

  if (error) return <ErrorBox message={error} />;
  if (!data) return <Loading />;

  const matrices: any[] = data.matrices || [];
  const canEdit = Boolean(data.can_edit);
  const codes = allowedRaciCodes(includeSupport);
  const validation = validateRaciMatrix(roles, rows, includeSupport);
  const issueByRow = new Map(validation.issues.map((i) => [i.rowId, i.issues]));

  async function createMatrix(presetScope: RaciScopeType) {
    setBusy(true);
    try {
      const defaultRoles: RaciRoleCol[] =
        presetScope === "external"
          ? EXTERNAL_TEMPLATES.slice(0, 4)
          : (data.suggestions?.departments || []).slice(0, 4).map((d: any) => ({ id: `dept_${d.id}`, name: d.name, org: "内部部门" }));
      const created = await api<any>(`/projects/${project.id}/raci-matrices`, "POST", {
        name: presetScope === "external" ? "外部参建单位 RACI 分工矩阵" : "项目内部岗位 RACI 分工矩阵",
        scope_type: presetScope,
        include_support: false,
        roles: defaultRoles.length ? defaultRoles : [{ id: "r_pm", name: "项目经理", org: presetScope === "external" ? "外部单位" : "内部" }],
        rows: [{ id: `row_${Date.now()}`, code: "T-01", name: "示例工作项 / 交付物", cells: {} }],
      });
      setDirty(false);
      setSelectedId(created.id);
      await refresh();
      notify("已新建 RACI 矩阵");
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function saveMatrix() {
    if (!selectedId) return;
    setBusy(true);
    try {
      const saved = await api<any>(`/projects/${project.id}/raci-matrices/${selectedId}`, "PUT", {
        name: name.trim() || "RACI 矩阵",
        scope_type: scopeType,
        include_support: includeSupport,
        roles,
        rows,
        expected_version: version,
      });
      setVersion(saved.version);
      setDirty(false);
      await refresh();
      notify("RACI 矩阵已保存");
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function removeMatrix() {
    if (!selectedId || !confirm(ui("确定删除当前 RACI 矩阵？"))) return;
    setBusy(true);
    try {
      await api(`/projects/${project.id}/raci-matrices/${selectedId}`, "DELETE", {});
      setDirty(false);
      setSelectedId("");
      await refresh();
      notify("已删除 RACI 矩阵");
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function addRole() {
    const clean = newRoleName.trim();
    if (!clean) return;
    setRoles((prev) => [...prev, { id: `role_${Date.now()}_${prev.length}`, name: clean, org: newRoleOrg.trim() || undefined }]);
    setNewRoleName("");
    setNewRoleOrg("");
    setDirty(true);
  }

  function addTask() {
    const clean = newTaskName.trim();
    if (!clean) return;
    setRows((prev) => [
      ...prev,
      { id: `task_${Date.now()}_${prev.length}`, code: newTaskCode.trim() || `W-${prev.length + 1}`, name: clean, cells: {} },
    ]);
    setNewTaskCode("");
    setNewTaskName("");
    setDirty(true);
  }

  function cycleCell(rowId: string, roleId: string) {
    if (!canEdit) return;
    const seq: RaciCode[] = ["", ...codes];
    setRows((prev) =>
      prev.map((row) => {
        if (row.id !== rowId) return row;
        const cur = (row.cells?.[roleId] || "") as RaciCode;
        const next = seq[(seq.indexOf(cur) + 1) % seq.length];
        return { ...row, cells: { ...row.cells, [roleId]: next } };
      }),
    );
    setDirty(true);
  }

  function setCell(rowId: string, roleId: string, val: RaciCode) {
    if (!canEdit) return;
    setRows((prev) =>
      prev.map((row) => (row.id === rowId ? { ...row, cells: { ...row.cells, [roleId]: val } } : row)),
    );
    setDirty(true);
  }

  function toggleSupport(enabled: boolean) {
    setIncludeSupport(enabled);
    if (!enabled) {
      setRows((prev) =>
        prev.map((row) => ({
          ...row,
          cells: Object.fromEntries(Object.entries(row.cells || {}).map(([k, v]) => [k, v === "S" ? "" : v])),
        })),
      );
    }
    setDirty(true);
  }

  function importExternalTemplates() {
    const existing = new Set(roles.map((r) => r.name));
    const added = EXTERNAL_TEMPLATES.filter((t) => !existing.has(t.name));
    if (!added.length) return;
    setRoles((prev) => [...prev, ...added.map((t, i) => ({ ...t, id: `${t.id}_${Date.now()}_${i}` }))]);
    setDirty(true);
  }

  function importDepartments() {
    const existing = new Set(roles.map((r) => r.name));
    const added = (data.suggestions?.departments || [])
      .filter((d: any) => !existing.has(d.name))
      .map((d: any) => ({ id: `dept_${d.id}`, name: d.name, org: "内部部门" }));
    if (!added.length) return;
    setRoles((prev) => [...prev, ...added]);
    setDirty(true);
  }

  function importMembers() {
    const existing = new Set(roles.map((r) => r.name));
    const added = (data.suggestions?.members || [])
      .filter((m: any) => !existing.has(m.name))
      .slice(0, 15)
      .map((m: any) => ({ id: `user_${m.id}`, name: m.name, org: m.username }));
    if (!added.length) return;
    setRoles((prev) => [...prev, ...added]);
    setDirty(true);
  }

  function importActivities() {
    const existing = new Set(rows.map((r) => r.code + "|" + r.name));
    const added = (data.suggestions?.activities || [])
      .filter((a: any) => !existing.has(a.code + "|" + a.name))
      .slice(0, 50)
      .map((a: any) => ({ id: `act_${a.id}`, code: a.code, name: a.name, cells: {} }));
    if (!added.length) return;
    setRows((prev) => [...prev, ...added]);
    setDirty(true);
  }

  async function exportExcel() {
    if (!selectedId) return;
    setBusy(true);
    try {
      const resp = await fetch(`/api/projects/${project.id}/raci-matrices/export-xlsx`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim() || "RACI 矩阵",
          scope_type: scopeType,
          include_support: includeSupport,
          roles,
          rows,
        }),
      });
      if (!resp.ok) {
        const err = await resp.json().catch(() => ({ error: "导出失败" }));
        throw new Error(err.error || "导出失败");
      }
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${(name.trim() || "RACI矩阵").replace(/[\\/:*?"<>|]+/g, "_")}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      notify("已导出 Excel (.xlsx)");
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="raci-root" data-note-dirty={dirty ? "true" : "false"}>
      <div className="raci-toolbar panel">
        <div className="raci-toolbar-row">
          <label>
            {ui("当前矩阵")}
            <select
              value={selectedId}
              onChange={(e) => {
                if (dirty && !confirm(ui("当前矩阵有未保存修改，确认切换？"))) return;
                setDirty(false);
                setSelectedId(e.target.value);
              }}
            >
              {matrices.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}（{ui(m.scope_type === "external" ? "外部单位" : "项目内部")}）
                </option>
              ))}
              {!matrices.length && <option value="">{ui("暂无矩阵，请先新建")}</option>}
            </select>
          </label>
          {canEdit && (
            <>
              <button type="button" disabled={busy} onClick={() => void createMatrix("internal")}>
                {ui("+ 新建内部分工")}
              </button>
              <button type="button" disabled={busy} onClick={() => void createMatrix("external")}>
                {ui("+ 新建外部单位分工")}
              </button>
            </>
          )}
        </div>

        {selectedId && (
          <div className="raci-toolbar-row">
            <label>
              {ui("矩阵名称")}
              <input
                value={name}
                disabled={!canEdit}
                maxLength={120}
                onChange={(e) => {
                  setName(e.target.value);
                  setDirty(true);
                }}
              />
            </label>
            <label>
              {ui("分工类型")}
              <select
                value={scopeType}
                disabled={!canEdit}
                onChange={(e) => {
                  setScopeType(e.target.value as RaciScopeType);
                  setDirty(true);
                }}
              >
                <option value="internal">{ui("项目内部分工")}</option>
                <option value="external">{ui("外部单位分工")}</option>
              </select>
            </label>
            <label className="checkbox-label">
              <input type="checkbox" disabled={!canEdit} checked={includeSupport} onChange={(e) => toggleSupport(e.target.checked)} />
              {ui("启用 S（协助）选项")}
            </label>
            {canEdit && (
              <>
                <button type="button" className="primary" disabled={busy || !dirty} onClick={() => void saveMatrix()}>
                  {ui(dirty ? "保存矩阵*" : "已保存")}
                </button>
                <button type="button" className="danger" disabled={busy} onClick={() => void removeMatrix()}>
                  {ui("删除")}
                </button>
              </>
            )}
            <button type="button" className="primary" disabled={busy} onClick={() => void exportExcel()}>
              {ui("导出 Excel (.xlsx)")}
            </button>
            <a
              className="button"
              href={`data:text/csv;charset=utf-8,${encodeURIComponent(raciToCsv(name || "RACI", roles, rows))}`}
              download={`${name || "RACI"}-矩阵.csv`}
            >
              {ui("导出 CSV")}
            </a>
          </div>
        )}
      </div>

      {selectedId && (
        <>
          <div className="raci-legend">
            {RACI_BASE_CODES.filter((c) => c.code !== "S" || includeSupport).map((c) => (
              <span key={c.code} className="raci-legend-item">
                <span className={`raci-badge raci-badge-${c.code}`}>{c.code}</span>
                <span>{ui(c.label)}：{ui(c.desc)}</span>
              </span>
            ))}
            <span className="raci-legend-summary">
              {ui("合规行")}：{validation.validRows} / {rows.length}
            </span>
          </div>

          {canEdit && (
            <div className="raci-quick-add panel">
              <div className="raci-add-group">
                <input
                  placeholder={ui(scopeType === "external" ? "外部单位名称（如：监理单位）" : "内部岗位/成员名称")}
                  value={newRoleName}
                  onChange={(e) => setNewRoleName(e.target.value)}
                />
                <input
                  placeholder={ui("所属组织/说明（可选）")}
                  value={newRoleOrg}
                  onChange={(e) => setNewRoleOrg(e.target.value)}
                />
                <button type="button" onClick={addRole}>{ui("+ 添加角色/单位")}</button>
                {scopeType === "external" ? (
                  <button type="button" onClick={importExternalTemplates}>{ui("带入常见外部单位")}</button>
                ) : (
                  <>
                    <button type="button" onClick={importDepartments}>{ui("带入项目部门")}</button>
                    <button type="button" onClick={importMembers}>{ui("带入项目成员")}</button>
                  </>
                )}
              </div>
              <div className="raci-add-group">
                <input placeholder={ui("编码（可选）")} value={newTaskCode} onChange={(e) => setNewTaskCode(e.target.value)} style={{ width: 95 }} />
                <input placeholder={ui("工作项 / 交付物名称")} value={newTaskName} onChange={(e) => setNewTaskName(e.target.value)} />
                <button type="button" onClick={addTask}>{ui("+ 添加工作项")}</button>
                <button type="button" onClick={importActivities}>{ui("从计划作业导入")}</button>
              </div>
            </div>
          )}

          <div className="grid-scroll raci-table-wrap">
            <table className="data-grid raci-table">
              <thead>
                <tr>
                  <th>{ui("编码")}</th>
                  <th>{ui("工作项 / 交付物")}</th>
                  {roles.map((role) => (
                    <th key={role.id} className="raci-role-th">
                      <div>{role.name}</div>
                      {role.org && <small>{role.org}</small>}
                      {canEdit && (
                        <button
                          type="button"
                          className="raci-remove-col"
                          title={ui("移除此列")}
                          onClick={() => {
                            setRoles((prev) => prev.filter((x) => x.id !== role.id));
                            setDirty(true);
                          }}
                        >
                          ×
                        </button>
                      )}
                    </th>
                  ))}
                  <th>{ui("规则检查")}</th>
                  {canEdit && <th>{ui("操作")}</th>}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const rowIssues = issueByRow.get(row.id) || [];
                  async function exportExcel() {
    if (!selectedId) return;
    setBusy(true);
    try {
      const resp = await fetch(`/api/projects/${project.id}/raci-matrices/export-xlsx`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim() || "RACI 矩阵",
          scope_type: scopeType,
          include_support: includeSupport,
          roles,
          rows,
        }),
      });
      if (!resp.ok) {
        const err = await resp.json().catch(() => ({ error: "导出失败" }));
        throw new Error(err.error || "导出失败");
      }
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${(name.trim() || "RACI矩阵").replace(/[\\/:*?"<>|]+/g, "_")}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      notify("已导出 Excel (.xlsx)");
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
                    <tr key={row.id}>
                      <td>{row.code || "—"}</td>
                      <td className="raci-task-name">{row.name}</td>
                      {roles.map((role) => {
                        const val = (row.cells?.[role.id] || "") as RaciCode;
                        async function exportExcel() {
    if (!selectedId) return;
    setBusy(true);
    try {
      const resp = await fetch(`/api/projects/${project.id}/raci-matrices/export-xlsx`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim() || "RACI 矩阵",
          scope_type: scopeType,
          include_support: includeSupport,
          roles,
          rows,
        }),
      });
      if (!resp.ok) {
        const err = await resp.json().catch(() => ({ error: "导出失败" }));
        throw new Error(err.error || "导出失败");
      }
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${(name.trim() || "RACI矩阵").replace(/[\\/:*?"<>|]+/g, "_")}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      notify("已导出 Excel (.xlsx)");
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
                          <td
                            key={role.id}
                            className="raci-cell"
                            onClick={() => cycleCell(row.id, role.id)}
                            title={ui("点击切换，或使用下拉选择")}
                          >
                            {canEdit ? (
                              <select
                                aria-label={`${row.name} - ${role.name}`}
                                className={`raci-select ${val ? `raci-badge-${val}` : ""}`}
                                value={val}
                                onClick={(e) => e.stopPropagation()}
                                onChange={(e) => setCell(row.id, role.id, e.target.value as RaciCode)}
                              >
                                <option value="">—</option>
                                {codes.map((c) => (
                                  <option key={c} value={c}>{c}</option>
                                ))}
                              </select>
                            ) : (
                              <span className={`raci-badge ${val ? `raci-badge-${val}` : ""}`}>{val || "—"}</span>
                            )}
                          </td>
                        );
                      })}
                      <td>
                        {rowIssues.length ? (
                          <span className="raci-issue-tag">{rowIssues.join("；")}</span>
                        ) : (
                          <span className="raci-ok-tag">✓ {ui("合规")}</span>
                        )}
                      </td>
                      {canEdit && (
                        <td>
                          <button
                            type="button"
                            className="danger"
                            onClick={() => {
                              setRows((prev) => prev.filter((x) => x.id !== row.id));
                              setDirty(true);
                            }}
                          >
                            {ui("移除")}
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
                {!rows.length && (
                  <tr>
                    <td colSpan={roles.length + (canEdit ? 4 : 3)}>{ui("暂无工作项，请在上方添加或从计划作业导入")}</td>
                  </tr>
                )}
              </tbody>
              {rows.length > 0 && roles.length > 0 && (
                <tfoot>
                  <tr>
                    <td colSpan={2}><strong>{ui("角色负荷统计")}</strong></td>
                    {roles.map((role) => {
                      const c = validation.roleCounts[role.id];
                      const parts = codes.map((k) => `${k}:${c?.[k] || 0}`).join(" ");
                      return <td key={role.id} className="raci-foot-cell">{parts}</td>;
                    })}
                    <td colSpan={canEdit ? 2 : 1} />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </>
      )}
    </div>
  );
}
