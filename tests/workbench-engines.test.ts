import test from "node:test";
import assert from "node:assert/strict";
import { exportMsProjectXml, exportPrimaveraXer, parseMsProjectXml, parsePrimaveraXer } from "../shared/plan-exchange.ts";
import { simulateResourceLeveling } from "../shared/resource-leveling.ts";
import { simulatePertMonteCarlo } from "../shared/pert-simulation.ts";

test("Primavera XER and MS Project XML export/parse roundtrip", () => {
  const acts = [
    { id: "1", code: "A10", name: "基础开挖", duration: 5, progress: 50, activity_type: "任务", es: 0, ef: 5, predecessors: [] },
    { id: "2", code: "M20", name: "基础验收", duration: 0, progress: 0, activity_type: "完成里程碑", es: 5, ef: 5, predecessors: [{ id: "1", type: "FS" as const, lag: 1 }] },
  ];
  const xer = exportPrimaveraXer("测试项目", "2026-11-01", 8, acts);
  const parsedXer = parsePrimaveraXer(xer, 8);
  assert.equal(parsedXer.activities.length, 2);
  assert.equal(parsedXer.activities[0].code, "A10");
  assert.equal(parsedXer.activities[0].duration, 5);
  assert.equal(parsedXer.activities[1].activity_type, "完成里程碑");
  assert.equal(parsedXer.dependencies[0].lag, 1);

  const xml = exportMsProjectXml("测试项目", "2026-11-01", 8, acts);
  const parsedXml = parseMsProjectXml(xml, 8);
  assert.equal(parsedXml.activities.length, 2);
  assert.equal(parsedXml.activities[0].code, "A10");
  assert.equal(parsedXml.dependencies[0].type, "FS");
  assert.equal(parsedXml.dependencies[0].lag, 1);
});

test("simulateResourceLeveling delays non-critical activity to resolve daily overload", () => {
  const res = simulateResourceLeveling([
    {
      id: "A", code: "A", name: "关键作业", es: 0, ef: 4, float: 0, predecessors: [],
      allocations: [{ resource_id: "r1", resource_name: "塔吊", daily_units: 1, capacity: 1 }],
    },
    {
      id: "B", code: "B", name: "并行非关键作业", es: 0, ef: 2, float: 2, predecessors: [],
      allocations: [{ resource_id: "r1", resource_name: "塔吊", daily_units: 1, capacity: 1 }],
    },
  ]);
  assert.equal(res.overloaded_days_before, 2);
  assert.equal(res.overloaded_days_after, 0);
  assert.equal(res.shifts.length, 1);
  assert.equal(res.shifts[0].code, "B");
  assert.equal(res.shifts[0].after_es, 4);
});

test("simulatePertMonteCarlo produces ordered P50/P80/P90 percentiles and risk drivers", () => {
  const res = simulatePertMonteCarlo([
    { id: "A", code: "A", name: "设计", duration: 10, predecessors: [] },
    { id: "B", code: "B", name: "施工", duration: 20, predecessors: [{ id: "A", type: "FS", lag: 0 }] },
  ], { iterations: 300, seed: 42 });
  assert.equal(res.deterministic_duration, 30);
  assert.ok(res.p50_duration <= res.p80_duration);
  assert.ok(res.p80_duration <= res.p90_duration);
  assert.equal(res.risk_drivers.length, 2);
  assert.equal(res.risk_drivers[0].criticality_pct, 100);
});
