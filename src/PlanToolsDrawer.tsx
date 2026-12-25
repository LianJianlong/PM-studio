import { useState } from "react";
import { api, ErrorBox, Loading, useApp } from "./lib";
import { translateUiValue as ui } from "./i18n";

export default function PlanToolsDrawer() {
  const { project } = useApp();
  const [leveling, setLeveling] = useState<any>(null);
  const [levelBusy, setLevelBusy] = useState(false);
  const [levelErr, setLevelErr] = useState("");

  const [pert, setPert] = useState<any>(null);
  const [pertBusy, setPertBusy] = useState(false);
  const [pertErr, setPertErr] = useState("");
  const [optFactor, setOptFactor] = useState(0.85);
  const [pessFactor, setPessFactor] = useState(1.3);

  const [importPreview, setImportPreview] = useState<any>(null);
  const [importErr, setImportErr] = useState("");

  async function runLeveling() {
    setLevelBusy(true);
    setLevelErr("");
    try {
      setLeveling(await api(`/projects/${project.id}/resource-leveling-preview`, "POST", {}));
    } catch (e) {
      setLevelErr((e as Error).message);
    } finally {
      setLevelBusy(false);
    }
  }

  async function runPert() {
    setPertBusy(true);
    setPertErr("");
    try {
      setPert(
        await api(`/projects/${project.id}/pert-simulation`, "POST", {
          iterations: 500,
          optimisticFactor: optFactor,
          pessimisticFactor: pessFactor,
        }),
      );
    } catch (e) {
      setPertErr((e as Error).message);
    } finally {
      setPertBusy(false);
    }
  }

  async function handleExchangeFile(file: File | undefined) {
    if (!file) return;
    setImportErr("");
    setImportPreview(null);
    try {
      const text = await file.text();
      const format = file.name.toLowerCase().endsWith(".xml") ? "xml" : "xer";
      setImportPreview(await api(`/projects/${project.id}/plan-import-preview`, "POST", { format, content: text }));
    } catch (e) {
      setImportErr((e as Error).message);
    }
  }

  return (
    <>
      <details>
        <summary>{ui("资源过载自动调平试算")}</summary>
        <p className="help">{ui("按总浮时降序优先推迟非关键作业以消除资源峰值超限（纯试算建议，不修改原计划）。")}</p>
        <button type="button" disabled={levelBusy} onClick={() => void runLeveling()}>
          {ui(levelBusy ? "正在试算…" : "运行资源调平试算")}
        </button>
        {levelErr && <ErrorBox message={levelErr} />}
        {levelBusy && <Loading />}
        {leveling && (
          <div className="plan-inspection-scroll">
            <p className="help">
              {ui("工期变化")}：{leveling.before_duration} → {leveling.after_duration} {ui("天")} · {ui("峰值负荷比")}：{leveling.before_peak_ratio} → {leveling.after_peak_ratio} · {ui("超限人天")}：{leveling.overloaded_days_before} → {leveling.overloaded_days_after}
            </p>
            <table className="data-grid">
              <thead>
                <tr>
                  <th>{ui("作业编码")}</th>
                  <th>{ui("作业名称")}</th>
                  <th>{ui("原开始")}</th>
                  <th>{ui("建议开始")}</th>
                  <th>{ui("推迟天数")}</th>
                  <th>{ui("冲突资源")}</th>
                </tr>
              </thead>
              <tbody>
                {leveling.shifts.map((s: any) => (
                  <tr key={s.id}>
                    <td>{s.code}</td>
                    <td>{s.name}</td>
                    <td>{s.before_es}</td>
                    <td>{s.after_es}</td>
                    <td>+{s.delay_days}</td>
                    <td>{s.reason}</td>
                  </tr>
                ))}
                {!leveling.shifts.length && (
                  <tr>
                    <td colSpan={6}>{ui("当前资源负荷均在日容量范围内，无需推迟作业")}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </details>

      <details>
        <summary>{ui("PERT 工期风险与完工概率模拟（P50 / P80 / P90）")}</summary>
        <p className="help">{ui("基于当前 CPM 拓扑运行 500 次蒙特卡洛三角分布抽样，评估工期不确定性与关键风险驱动作业。")}</p>
        <div className="gantt-settings-fields">
          <label>
            {ui("乐观系数")}
            <input type="number" min={0.3} max={1} step={0.05} value={optFactor} onChange={(e) => setOptFactor(Number(e.target.value) || 0.85)} />
          </label>
          <label>
            {ui("悲观系数")}
            <input type="number" min={1} max={3} step={0.05} value={pessFactor} onChange={(e) => setPessFactor(Number(e.target.value) || 1.3)} />
          </label>
          <button type="button" disabled={pertBusy} onClick={() => void runPert()}>
            {ui(pertBusy ? "模拟中…" : "运行 PERT 风险模拟")}
          </button>
        </div>
        {pertErr && <ErrorBox message={pertErr} />}
        {pert && (
          <div className="plan-inspection-scroll">
            <p className="help">
              {ui("确定性工期")}：{pert.deterministic_duration} · {ui("期望均值")}：{pert.mean_duration}（σ={pert.std_dev}） · <strong>P50={pert.p50_duration}</strong> · <strong>P80={pert.p80_duration}</strong> · <strong>P90={pert.p90_duration}</strong>（{ui("范围")} {pert.min_duration}–{pert.max_duration}）
            </p>
            <table className="data-grid">
              <thead>
                <tr>
                  <th>{ui("作业编码")}</th>
                  <th>{ui("作业名称")}</th>
                  <th>{ui("关键性概率")}</th>
                  <th>{ui("模拟平均工期")}</th>
                </tr>
              </thead>
              <tbody>
                {pert.risk_drivers.map((r: any) => (
                  <tr key={r.id}>
                    <td>{r.code}</td>
                    <td>{r.name}</td>
                    <td>{r.criticality_pct}%</td>
                    <td>{r.mean_duration}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </details>

      <details>
        <summary>{ui("计划互通：Primavera XER / MS Project XML 导出与导入预览")}</summary>
        <div className="gantt-settings-fields">
          <a className="button" href={`/api/projects/${project.id}/plan-export?format=xer`} download>
            {ui("导出 Primavera .xer")}
          </a>
          <a className="button" href={`/api/projects/${project.id}/plan-export?format=xml`} download>
            {ui("导出 MS Project .xml")}
          </a>
          <label>
            {ui("解析预览外部计划 (.xer / .xml)")}
            <input type="file" accept=".xer,.xml" onChange={(e) => void handleExchangeFile(e.target.files?.[0])} />
          </label>
        </div>
        {importErr && <ErrorBox message={importErr} />}
        {importPreview && (
          <div className="plan-inspection-scroll">
            <p className="help">
              {ui("解析成功")}：{importPreview.activity_count} {ui("项作业")} · {importPreview.dependency_count} {ui("条逻辑关系")}
            </p>
            <table className="data-grid">
              <thead>
                <tr>
                  <th>{ui("编码")}</th>
                  <th>{ui("作业名称")}</th>
                  <th>{ui("类型")}</th>
                  <th>{ui("工期（天）")}</th>
                  <th>{ui("完成率")}</th>
                </tr>
              </thead>
              <tbody>
                {importPreview.activities.slice(0, 30).map((a: any, idx: number) => (
                  <tr key={idx}>
                    <td>{a.code}</td>
                    <td>{a.name}</td>
                    <td>{a.activity_type}</td>
                    <td>{a.duration}</td>
                    <td>{a.progress}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </details>
    </>
  );
}
