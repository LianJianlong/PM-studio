import { calendarDate } from "./project-calendar.ts";

export interface ExchangeActivity {
  id: string;
  code: string;
  name: string;
  duration: number;
  progress: number;
  activity_type?: string;
  es?: number;
  ef?: number;
  predecessors: Array<{ id: string; type: "FS" | "SS" | "FF" | "SF"; lag: number }>;
}

const xmlEscape = (v: unknown) =>
  String(v ?? "").replace(/[<>&'"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" }[c]!));

const xerClean = (v: unknown) => String(v ?? "").replace(/[\t\r\n]+/g, " ").trim();

export function exportPrimaveraXer(projectName: string, startDate: string, hoursPerDay: number, activities: ExchangeActivity[]): string {
  const byId = new Map(activities.map((a, i) => [a.id, { ...a, taskId: 1001 + i }]));
  const lines: string[] = [
    "ERMHDR\t20.12\t2026-12-25\tProjectStudio\tProjectStudio\tPMStudio\tdbx\tUTF-8",
    "%T\tPROJECT",
    "%F\tproj_id\tproj_short_name\tplan_start_date\tlast_recalc_date",
    `%R\t1\t${xerClean(projectName || "PROJECT")}\t${startDate} 08:00\t${startDate} 08:00`,
    "%T\tPROJWBS",
    "%F\twbs_id\tproj_id\twbs_short_name\twbs_name\tproj_node_flag",
    `%R\t1\t1\t${xerClean(projectName || "PROJECT")}\t${xerClean(projectName || "PROJECT")}\tY`,
    "%T\tTASK",
    "%F\ttask_id\tproj_id\twbs_id\ttask_code\ttask_name\ttask_type\ttarget_drtn_hr_cnt\tremain_drtn_hr_cnt\tphys_complete_pct\ttarget_start_date\ttarget_end_date",
  ];
  for (const a of activities) {
    const row = byId.get(a.id)!;
    const type =
      a.activity_type === "开始里程碑"
        ? "TT_Mile"
        : a.activity_type === "完成里程碑"
          ? "TT_FinMile"
          : a.activity_type === "LOE持续性作业"
            ? "TT_LOE"
            : a.activity_type === "WBS汇总"
              ? "TT_WBS"
              : "TT_Task";
    const totalHr = Math.max(0, Math.round(Number(a.duration || 0) * hoursPerDay * 100) / 100);
    const remHr = Math.max(0, Math.round(totalHr * (1 - Number(a.progress || 0) / 100) * 100) / 100);
    const sDate = calendarDate(startDate, Math.floor(Number(a.es || 0)));
    const eDate = calendarDate(startDate, Math.max(Math.floor(Number(a.es || 0)), Math.ceil(Number(a.ef || a.duration || 0))));
    lines.push(`%R\t${row.taskId}\t1\t1\t${xerClean(a.code)}\t${xerClean(a.name)}\t${type}\t${totalHr}\t${remHr}\t${Number(a.progress || 0)}\t${sDate} 08:00\t${eDate} 17:00`);
  }
  lines.push("%T\tTASKPRED", "%F\ttask_pred_id\ttask_id\tpred_task_id\tproj_id\tpred_proj_id\tpred_type\tlag_hr_cnt");
  let predSeq = 1;
  for (const a of activities) {
    const succ = byId.get(a.id)!;
    for (const d of a.predecessors || []) {
      const pred = byId.get(d.id);
      if (!pred) continue;
      const pType = `PR_${d.type}`;
      const lagHr = Math.round(Number(d.lag || 0) * hoursPerDay * 100) / 100;
      lines.push(`%R\t${predSeq++}\t${succ.taskId}\t${pred.taskId}\t1\t1\t${pType}\t${lagHr}`);
    }
  }
  lines.push("%E");
  return lines.join("\n") + "\n";
}

export function parsePrimaveraXer(text: string, hoursPerDay = 8): {
  activities: Array<{ code: string; name: string; duration: number; progress: number; activity_type: string; external_id: string }>;
  dependencies: Array<{ predecessor_code: string; successor_code: string; type: "FS" | "SS" | "FF" | "SF"; lag: number }>;
} {
  const lines = text.split(/\r?\n/);
  let table = "";
  let fields: string[] = [];
  const tasks = new Map<string, { code: string; name: string; duration: number; progress: number; activity_type: string }>();
  const rawPreds: Array<{ succ: string; pred: string; type: "FS" | "SS" | "FF" | "SF"; lag: number }> = [];

  for (const raw of lines) {
    if (!raw.trim()) continue;
    const cols = raw.split("\t");
    if (cols[0] === "%T") {
      table = cols[1] || "";
      fields = [];
    } else if (cols[0] === "%F") {
      fields = cols.slice(1);
    } else if (cols[0] === "%R" && fields.length) {
      const row: Record<string, string> = {};
      fields.forEach((f, idx) => {
        row[f] = cols[idx + 1] ?? "";
      });
      if (table === "TASK" && row.task_id) {
        const typeMap: Record<string, string> = {
          TT_Mile: "开始里程碑",
          TT_FinMile: "完成里程碑",
          TT_LOE: "LOE持续性作业",
          TT_WBS: "WBS汇总",
        };
        const hr = Number(row.target_drtn_hr_cnt || 0);
        const duration = Number.isFinite(hr) ? Math.max(0, Math.round((hr / Math.max(1, hoursPerDay)) * 100) / 100) : 0;
        const pct = Number(row.phys_complete_pct || 0);
        tasks.set(row.task_id, {
          code: (row.task_code || row.task_id).slice(0, 60),
          name: (row.task_name || row.task_code || row.task_id).slice(0, 200),
          duration,
          progress: Number.isFinite(pct) ? Math.min(100, Math.max(0, pct)) : 0,
          activity_type: typeMap[row.task_type] || "任务",
        });
      } else if (table === "TASKPRED" && row.task_id && row.pred_task_id) {
        const rawType = (row.pred_type || "PR_FS").replace(/^PR_/, "");
        const type = (["FS", "SS", "FF", "SF"].includes(rawType) ? rawType : "FS") as "FS" | "SS" | "FF" | "SF";
        const lagHr = Number(row.lag_hr_cnt || 0);
        rawPreds.push({
          succ: row.task_id,
          pred: row.pred_task_id,
          type,
          lag: Number.isFinite(lagHr) ? Math.round((lagHr / Math.max(1, hoursPerDay)) * 100) / 100 : 0,
        });
      }
    }
  }
  const activities = [...tasks.entries()].map(([external_id, t]) => ({ external_id, ...t }));
  const dependencies = rawPreds
    .filter((p) => tasks.has(p.pred) && tasks.has(p.succ))
    .map((p) => ({
      predecessor_code: tasks.get(p.pred)!.code,
      successor_code: tasks.get(p.succ)!.code,
      type: p.type,
      lag: p.lag,
    }));
  return { activities, dependencies };
}

export function exportMsProjectXml(projectName: string, startDate: string, hoursPerDay: number, activities: ExchangeActivity[]): string {
  const uidById = new Map(activities.map((a, i) => [a.id, i + 1]));
  const typeToMsp: Record<string, number> = { FF: 0, FS: 1, SF: 2, SS: 3 };
  const taskXml = activities
    .map((a) => {
      const uid = uidById.get(a.id)!;
      const durHours = Math.max(0, Math.round(Number(a.duration || 0) * hoursPerDay));
      const milestone = a.duration === 0 || ["开始里程碑", "完成里程碑"].includes(a.activity_type || "") ? 1 : 0;
      const sDate = calendarDate(startDate, Math.floor(Number(a.es || 0)));
      const eDate = calendarDate(startDate, Math.max(Math.floor(Number(a.es || 0)), Math.ceil(Number(a.ef || a.duration || 0))));
      const preds = (a.predecessors || [])
        .filter((d) => uidById.has(d.id))
        .map(
          (d) =>
            `<PredecessorLink><PredecessorUID>${uidById.get(d.id)}</PredecessorUID><Type>${typeToMsp[d.type] ?? 1}</Type><LinkLag>${Math.round(Number(d.lag || 0) * hoursPerDay * 600)}</LinkLag></PredecessorLink>`,
        )
        .join("");
      return `<Task><UID>${uid}</UID><ID>${uid}</ID><Name>${xmlEscape(a.name)}</Name><Notes>${xmlEscape(a.code)}</Notes><Start>${sDate}T08:00:00</Start><Finish>${eDate}T17:00:00</Finish><Duration>PT${durHours}H0M0S</Duration><Milestone>${milestone}</Milestone><PercentComplete>${Math.round(Number(a.progress || 0))}</PercentComplete>${preds}</Task>`;
    })
    .join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Project xmlns="http://schemas.microsoft.com/project"><Name>${xmlEscape(projectName)}</Name><StartDate>${startDate}T08:00:00</StartDate><HoursPerDay>${hoursPerDay}</HoursPerDay><Tasks>${taskXml}</Tasks></Project>\n`;
}

export function parseMsProjectXml(xml: string, hoursPerDay = 8): {
  activities: Array<{ code: string; name: string; duration: number; progress: number; activity_type: string; external_id: string }>;
  dependencies: Array<{ predecessor_code: string; successor_code: string; type: "FS" | "SS" | "FF" | "SF"; lag: number }>;
} {
  const mspToType: Record<string, "FS" | "SS" | "FF" | "SF"> = { "0": "FF", "1": "FS", "2": "SF", "3": "SS" };
  const tag = (src: string, name: string) => {
    const m = src.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`, "i"));
    return m ? m[1].trim() : "";
  };
  const tasks = new Map<string, { code: string; name: string; duration: number; progress: number; activity_type: string }>();
  const rawPreds: Array<{ succ: string; pred: string; type: "FS" | "SS" | "FF" | "SF"; lag: number }> = [];
  const taskBlocks = xml.match(/<Task>[\s\S]*?<\/Task>/gi) || [];
  for (const block of taskBlocks) {
    const uid = tag(block, "UID");
    if (!uid || uid === "0") continue;
    const name = tag(block, "Name") || `Task-${uid}`;
    const notes = tag(block, "Notes");
    const code = (notes || `T-${uid}`).slice(0, 60);
    const durRaw = tag(block, "Duration");
    const hMatch = durRaw.match(/PT(\d+(?:\.\d+)?)H/i);
    const duration = hMatch ? Math.round((Number(hMatch[1]) / Math.max(1, hoursPerDay)) * 100) / 100 : 0;
    const pct = Number(tag(block, "PercentComplete") || 0);
    const isMile = tag(block, "Milestone") === "1" || duration === 0;
    tasks.set(uid, {
      code,
      name: name.slice(0, 200),
      duration: isMile ? 0 : duration,
      progress: Number.isFinite(pct) ? Math.min(100, Math.max(0, pct)) : 0,
      activity_type: isMile ? "完成里程碑" : "任务",
    });
    const linkBlocks = block.match(/<PredecessorLink>[\s\S]*?<\/PredecessorLink>/gi) || [];
    for (const lb of linkBlocks) {
      const predUid = tag(lb, "PredecessorUID");
      const type = mspToType[tag(lb, "Type")] || "FS";
      const lagTenthsMin = Number(tag(lb, "LinkLag") || 0);
      const lag = Number.isFinite(lagTenthsMin) ? Math.round((lagTenthsMin / (Math.max(1, hoursPerDay) * 600)) * 100) / 100 : 0;
      if (predUid) rawPreds.push({ succ: uid, pred: predUid, type, lag });
    }
  }
  const activities = [...tasks.entries()].map(([external_id, t]) => ({ external_id, ...t }));
  const dependencies = rawPreds
    .filter((p) => tasks.has(p.pred) && tasks.has(p.succ))
    .map((p) => ({
      predecessor_code: tasks.get(p.pred)!.code,
      successor_code: tasks.get(p.succ)!.code,
      type: p.type,
      lag: p.lag,
    }));
  return { activities, dependencies };
}
