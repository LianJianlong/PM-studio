export type RaciCode = "" | "R" | "A" | "S" | "C" | "I";
export type RaciScopeType = "internal" | "external";

export interface RaciRoleCol {
  id: string;
  name: string;
  org?: string;
}

export interface RaciTaskRow {
  id: string;
  code: string;
  name: string;
  cells: Record<string, RaciCode>;
}

export interface RaciValidationIssue {
  rowId: string;
  code: string;
  name: string;
  issues: string[];
}

export const RACI_BASE_CODES: Array<{ code: Exclude<RaciCode, "">; label: string; desc: string }> = [
  { code: "R", label: "R 执行", desc: "具体执行该项工作" },
  { code: "A", label: "A 主责", desc: "最终审批与唯一兜底负责人" },
  { code: "S", label: "S 协助", desc: "可选：提供协助或资源支持" },
  { code: "C", label: "C 咨询", desc: "执行前需征询意见" },
  { code: "I", label: "I 知会", desc: "结果完成后同步知会" },
];

export function allowedRaciCodes(includeSupport: boolean): Exclude<RaciCode, "">[] {
  return includeSupport ? ["R", "A", "S", "C", "I"] : ["R", "A", "C", "I"];
}

export function validateRaciMatrix(
  roles: RaciRoleCol[],
  rows: RaciTaskRow[],
  includeSupport: boolean,
): {
  validRows: number;
  issues: RaciValidationIssue[];
  roleCounts: Record<string, Record<Exclude<RaciCode, "">, number>>;
} {
  const roleIds = new Set(roles.map((r) => r.id));
  const roleCounts: Record<string, Record<Exclude<RaciCode, "">, number>> = {};
  for (const r of roles) {
    roleCounts[r.id] = { R: 0, A: 0, S: 0, C: 0, I: 0 };
  }

  const issues: RaciValidationIssue[] = [];
  let validRows = 0;

  for (const row of rows) {
    let countR = 0;
    let countA = 0;
    let hasDisallowedS = false;

    for (const [roleId, val] of Object.entries(row.cells || {})) {
      if (!roleIds.has(roleId) || !val) continue;
      if (val === "R") countR++;
      if (val === "A") countA++;
      if (val === "S" && !includeSupport) hasDisallowedS = true;
      if (roleCounts[roleId] && ["R", "A", "S", "C", "I"].includes(val)) {
        roleCounts[roleId][val as Exclude<RaciCode, "">]++;
      }
    }

    const rowIssues: string[] = [];
    if (countR === 0) rowIssues.push("缺少执行人 R");
    if (countA === 0) rowIssues.push("缺少主责人 A");
    if (countA > 1) rowIssues.push(`存在 ${countA} 个 A（应唯一）`);
    if (hasDisallowedS) rowIssues.push("未启用 S（协助）选项");

    if (rowIssues.length) {
      issues.push({ rowId: row.id, code: row.code, name: row.name, issues: rowIssues });
    } else {
      validRows++;
    }
  }

  return { validRows, issues, roleCounts };
}

export function raciToCsv(name: string, roles: RaciRoleCol[], rows: RaciTaskRow[]): string {
  const esc = (v: unknown) => {
    const s = String(v ?? "");
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const header = ["编码", "工作项 / 交付物", ...roles.map((r) => (r.org ? `${r.name} (${r.org})` : r.name))];
  const lines = [
    `# ${name}`,
    header.map(esc).join(","),
    ...rows.map((row) => [row.code, row.name, ...roles.map((r) => row.cells?.[r.id] || "")].map(esc).join(",")),
  ];
  return "\uFEFF" + lines.join("\r\n");
}
