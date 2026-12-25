import test from "node:test";
import assert from "node:assert/strict";
import { schedule, type Activity } from "../server/schedule.ts";
import { cpmReport } from "../shared/cpm-report.ts";
import { wbsSummaries, inspectSchedule } from "../shared/plan-inspection.ts";
import { validateActivityPlanning } from "../shared/p6-planning.ts";
import { naturalCalendar } from "../shared/project-calendar.ts";

test("P6 progressed_logic: retained logic holds remaining work, progress override ignores unfinished predecessors", () => {
  const activities: Activity[] = [
    { id: "A", code: "A", name: "前置作业", duration: 10, progress: 20, remaining_duration: 8, actual_start: "2026-11-01", predecessors: [] },
    { id: "B", code: "B", name: "乱序后继", duration: 6, progress: 50, remaining_duration: 3, actual_start: "2026-11-03", predecessors: [{ id: "A", type: "FS", lag: 0 }] },
  ];
  const retained = schedule(activities, naturalCalendar, "2026-11-01", "duration", {
    data_date: "2026-11-05",
    forecast_remaining: true,
    progressed_logic: "retained",
  });
  const bRetained = retained.activities.find((x) => x.id === "B")!;
  // Data date = Nov 5 (offset 4), A finishes at 4 + 8 = 12, so B's remaining 3 days finish at 15.
  assert.equal(bRetained.work_ef, 15);

  const override = schedule(activities, naturalCalendar, "2026-11-01", "duration", {
    data_date: "2026-11-05",
    forecast_remaining: true,
    progressed_logic: "override",
  });
  const bOverride = override.activities.find((x) => x.id === "B")!;
  // Under Progress Override, B's remaining 3 days run directly from data date (offset 4) -> 7.
  assert.equal(bOverride.work_ef, 7);
  const report = cpmReport(override);
  assert.equal(report.relationships[0].overridden, true);
  assert.equal(report.relationships[0].driving, false);
  assert.equal(report.relationships[0].violated, false);
  assert.equal(report.relationships[0].historical_conflict, true);
});

test("completed activities have zero free float and are never marked critical or pushed to negative float", () => {
  const activities: Activity[] = [
    { id: "A", code: "A", name: "已完成前置", duration: 4, progress: 100, remaining_duration: 0, actual_start: "2026-11-01", actual_finish: "2026-11-04", predecessors: [] },
    { id: "B", code: "B", name: "进行中后继", duration: 8, progress: 25, remaining_duration: 6, actual_start: "2026-11-05", predecessors: [{ id: "A", type: "FS", lag: 0 }] },
    { id: "C", code: "C", name: "已完工独立支路", duration: 2, progress: 100, remaining_duration: 0, actual_start: "2026-11-01", actual_finish: "2026-11-02", predecessors: [] },
  ];
  const res = schedule(activities, naturalCalendar, "2026-11-01", "duration", {
    data_date: "2026-11-07",
    forecast_remaining: true,
    must_finish_by: "2026-11-08",
  });
  const a = res.activities.find((x) => x.id === "A")!;
  const c = res.activities.find((x) => x.id === "C")!;
  const b = res.activities.find((x) => x.id === "B")!;
  assert.equal(a.free_float, 0);
  assert.equal(a.float, 0);
  assert.equal(a.critical, false);
  assert.equal(c.free_float, 0);
  assert.equal(c.critical, false);
  assert.equal(b.critical, true);
});

test("wbsSummaries ignores unresolved LOE spans when computing WBS start/finish", () => {
  const nodes = [{ id: "w1", parent_id: null }];
  const acts = [
    { id: "a1", es: 10, ef: 15, duration: 5, progress: 40, activity_type: "任务", custom_data: { wbs: ["w1"] } },
    { id: "loe1", es: 0, ef: 0, duration: 0, progress: 0, activity_type: "LOE持续性作业", loe_resolved: false, custom_data: { wbs: ["w1"] } },
  ];
  const summary = wbsSummaries(nodes, acts).get("w1");
  assert.equal(summary.es, 10);
  assert.equal(summary.ef, 15);
  assert.equal(summary.progress, 40);
});

test("WBS汇总 activity type derives span from same-WBS activities without driving critical path", () => {
  const activities: Activity[] = [
    { id: "A", code: "A", name: "土建1", duration: 5, progress: 0, activity_type: "任务", custom_data: { wbs: ["w1"] }, predecessors: [] },
    { id: "B", code: "B", name: "土建2", duration: 7, progress: 0, activity_type: "任务", custom_data: { wbs: ["w1"] }, predecessors: [{ id: "A", type: "FS", lag: 0 }] },
    { id: "WS", code: "WS", name: "WBS汇总", duration: 0, progress: 0, activity_type: "WBS汇总", custom_data: { wbs: ["w1"] }, predecessors: [] },
  ];
  const res = schedule(activities, naturalCalendar, "2026-11-01");
  const ws = res.activities.find((x) => x.id === "WS") as any;
  assert.equal(ws.work_es, 0);
  assert.equal(ws.work_ef, 12);
  assert.equal(ws.duration, 12);
  assert.equal(ws.critical, false);
  assert.equal(ws.non_driving, true);
  assert.equal(ws.loe_resolved, true);
  assert.throws(() => validateActivityPlanning({ activity_type: "WBS汇总", constraint_type: "开始不早于", constraint_date: "2026-11-05" }), /WBS汇总不使用日期约束/);
});

test("inspectSchedule flags atypical milestone and non-driving relationship types", () => {
  const activities: Activity[] = [
    { id: "M1", code: "M1", name: "开工里程碑", duration: 0, progress: 0, activity_type: "开始里程碑", predecessors: [] },
    { id: "A", code: "A", name: "主体施工", duration: 5, progress: 0, activity_type: "任务", predecessors: [{ id: "M1", type: "FF", lag: 0 }] },
  ];
  const res = schedule(activities, naturalCalendar, "2026-11-01");
  const check = inspectSchedule(res);
  assert.ok(check.items.some((i) => i.message.includes("开始里程碑") && i.message.includes("FF")));
});
