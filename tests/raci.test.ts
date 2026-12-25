import test from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import { allowedRaciCodes, raciToCsv, validateRaciMatrix } from "../shared/raci.ts";
import { buildRaciWorkbook } from "../server/raci.ts";

test("RACI matrix allows optional S only when includeSupport is enabled", () => {
  assert.deepEqual(allowedRaciCodes(false), ["R", "A", "C", "I"]);
  assert.deepEqual(allowedRaciCodes(true), ["R", "A", "S", "C", "I"]);

  const roles = [
    { id: "r1", name: "设计院", org: "外部单位" },
    { id: "r2", name: "总承包方", org: "外部单位" },
    { id: "r3", name: "监理单位", org: "外部单位" },
  ];
  const rows = [
    { id: "t1", code: "D-01", name: "施工图会审", cells: { r1: "R" as const, r2: "S" as const, r3: "A" as const } },
    { id: "t2", code: "D-02", name: "设备订货", cells: { r1: "A" as const, r2: "A" as const, r3: "C" as const } },
  ];

  const withoutS = validateRaciMatrix(roles, rows, false);
  assert.equal(withoutS.validRows, 0);
  assert.ok(withoutS.issues[0].issues.some((m) => m.includes("未启用 S")));
  assert.ok(withoutS.issues[1].issues.some((m) => m.includes("缺少执行人 R")));
  assert.ok(withoutS.issues[1].issues.some((m) => m.includes("2 个 A")));

  const withS = validateRaciMatrix(roles, [rows[0]], true);
  assert.equal(withS.validRows, 1);
  assert.equal(withS.roleCounts.r2.S, 1);

  const csv = raciToCsv("外部单位矩阵", roles, [rows[0]]);
  assert.ok(csv.includes("设计院 (外部单位)"));
  assert.ok(csv.includes("D-01,施工图会审,R,S,A"));
});

test("buildRaciWorkbook creates formatted two-sheet Excel file", async () => {
  const buf = await buildRaciWorkbook("示例工程", {
    name: "外部参建单位分工矩阵",
    scope_type: "external",
    include_support: true,
    roles: [
      { id: "r1", name: "设计院", org: "外部单位" },
      { id: "r2", name: "总承包方", org: "外部单位" },
    ],
    rows: [{ id: "t1", code: "D-01", name: "施工图联合会审", cells: { r1: "R", r2: "A" } }],
  });
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf as any);
  assert.equal(wb.worksheets.length, 2);
  assert.equal(wb.worksheets[0].name, "RACI责任矩阵");
  assert.equal(wb.worksheets[1].name, "负荷统计与说明");
  assert.equal(wb.worksheets[0].getCell(1, 1).value, "外部参建单位分工矩阵");
  assert.equal(wb.worksheets[0].getCell(5, 3).value, "R");
  assert.equal(wb.worksheets[0].getCell(5, 4).value, "A");
});
