import { Router } from "express";
import ExcelJS from "exceljs";
import { z } from "zod";
import { access, canManage, operationAllowed, requireThat } from "./auth.ts";
import { pool, uid, audit, tx, requestTransaction } from "./db.ts";
import { id } from "./validation.ts";
import { allowedRaciCodes, RACI_BASE_CODES, validateRaciMatrix } from "../shared/raci.ts";

export const raciRoutes = Router();

const roleCol = z.object({
  id: z.string().trim().min(1).max(80),
  name: z.string().trim().min(1).max(120),
  org: z.string().trim().max(120).optional(),
});

const raciCell = z.enum(["", "R", "A", "S", "C", "I"]);

const taskRow = z.object({
  id: z.string().trim().min(1).max(80),
  code: z.string().trim().max(60).default(""),
  name: z.string().trim().min(1).max(200),
  cells: z.record(z.string(), raciCell).default({}),
});

const matrixPayload = z.object({
  name: z.string().trim().min(1).max(120),
  scope_type: z.enum(["internal", "external"]).default("internal"),
  include_support: z.boolean().default(false),
  roles: z.array(roleCol).max(60).default([]),
  rows: z.array(taskRow).max(300).default([]),
});

function sanitizeRows(rows: z.infer<typeof taskRow>[], includeSupport: boolean) {
  if (includeSupport) return rows;
  return rows.map((row) => ({
    ...row,
    cells: Object.fromEntries(Object.entries(row.cells).map(([k, v]) => [k, v === "S" ? "" : v])),
  }));
}

raciRoutes.get("/projects/:project/raci-matrices", async (req, res) => {
  const a = await access(req.user.id, id.parse(req.params.project));
  const [matrices, depts, members, acts] = await Promise.all([
    pool.query(
      "SELECT id, project_id, name, scope_type, include_support, roles, rows, version, created_at, updated_at FROM project_raci_matrices WHERE project_id=$1 ORDER BY updated_at DESC, id DESC",
      [a.id],
    ),
    pool.query("SELECT id, name FROM departments WHERE project_id=$1 ORDER BY name", [a.id]),
    pool.query(
      `SELECT DISTINCT u.id, u.name, u.username
       FROM users u
       WHERE u.active AND (
         EXISTS(SELECT 1 FROM memberships m WHERE m.project_id=$1 AND m.user_id=u.id)
         OR EXISTS(SELECT 1 FROM workspace_members wm WHERE wm.workspace_id=$2 AND wm.user_id=u.id AND wm.role='owner')
       )
       ORDER BY u.name LIMIT 100`,
      [a.id, a.workspace_id],
    ),
    pool.query("SELECT id, code, name FROM activities WHERE project_id=$1 ORDER BY code LIMIT 200", [a.id]),
  ]);

  res.json({
    can_edit: a.lifecycle === "active" && a.workspace_lifecycle === "active" && (canManage(a) || operationAllowed(a, "$data", "update")),
    matrices: matrices.rows,
    suggestions: {
      departments: depts.rows,
      members: members.rows,
      activities: acts.rows,
    },
  });
});

raciRoutes.post("/projects/:project/raci-matrices", async (req, res) => {
  const project = id.parse(req.params.project);
  const b = matrixPayload.parse(req.body);
  const result = await tx((c) =>
    requestTransaction.run(c, async () => {
      const a = await access(req.user.id, project, c);
      requireThat(a.lifecycle === "active" && a.workspace_lifecycle === "active", 409, "空间或项目非活动状态");
      requireThat(canManage(a) || operationAllowed(a, "$data", "create"), 403, "没有创建 RACI 矩阵的权限");
      const key = uid();
      const rows = sanitizeRows(b.rows, b.include_support);
      const inserted = (
        await c.query(
          "INSERT INTO project_raci_matrices(id, project_id, name, scope_type, include_support, roles, rows, created_by, updated_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$8) RETURNING *",
          [key, a.id, b.name, b.scope_type, b.include_support, JSON.stringify(b.roles), JSON.stringify(rows), req.user.id],
        )
      ).rows[0];
      await audit(c, a.workspace_id, req.user.id, "raci.create", key, { name: b.name, scope_type: b.scope_type });
      return inserted;
    }),
  );
  res.json(result);
});

raciRoutes.put("/projects/:project/raci-matrices/:id", async (req, res) => {
  const project = id.parse(req.params.project);
  const matrixId = id.parse(req.params.id);
  const b = matrixPayload.extend({ expected_version: z.number().int().positive() }).parse(req.body);
  const result = await tx((c) =>
    requestTransaction.run(c, async () => {
      const a = await access(req.user.id, project, c);
      requireThat(a.lifecycle === "active" && a.workspace_lifecycle === "active", 409, "空间或项目非活动状态");
      requireThat(canManage(a) || operationAllowed(a, "$data", "update"), 403, "没有修改 RACI 矩阵的权限");
      const rows = sanitizeRows(b.rows, b.include_support);
      const updated = (
        await c.query(
          "UPDATE project_raci_matrices SET name=$3, scope_type=$4, include_support=$5, roles=$6, rows=$7, version=version+1, updated_by=$8, updated_at=now() WHERE id=$1 AND project_id=$2 AND version=$9 RETURNING *",
          [matrixId, a.id, b.name, b.scope_type, b.include_support, JSON.stringify(b.roles), JSON.stringify(rows), req.user.id, b.expected_version],
        )
      ).rows[0];
      requireThat(updated, 409, "RACI 矩阵已被他人修改或不存在，请刷新后重试");
      await audit(c, a.workspace_id, req.user.id, "raci.update", matrixId, { name: b.name, version: updated.version });
      return updated;
    }),
  );
  res.json(result);
});

const CELL_PALETTE: Record<string, { fill: string; font: string }> = {
  R: { fill: "FFD1FAE5", font: "FF065F46" },
  A: { fill: "FFFFE4E6", font: "FF9F1239" },
  S: { fill: "FFE0F2FE", font: "FF075985" },
  C: { fill: "FFFEF3C7", font: "FF92400E" },
  I: { fill: "FFF3E8FF", font: "FF6B21A8" },
};

const displayLen = (s: string) =>
  [...String(s || "")].reduce((n, ch) => n + (ch.charCodeAt(0) > 255 ? 2 : 1), 0);

export async function buildRaciWorkbook(
  projectName: string,
  payload: z.infer<typeof matrixPayload>,
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Project Studio";
  wb.created = new Date();

  const includeSupport = Boolean(payload.include_support);
  const rows = sanitizeRows(payload.rows, includeSupport);
  const roles = payload.roles;
  const codes = allowedRaciCodes(includeSupport);
  const validation = validateRaciMatrix(roles, rows, includeSupport);
  const issueByRow = new Map(validation.issues.map((i) => [i.rowId, i.issues]));

  const ws = wb.addWorksheet("RACI责任矩阵", {
    views: [{ state: "frozen", xSplit: 2, ySplit: 4 }],
    pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });

  const totalCols = Math.max(4, roles.length + 3);
  const thinBorder: Partial<ExcelJS.Borders> = {
    top: { style: "thin", color: { argb: "FFC9DAD6" } },
    left: { style: "thin", color: { argb: "FFC9DAD6" } },
    bottom: { style: "thin", color: { argb: "FFC9DAD6" } },
    right: { style: "thin", color: { argb: "FFC9DAD6" } },
  };

  // Row 1: Title
  ws.mergeCells(1, 1, 1, totalCols);
  const titleCell = ws.getCell(1, 1);
  titleCell.value = payload.name || "RACI 责任矩阵";
  titleCell.font = { name: "PingFang SC", size: 15, bold: true, color: { argb: "FFFFFFFF" } };
  titleCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F4C46" } };
  titleCell.alignment = { vertical: "middle", horizontal: "center" };
  ws.getRow(1).height = 34;

  // Row 2: Subtitle / Metadata
  ws.mergeCells(2, 1, 2, totalCols);
  const metaCell = ws.getCell(2, 1);
  const scopeLabel = payload.scope_type === "external" ? "外部单位分工" : "项目内部分工";
  const modeLabel = includeSupport ? "RASCI（含协助 S）" : "标准 RACI";
  metaCell.value = `项目：${projectName}  ｜  类型：${scopeLabel}  ｜  模式：${modeLabel}  ｜  合规行：${validation.validRows}/${rows.length}  ｜  导出日期：${new Date().toISOString().slice(0, 10)}`;
  metaCell.font = { name: "PingFang SC", size: 10, color: { argb: "FF1F4A42" } };
  metaCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEDF7F4" } };
  metaCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  ws.getRow(2).height = 24;

  // Row 3: Legend bar
  ws.getRow(3).height = 22;
  const legendItems = RACI_BASE_CODES.filter((c) => c.code !== "S" || includeSupport);
  legendItems.forEach((item, idx) => {
    const colIdx = Math.min(idx + 1, totalCols);
    const cell = ws.getCell(3, colIdx);
    cell.value = `${item.label}`;
    const pal = CELL_PALETTE[item.code];
    cell.font = { name: "PingFang SC", size: 9.5, bold: true, color: { argb: pal.font } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: pal.fill } };
    cell.alignment = { vertical: "middle", horizontal: "center" };
    cell.border = thinBorder;
  });

  // Row 4: Table Header
  const headers = [
    "编码",
    "工作项 / 交付物",
    ...roles.map((r) => (r.org ? `${r.name}\n(${r.org})` : r.name)),
    "规则检查",
  ];
  const headerRow = ws.getRow(4);
  headerRow.height = 32;
  headers.forEach((h, i) => {
    const c = headerRow.getCell(i + 1);
    c.value = h;
    c.font = { name: "PingFang SC", size: 10.5, bold: true, color: { argb: "FFFFFFFF" } };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF16685D" } };
    c.alignment = { vertical: "middle", horizontal: i === 1 ? "left" : "center", wrapText: true };
    c.border = thinBorder;
  });

  // Data rows
  rows.forEach((row, rIdx) => {
    const excelRow = ws.getRow(5 + rIdx);
    const zebra = rIdx % 2 === 1 ? "FFF7FBFA" : "FFFFFFFF";
    const rowIssues = issueByRow.get(row.id) || [];

    const codeCell = excelRow.getCell(1);
    codeCell.value = row.code || "—";
    codeCell.alignment = { vertical: "middle", horizontal: "center" };
    codeCell.font = { name: "PingFang SC", size: 10, color: { argb: "FF334155" } };
    codeCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: zebra } };
    codeCell.border = thinBorder;

    const nameCell = excelRow.getCell(2);
    nameCell.value = row.name;
    nameCell.alignment = { vertical: "middle", horizontal: "left", wrapText: true };
    nameCell.font = { name: "PingFang SC", size: 10, bold: true, color: { argb: "FF0F172A" } };
    nameCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: zebra } };
    nameCell.border = thinBorder;

    roles.forEach((role, cIdx) => {
      const val = row.cells?.[role.id] || "";
      const cell = excelRow.getCell(3 + cIdx);
      cell.value = val || "—";
      cell.alignment = { vertical: "middle", horizontal: "center" };
      const pal = val ? CELL_PALETTE[val] : null;
      cell.font = { name: "PingFang SC", size: 10.5, bold: !!pal, color: { argb: pal ? pal.font : "FF94A3B8" } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: pal ? pal.fill : zebra } };
      cell.border = thinBorder;
    });

    const checkCell = excelRow.getCell(3 + roles.length);
    checkCell.value = rowIssues.length ? rowIssues.join("；") : "✓ 合规";
    checkCell.alignment = { vertical: "middle", horizontal: "left", wrapText: true };
    checkCell.font = { name: "PingFang SC", size: 9.5, bold: !rowIssues.length, color: { argb: rowIssues.length ? "FFB91C1C" : "FF065F46" } };
    checkCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: rowIssues.length ? "FFFEF2F2" : zebra } };
    checkCell.border = thinBorder;

    excelRow.height = Math.max(24, Math.ceil(displayLen(row.name) / 36) * 16 + 8);
  });

  // Summary footer row
  const footIdx = 5 + rows.length;
  const footRow = ws.getRow(footIdx);
  footRow.height = 28;
  ws.mergeCells(footIdx, 1, footIdx, 2);
  const footLabel = footRow.getCell(1);
  footLabel.value = "角色 / 单位负荷汇总";
  footLabel.font = { name: "PingFang SC", size: 10, bold: true, color: { argb: "FF1F4A42" } };
  footLabel.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE6F2EF" } };
  footLabel.alignment = { vertical: "middle", horizontal: "center" };
  footRow.getCell(1).border = thinBorder;
  footRow.getCell(2).border = thinBorder;

  roles.forEach((role, idx) => {
    const counts = validation.roleCounts[role.id];
    const c = footRow.getCell(3 + idx);
    c.value = codes.map((k) => `${k}:${counts?.[k] || 0}`).join("  ");
    c.font = { name: "PingFang SC", size: 9.5, bold: true, color: { argb: "FF1F4A42" } };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE6F2EF" } };
    c.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    c.border = thinBorder;
  });
  const footEnd = footRow.getCell(3 + roles.length);
  footEnd.value = `合规 ${validation.validRows} / ${rows.length}`;
  footEnd.font = { name: "PingFang SC", size: 9.5, bold: true, color: { argb: "FF1F4A42" } };
  footEnd.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE6F2EF" } };
  footEnd.alignment = { vertical: "middle", horizontal: "center" };
  footEnd.border = thinBorder;

  // Auto-fit column widths
  ws.getColumn(1).width = Math.max(12, Math.min(18, ...rows.map((r) => displayLen(r.code) + 4)));
  ws.getColumn(2).width = Math.max(28, Math.min(48, ...rows.map((r) => displayLen(r.name) + 4)));
  roles.forEach((role, idx) => {
    ws.getColumn(3 + idx).width = Math.max(16, Math.min(26, displayLen(role.name) + 4, displayLen(role.org || "") + 6));
  });
  ws.getColumn(3 + roles.length).width = 26;

  // Sheet 2: Workload & Role Definitions
  const ws2 = wb.addWorksheet("负荷统计与说明");
  ws2.addRow(["角色 / 单位", "所属组织", ...codes, "合计"]);
  const h2 = ws2.getRow(1);
  h2.height = 26;
  h2.eachCell((cell) => {
    cell.font = { name: "PingFang SC", size: 10.5, bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF16685D" } };
    cell.alignment = { vertical: "middle", horizontal: "center" };
    cell.border = thinBorder;
  });
  roles.forEach((role) => {
    const c = validation.roleCounts[role.id];
    const sum = codes.reduce((acc, k) => acc + (c?.[k] || 0), 0);
    const r = ws2.addRow([role.name, role.org || "—", ...codes.map((k) => c?.[k] || 0), sum]);
    r.height = 22;
    r.eachCell((cell, colNum) => {
      cell.font = { name: "PingFang SC", size: 10 };
      cell.alignment = { vertical: "middle", horizontal: colNum <= 2 ? "left" : "center" };
      cell.border = thinBorder;
    });
  });
  ws2.addRow([]);
  const legendStart = ws2.rowCount + 1;
  ws2.addRow(["标识", "含义", "说明"]);
  ws2.getRow(legendStart).eachCell((cell) => {
    cell.font = { name: "PingFang SC", size: 10, bold: true };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEDF7F4" } };
    cell.border = thinBorder;
  });
  legendItems.forEach((item) => {
    const r = ws2.addRow([item.code, item.label, item.desc]);
    const pal = CELL_PALETTE[item.code];
    r.getCell(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: pal.fill } };
    r.getCell(1).font = { name: "PingFang SC", size: 10, bold: true, color: { argb: pal.font } };
    r.eachCell((cell, i) => {
      cell.alignment = { vertical: "middle", horizontal: i === 1 ? "center" : "left" };
      cell.border = thinBorder;
    });
  });
  ws2.getColumn(1).width = 22;
  ws2.getColumn(2).width = 18;
  ws2.getColumn(3).width = 32;
  for (let i = 4; i <= 3 + codes.length; i++) ws2.getColumn(i).width = 10;

  return Buffer.from(await wb.xlsx.writeBuffer());
}

raciRoutes.post("/projects/:project/raci-matrices/export-xlsx", async (req, res) => {
  const a = await access(req.user.id, id.parse(req.params.project));
  const b = matrixPayload.parse(req.body);
  const buffer = await buildRaciWorkbook(a.name, b);
  const safeName = (b.name || "RACI矩阵").replace(/[\\/:*?"<>|]+/g, "_");
  res
    .set("Content-Disposition", `attachment; filename*=UTF-8''${encodeURIComponent(safeName + ".xlsx")}`)
    .type("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
    .send(buffer);
});

raciRoutes.delete("/projects/:project/raci-matrices/:id", async (req, res) => {
  const project = id.parse(req.params.project);
  const matrixId = id.parse(req.params.id);
  await tx((c) =>
    requestTransaction.run(c, async () => {
      const a = await access(req.user.id, project, c);
      requireThat(a.lifecycle === "active" && a.workspace_lifecycle === "active", 409, "空间或项目非活动状态");
      requireThat(canManage(a) || operationAllowed(a, "$data", "delete"), 403, "没有删除 RACI 矩阵的权限");
      const deleted = await c.query("DELETE FROM project_raci_matrices WHERE id=$1 AND project_id=$2 RETURNING name", [matrixId, a.id]);
      requireThat(deleted.rowCount, 404, "RACI 矩阵不存在");
      await audit(c, a.workspace_id, req.user.id, "raci.delete", matrixId, { name: deleted.rows[0].name });
    }),
  );
  res.json({ ok: true });
});
