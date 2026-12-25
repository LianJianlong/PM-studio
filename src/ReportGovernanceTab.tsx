import { useState } from "react";
import { api, ErrorBox, Loading, useApi, useApp } from "./lib";
import { translateUiValue as ui } from "./i18n";

function formatBytes(bytes: number) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  let i = 0;
  let val = bytes;
  while (val >= 1024 && i < units.length - 1) {
    val /= 1024;
    i++;
  }
  return `${val >= 100 || i === 0 ? Math.round(val) : val.toFixed(1)} ${units[i]}`;
}
function lifecycleLabel(state: string) {
  if (state === "active") return "活跃";
  if (state === "frozen") return "冻结";
  if (state === "deleted") return "已删除";
  return state || "—";
}

export default function ReportGovernanceTab() {
  const { project, tick, notify } = useApp();
  const { data: portfolio, error: portErr } = useApi<{ workspaces: any[]; projects: any[] }>("/portfolio/summary", tick);
  const { data: briefing, error: briefErr } = useApi<any>(project?.id ? `/projects/${project.id}/briefing` : null, tick);
  const { data: ontology } = useApi<any>(project?.id ? `/projects/${project.id}/business-ontology` : null, tick);

  const [actionType, setActionType] = useState<"delay_object" | "block_object" | "close_object" | "transfer_value">("delay_object");
  const [targetId, setTargetId] = useState("");
  const [unit, setUnit] = useState("");
  const [currency, setCurrency] = useState("");
  const [impact, setImpact] = useState<any>(null);
  const [impactErr, setImpactErr] = useState("");
  const [impactBusy, setImpactBusy] = useState(false);

  const ontologyObjects = (ontology?.objects || [])
    .filter((o: any) => !o.unavailable && o.definition)
    .map((o: any) => ({
      id: o.table_id,
      objectType: o.definition.name || "Object",
      title: o.definition.name || o.table_id,
      status: "approved" as const,
      version: o.version || 1,
      relations: o.definition.relations || [],
    }));

  const ontologyLinks = ontologyObjects.flatMap((o: any) =>
    (o.relations || []).map((r: any) => ({
      from: o.id,
      to: r.target_table,
      relation: "impacts" as const,
    })),
  );

  const effectiveObjects = ontologyObjects.length
    ? ontologyObjects
    : [
        { id: "sample-proc", objectType: "Procurement", title: "主设备采购（示例）", status: "approved" as const, unit: "台", currency: "CNY", version: 1 },
        { id: "sample-act", objectType: "Activity", title: "设备安装作业（示例）", status: "pending" as const, critical: true, version: 1 },
        { id: "sample-mile", objectType: "Milestone", title: "联调验收里程碑（示例）", status: "pending" as const, critical: true, version: 1 },
      ];
  const effectiveLinks = ontologyObjects.length
    ? ontologyLinks
    : [
        { from: "sample-proc", to: "sample-act", relation: "supplies" as const },
        { from: "sample-act", to: "sample-mile", relation: "blocks" as const },
      ];

  const selectedTarget = effectiveObjects.find((o: any) => o.id === targetId) || effectiveObjects[0];

  async function evaluateImpact() {
    if (!selectedTarget || !project?.id) return;
    setImpactBusy(true);
    setImpactErr("");
    try {
      const res = await api(`/projects/${project.id}/ontology-impact`, "POST", {
        objects: effectiveObjects.map(({ relations: _r, ...rest }: any) => rest),
        links: effectiveLinks,
        action: {
          actionType,
          targetId: selectedTarget.id,
          expectedVersion: selectedTarget.version,
          ...(unit.trim() ? { unit: unit.trim() } : {}),
          ...(currency.trim() ? { currency: currency.trim() } : {}),
        },
      });
      setImpact(res);
    } catch (e) {
      setImpactErr((e as Error).message);
    } finally {
      setImpactBusy(false);
    }
  }

  return (
    <div className="governance-tab" style={{ display: "grid", gap: 18 }}>
      <section className="panel">
        <div className="section-heading">
          <h3>{ui("空间资源与活跃度统计")}</h3>
        </div>
        {portErr && <ErrorBox message={portErr} />}
        {!portfolio && !portErr && <Loading />}
        {portfolio && (
          <div className="grid-scroll">
            <table className="data-grid">
              <thead>
                <tr>
                  <th>{ui("工作空间")}</th>
                  <th>{ui("活跃状态")}</th>
                  <th>{ui("用户数量")}</th>
                  <th>{ui("项目数（活跃/总计）")}</th>
                  <th>{ui("表格数量")}</th>
                  <th>{ui("记录数量")}</th>
                  <th>{ui("所占空间")}</th>
                </tr>
              </thead>
              <tbody>
                {portfolio.workspaces.map((w) => (
                  <tr key={w.id}>
                    <td><strong>{w.name}</strong></td>
                    <td>{ui(lifecycleLabel(w.lifecycle))}</td>
                    <td>{w.user_count}</td>
                    <td>{w.active_project_count} / {w.project_count}</td>
                    <td>{w.table_count}</td>
                    <td>{w.record_count}</td>
                    <td>{formatBytes(w.storage_bytes)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="panel">
        <div className="section-heading">
          <h3>{ui("多项目组合红绿灯矩阵")}</h3>
        </div>
        {portErr && <ErrorBox message={portErr} />}
        {!portfolio && !portErr && <Loading />}
        {portfolio && (
          <div className="grid-scroll">
            <table className="data-grid">
              <thead>
                <tr>
                  <th>{ui("状态")}</th>
                  <th>{ui("工作空间")}</th>
                  <th>{ui("项目名称")}</th>
                  <th>{ui("活跃状态")}</th>
                  <th>{ui("用户数")}</th>
                  <th>{ui("表格数")}</th>
                  <th>{ui("所占空间")}</th>
                  <th>{ui("工程/经营阶段")}</th>
                  <th>{ui("完成率")}</th>
                  <th>{ui("待审批")}</th>
                  <th>{ui("逾期事项")}</th>
                </tr>
              </thead>
              <tbody>
                {portfolio.projects.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <span className={`todo-dot ${r.health === "warn" ? "is-overdue" : r.health === "attention" ? "is-open" : "is-done"}`} />
                    </td>
                    <td>{r.workspace_name}</td>
                    <td><strong>{r.name}</strong>{r.id === project?.id ? ` (${ui("当前")})` : ""}</td>
                    <td>{ui(lifecycleLabel(r.lifecycle))}</td>
                    <td>{r.user_count}</td>
                    <td>{r.table_count}</td>
                    <td>{formatBytes(r.storage_bytes)}</td>
                    <td>{ui(r.engineering_stage)} / {ui(r.business_stage)}</td>
                    <td>{r.progress}%</td>
                    <td>{r.pending_approvals}</td>
                    <td>{r.overdue_todos}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {project?.id && <section className="panel">
        <div className="section-heading">
          <h3>{ui("一键项目执行简报")}</h3>
          {briefing && (
            <div style={{ display: "flex", gap: 8 }}>
              <button
                type="button"
                className="primary"
                onClick={async () => {
                  await navigator.clipboard?.writeText(briefing.markdown);
                  notify("简报已复制到剪贴板");
                }}
              >
                {ui("复制 Markdown")}
              </button>
              <a
                className="button"
                href={`data:text/markdown;charset=utf-8,${encodeURIComponent(briefing.markdown)}`}
                download={`${briefing.project_name}-简报.md`}
              >
                {ui("下载 .md 文件")}
              </a>
            </div>
          )}
        </div>
        {briefErr && <ErrorBox message={briefErr} />}
        {!briefing && !briefErr && <Loading />}
        {briefing && (
          <>
            <p className="help">
              {ui("完成率")}：{briefing.progress}% · {ui("工作工期")}：{briefing.work_duration} {ui("天")} · {ui("关键作业")}：{briefing.critical_count} · {ui("待审批")}：{briefing.pending_approvals}
            </p>
            <textarea readOnly rows={11} style={{ width: "100%", fontFamily: "monospace", fontSize: 12 }} value={briefing.markdown} />
          </>
        )}
      </section>}

      {project?.id && <section className="panel">
        <div className="section-heading">
          <h3>{ui("Ontology 动作影响与不变量评估")}</h3>
        </div>
        <p className="help">
          {ontologyObjects.length
            ? ui("已载入当前项目已启用的业务对象与关联关系，评估动作的前置校验、单位/币种/闭环不变量与下游影响链。")
            : ui("当前项目暂未启用自定义业务对象，以下使用标准 Ontology 对象链示例进行评估演示。")}
        </p>
        <div className="gantt-settings-fields">
          <label>
            {ui("目标业务对象")}
            <select value={selectedTarget?.id || ""} onChange={(e) => setTargetId(e.target.value)}>
              {effectiveObjects.map((o: any) => (
                <option key={o.id} value={o.id}>
                  {o.objectType} · {o.title} (v{o.version})
                </option>
              ))}
            </select>
          </label>
          <label>
            {ui("评估动作类型")}
            <select value={actionType} onChange={(e) => setActionType(e.target.value as any)}>
              <option value="delay_object">{ui("工期/交付延误 (delay_object)")}</option>
              <option value="block_object">{ui("阻断标记 (block_object)")}</option>
              <option value="close_object">{ui("闭环检查 (close_object)")}</option>
              <option value="transfer_value">{ui("跨对象数值传递 (transfer_value)")}</option>
            </select>
          </label>
          <label>
            {ui("校验单位（可选）")}
            <input value={unit} placeholder="如：台 / 米" onChange={(e) => setUnit(e.target.value)} />
          </label>
          <label>
            {ui("校验币种（可选）")}
            <input value={currency} placeholder="如：CNY / USD" onChange={(e) => setCurrency(e.target.value)} />
          </label>
          <button type="button" className="primary" disabled={impactBusy} onClick={() => void evaluateImpact()}>
            {ui(impactBusy ? "评估中…" : "运行 Ontology 影响评估")}
          </button>
        </div>
        {impactErr && <ErrorBox message={impactErr} />}
        {impact && (
          <div style={{ marginTop: 12 }}>
            <p className="help">
              <strong>{impact.allowed ? ui("校验通过（允许执行）") : ui("校验阻断（存在前置或语义不变量冲突）")}</strong> · {impact.provenanceSummary}
            </p>
            {impact.preconditionErrors?.length > 0 && <ErrorBox message={impact.preconditionErrors.join("；")} />}
            {impact.invariantViolations?.length > 0 && (
              <ErrorBox message={impact.invariantViolations.map((v: any) => `[${v.rule}] ${v.detail}`).join("；")} />
            )}
            <div className="grid-scroll">
              <table className="data-grid">
                <thead>
                  <tr>
                    <th>{ui("层级")}</th>
                    <th>{ui("上游对象")}</th>
                    <th>{ui("语义关系")}</th>
                    <th>{ui("受影响下游对象")}</th>
                    <th>{ui("严重度")}</th>
                  </tr>
                </thead>
                <tbody>
                  {impact.impactChain.map((c: any, idx: number) => (
                    <tr key={idx}>
                      <td>L{c.depth}</td>
                      <td>{c.fromId}</td>
                      <td>{c.relation}</td>
                      <td>{c.toType} · {c.toTitle}</td>
                      <td>{c.severity}</td>
                    </tr>
                  ))}
                  {!impact.impactChain.length && (
                    <tr>
                      <td colSpan={5}>{ui("无下游关联影响对象")}</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>}
    </div>
  );
}
