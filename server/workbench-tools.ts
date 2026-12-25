import { Router } from "express";
import { z } from "zod";
import { access, canManage, isSystemAdmin, requireThat, workspaceOwner } from "./auth.ts";
import { pool, uid, audit } from "./db.ts";
import { id } from "./validation.ts";
import { effectiveActivities } from "./effective-activities.ts";
import { schedule } from "./schedule.ts";
import { defaultProjectCalendar } from "../shared/project-calendar.ts";
import { requireFullPlanRead } from "./planning-read-access.ts";
import { exportMsProjectXml, exportPrimaveraXer, parseMsProjectXml, parsePrimaveraXer } from "../shared/plan-exchange.ts";
import { simulateResourceLeveling } from "../shared/resource-leveling.ts";
import { simulatePertMonteCarlo } from "../shared/pert-simulation.ts";
import { resolveTarget } from "./outbound.ts";
import { inspectSchedule } from "../shared/plan-inspection.ts";
import { cpmReport } from "../shared/cpm-report.ts";
import { evaluateOntologyActionImpact } from "../shared/ontology-impact.ts";

export const workbenchTools = Router();

async function requireAdminOrSuperadmin(userId: string, workspaceId?: string) {
  if (await isSystemAdmin(userId)) return;
  if (workspaceId && (await workspaceOwner(userId, workspaceId))) return;
  if (!workspaceId) {
    const isOwner = Boolean((await pool.query("SELECT 1 FROM workspace_members WHERE user_id=$1 AND role='owner' LIMIT 1", [userId])).rowCount);
    if (isOwner) return;
  }
  requireThat(false, 403, "仅管理员或超级管理员可使用此功能");
}

function validateWebhookUrl(raw: string) {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    throw new Error("Webhook 地址格式无效");
  }
  requireThat(!u.username && !u.password, 400, "Webhook 地址不能包含账号或密码");
  const host = u.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  const privateHosts = new Set(
    (process.env.OUTBOUND_PRIVATE_HOSTS || "localhost,127.0.0.1,::1,host.docker.internal")
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  );
  const local = privateHosts.has(host);
  requireThat(u.protocol === "https:" || (u.protocol === "http:" && local), 400, "远程 Webhook 必须使用 HTTPS，仅本机或受信任内网支持 HTTP");
  return { url: u.toString(), host, local };
}

export async function emitProjectWebhook(projectId: string, event: string, payload: Record<string, unknown>) {
  const hooks = (
    await pool.query("SELECT id, url, events FROM project_webhooks WHERE project_id=$1 AND enabled", [projectId])
  ).rows.filter((h: any) => Array.isArray(h.events) && h.events.includes(event));
  for (const h of hooks) {
    try {
      const { url, host, local } = validateWebhookUrl(h.url);
      await resolveTarget(host, local, AbortSignal.timeout(3000));
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-PM-Studio-Event": event },
        body: JSON.stringify({ event, project_id: projectId, timestamp: new Date().toISOString(), payload }),
        signal: AbortSignal.timeout(5000),
        redirect: "error",
      });
      await pool.query("UPDATE project_webhooks SET last_status=$2, last_error=$3, last_triggered_at=now() WHERE id=$1", [
        h.id,
        res.status,
        res.ok ? null : `HTTP ${res.status}`,
      ]);
    } catch (e: any) {
      await pool
        .query("UPDATE project_webhooks SET last_status=0, last_error=$2, last_triggered_at=now() WHERE id=$1", [
          h.id,
          String(e?.message || "发送失败").slice(0, 300),
        ])
        .catch(() => {});
    }
  }
}

// 1. Primavera .xer & MS Project .xml Export
workbenchTools.get("/projects/:project/plan-export", async (req, res) => {
  const a = await access(req.user.id, id.parse(req.params.project));
  await requireFullPlanRead(a);
  const format = z.enum(["xer", "xml"]).default("xer").parse(req.query.format);
  const calendar = a.calendar_config || defaultProjectCalendar;
  const rows = await effectiveActivities(a.id);
  const optRow = (await pool.query("SELECT options FROM project_schedule_options WHERE project_id=$1", [a.id])).rows[0];
  const scheduled = schedule(rows, calendar, a.start_date, a.progress_method, optRow?.options || {});
  const items = scheduled.activities.map((x: any) => ({
    id: x.id,
    code: x.code,
    name: x.name,
    duration: Number(x.duration || 0),
    progress: Number(x.progress || 0),
    activity_type: x.activity_type || "任务",
    es: Number(x.es || 0),
    ef: Number(x.ef || 0),
    predecessors: x.predecessors || [],
  }));
  const safeName = String(a.name || "project").replace(/[^a-zA-Z0-9_\u4e00-\u9fa5-]/g, "_");
  if (format === "xml") {
    const content = exportMsProjectXml(a.name, a.start_date, calendar.hours_per_day || 8, items);
    res.set("Content-Disposition", `attachment; filename*=UTF-8''${encodeURIComponent(safeName + ".xml")}`).type("application/xml").send(content);
  } else {
    const content = exportPrimaveraXer(a.name, a.start_date, calendar.hours_per_day || 8, items);
    res.set("Content-Disposition", `attachment; filename*=UTF-8''${encodeURIComponent(safeName + ".xer")}`).type("text/plain; charset=utf-8").send(content);
  }
});

// 2. Primavera .xer & MS Project .xml Import Preview
workbenchTools.post("/projects/:project/plan-import-preview", async (req, res) => {
  const a = await access(req.user.id, id.parse(req.params.project));
  await requireFullPlanRead(a);
  const body = z.object({ format: z.enum(["xer", "xml"]), content: z.string().min(1).max(2_000_000) }).parse(req.body);
  const hpd = a.calendar_config?.hours_per_day || 8;
  const parsed = body.format === "xml" ? parseMsProjectXml(body.content, hpd) : parsePrimaveraXer(body.content, hpd);
  requireThat(parsed.activities.length > 0, 400, "未从文件中解析出有效作业记录");
  res.json({
    format: body.format,
    activity_count: parsed.activities.length,
    dependency_count: parsed.dependencies.length,
    activities: parsed.activities.slice(0, 200),
    dependencies: parsed.dependencies.slice(0, 400),
  });
});

// 3. Resource Leveling Preview
workbenchTools.post("/projects/:project/resource-leveling-preview", async (req, res) => {
  const a = await access(req.user.id, id.parse(req.params.project));
  await requireFullPlanRead(a);
  const calendar = a.calendar_config || defaultProjectCalendar;
  const rows = await effectiveActivities(a.id);
  const optRow = (await pool.query("SELECT options FROM project_schedule_options WHERE project_id=$1", [a.id])).rows[0];
  const scheduled = schedule(rows, calendar, a.start_date, a.progress_method, optRow?.options || {});
  const allocs = (
    await pool.query(
      `SELECT al.activity_id, al.resource_id, al.quantity, r.name AS resource_name, r.capacity
       FROM activity_resource_allocations al
       JOIN project_resources r ON r.id = al.resource_id
       WHERE r.project_id = $1 AND r.active`,
      [a.id],
    )
  ).rows;
  const allocMap = new Map<string, any[]>();
  for (const al of allocs) {
    if (!allocMap.has(al.activity_id)) allocMap.set(al.activity_id, []);
    allocMap.get(al.activity_id)!.push({
      resource_id: al.resource_id,
      resource_name: al.resource_name,
      daily_units: Number(al.quantity || 0),
      capacity: Number(al.capacity || 0),
    });
  }
  const input = scheduled.activities.map((x: any) => ({
    id: x.id,
    code: x.code,
    name: x.name,
    es: Number(x.work_es ?? x.es ?? 0),
    ef: Number(x.work_ef ?? x.ef ?? 0),
    float: Number(x.float ?? 0),
    predecessors: x.predecessors || [],
    allocations: allocMap.get(x.id) || [],
  }));
  res.json(simulateResourceLeveling(input));
});

// 4. PERT Monte Carlo Simulation
workbenchTools.post("/projects/:project/pert-simulation", async (req, res) => {
  const a = await access(req.user.id, id.parse(req.params.project));
  await requireFullPlanRead(a);
  const body = z
    .object({
      iterations: z.number().int().min(50).max(2000).default(500),
      optimisticFactor: z.number().min(0.3).max(1).default(0.85),
      pessimisticFactor: z.number().min(1).max(3).default(1.3),
    })
    .parse(req.body || {});
  const rows = await effectiveActivities(a.id);
  const pertInput = rows
    .filter((x: any) => !["LOE持续性作业", "WBS汇总"].includes(x.activity_type || ""))
    .map((x: any) => ({
      id: x.id,
      code: x.code,
      name: x.name,
      duration: Number(x.duration || 0),
      predecessors: x.predecessors || [],
    }));
  res.json(simulatePertMonteCarlo(pertInput, body));
});

// 5. One-click Project Briefing (Weekly/Monthly Summary)
workbenchTools.get("/projects/:project/briefing", async (req, res) => {
  const a = await access(req.user.id, id.parse(req.params.project));
  await requireAdminOrSuperadmin(req.user.id, a.workspace_id);
  const calendar = a.calendar_config || defaultProjectCalendar;
  const rows = await effectiveActivities(a.id);
  const optRow = (await pool.query("SELECT options FROM project_schedule_options WHERE project_id=$1", [a.id])).rows[0];
  const scheduled = schedule(rows, calendar, a.start_date, a.progress_method, optRow?.options || {});
  const check = inspectSchedule(scheduled);
  const report = cpmReport(scheduled);
  const todos = (
    await pool.query("SELECT title, done, due_date FROM todos WHERE project_id=$1 AND NOT done ORDER BY due_date ASC NULLS LAST LIMIT 10", [a.id])
  ).rows;
  const pendingApprovals = Number(
    (await pool.query("SELECT count(*)::int AS c FROM approvals WHERE project_id=$1 AND status='pending'", [a.id])).rows[0]?.c || 0,
  );
  const criticalNames = scheduled.activities
    .filter((x: any) => x.critical)
    .slice(0, 8)
    .map((x: any) => `- ${x.code} ${x.name}（工期 ${x.duration} 天，完成率 ${x.progress}%）`)
    .join("\n");
  const warningLines = check.items
    .filter((i: any) => i.severity === "警告")
    .slice(0, 8)
    .map((i: any) => `- [${i.code}] ${i.name}：${i.message}`)
    .join("\n");
  const todayStr = new Date().toISOString().slice(0, 10);
  const todoLines = todos.map((t: any) => `- ${t.title}（截止：${t.due_date || "未设"} · ${t.due_date && String(t.due_date) < todayStr ? "已逾期" : "进行中"}）`).join("\n");
  const markdown = [
    `# ${a.name} · 项目执行简报`,
    `- **统计日期**：${new Date().toISOString().slice(0, 10)}`,
    `- **工程阶段**：${a.engineering_stage || "—"} ｜ **经营阶段**：${a.business_stage || "—"}`,
    `- **加权实际完成率**：${scheduled.progress}% ｜ **总计划工作工期**：${scheduled.work_duration} 工作日（自然日 ${scheduled.duration} 天）`,
    `- **关键作业数**：${report.summary.critical} ｜ **负浮时作业数**：${report.summary.negative} ｜ **待办审批**：${pendingApprovals} 项`,
    "",
    "## 一、关键路径重点作业",
    criticalNames || "- 暂无关键作业",
    "",
    "## 二、进度与逻辑预警",
    warningLines || "- 暂无阻断或严重警告项",
    "",
    "## 三、近期未完成待办",
    todoLines || "- 暂无未完成待办",
  ].join("\n");
  res.json({
    project_name: a.name,
    progress: scheduled.progress,
    work_duration: scheduled.work_duration,
    elapsed_duration: scheduled.duration,
    critical_count: report.summary.critical,
    negative_count: report.summary.negative,
    pending_approvals: pendingApprovals,
    open_todos: todos.length,
    markdown,
  });
});

// 6. Project Webhooks (n8n / External Notifications)
workbenchTools.get("/projects/:project/webhooks", async (req, res) => {
  const a = await access(req.user.id, id.parse(req.params.project));
  requireThat(canManage(a), 403, "仅项目管理员可管理 Webhook 通知");
  const rows = (await pool.query("SELECT id, name, url, events, enabled, last_status, last_error, last_triggered_at FROM project_webhooks WHERE project_id=$1 ORDER BY created_at DESC", [a.id])).rows;
  res.json(rows);
});

workbenchTools.post("/projects/:project/webhooks", async (req, res) => {
  const a = await access(req.user.id, id.parse(req.params.project));
  requireThat(canManage(a), 403, "仅项目管理员可配置 Webhook 通知");
  const b = z
    .object({
      name: z.string().trim().min(1).max(80),
      url: z.string().trim().min(8).max(500),
      events: z.array(z.enum(["report.completed", "schedule.delayed", "manual.test"])).min(1),
      enabled: z.boolean().default(true),
    })
    .parse(req.body);
  validateWebhookUrl(b.url);
  const key = uid();
  await pool.query(
    "INSERT INTO project_webhooks(id, project_id, name, url, events, enabled, created_by) VALUES($1,$2,$3,$4,$5,$6,$7)",
    [key, a.id, b.name, b.url, JSON.stringify(b.events), b.enabled, req.user.id],
  );
  await audit(pool, a.workspace_id, req.user.id, "webhook.create", key, { name: b.name, events: b.events });
  res.json({ id: key });
});

workbenchTools.delete("/projects/:project/webhooks/:id", async (req, res) => {
  const a = await access(req.user.id, id.parse(req.params.project));
  requireThat(canManage(a), 403, "仅项目管理员可删除 Webhook 通知");
  const wid = id.parse(req.params.id);
  await pool.query("DELETE FROM project_webhooks WHERE id=$1 AND project_id=$2", [wid, a.id]);
  res.json({ ok: true });
});

workbenchTools.post("/projects/:project/webhooks/:id/test", async (req, res) => {
  const a = await access(req.user.id, id.parse(req.params.project));
  requireThat(canManage(a), 403, "仅项目管理员可测试 Webhook 通知");
  const wid = id.parse(req.params.id);
  const row = (await pool.query("SELECT * FROM project_webhooks WHERE id=$1 AND project_id=$2", [wid, a.id])).rows[0];
  requireThat(row, 404, "Webhook 不存在");
  const { url, host, local } = validateWebhookUrl(row.url);
  await resolveTarget(host, local, AbortSignal.timeout(3000));
  const resp = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-PM-Studio-Event": "manual.test" },
    body: JSON.stringify({ event: "manual.test", project_id: a.id, project_name: a.name, timestamp: new Date().toISOString() }),
    signal: AbortSignal.timeout(5000),
    redirect: "error",
  });
  await pool.query("UPDATE project_webhooks SET last_status=$2, last_error=$3, last_triggered_at=now() WHERE id=$1", [
    row.id,
    resp.status,
    resp.ok ? null : `HTTP ${resp.status}`,
  ]);
  res.json({ ok: resp.ok, status: resp.status });
});

// 7. Portfolio Multi-Project & Workspace Summary (Admin & Superadmin only)
workbenchTools.get("/portfolio/summary", async (req, res) => {
  await requireAdminOrSuperadmin(req.user.id);
  const isSys = await isSystemAdmin(req.user.id);
  const workspaces = (
    await pool.query(
      `SELECT w.id, w.name, w.lifecycle
       FROM workspaces w
       WHERE ($2 OR EXISTS(SELECT 1 FROM workspace_members wm WHERE wm.workspace_id = w.id AND wm.user_id = $1 AND wm.role = 'owner'))
       ORDER BY w.name
       LIMIT 50`,
      [req.user.id, isSys],
    )
  ).rows;

  const projects = (
    await pool.query(
      `SELECT p.id, p.workspace_id, w.name AS workspace_name, p.name, p.lifecycle, p.engineering_stage, p.business_stage, p.start_date
       FROM projects p
       JOIN workspaces w ON w.id = p.workspace_id
       WHERE ($2 OR EXISTS(SELECT 1 FROM workspace_members wm WHERE wm.workspace_id = p.workspace_id AND wm.user_id = $1 AND wm.role = 'owner')
              OR EXISTS(SELECT 1 FROM memberships m WHERE m.project_id = p.id AND m.user_id = $1))
       ORDER BY w.name, p.name
       LIMIT 100`,
      [req.user.id, isSys],
    )
  ).rows;

  const projectIds = projects.map((p: any) => p.id);
  const workspaceIds = workspaces.map((w: any) => w.id);

  const [pendingRes, todoRes, actRes, tableRes, recRes, fileRes, projUserRes, wsUserRes] = projectIds.length
    ? await Promise.all([
        pool.query("SELECT project_id, count(*)::int AS c FROM approvals WHERE project_id = ANY($1::uuid[]) AND status='pending' GROUP BY project_id", [projectIds]),
        pool.query("SELECT project_id, count(*) FILTER (WHERE NOT done)::int AS open, count(*) FILTER (WHERE NOT done AND due_date < current_date)::int AS overdue FROM todos WHERE project_id = ANY($1::uuid[]) GROUP BY project_id", [projectIds]),
        pool.query("SELECT project_id, count(*)::int AS total, coalesce(round(sum(progress * greatest(duration,0)) / nullif(sum(greatest(duration,0)), 0)), 0)::int AS progress FROM activities WHERE project_id = ANY($1::uuid[]) GROUP BY project_id", [projectIds]),
        pool.query("SELECT project_id, count(*)::int AS c FROM data_tables WHERE project_id = ANY($1::uuid[]) AND lifecycle='active' GROUP BY project_id", [projectIds]),
        pool.query("SELECT t.project_id, count(*)::int AS c, coalesce(sum(pg_column_size(r.data)), 0)::bigint AS bytes FROM records r JOIN data_tables t ON t.id=r.table_id WHERE t.project_id = ANY($1::uuid[]) AND t.lifecycle='active' AND r.lifecycle='active' GROUP BY t.project_id", [projectIds]),
        pool.query("SELECT f.project_id, coalesce(sum(v.size_bytes), 0)::bigint AS bytes FROM project_file_versions v JOIN project_files f ON f.id=v.file_id WHERE f.project_id = ANY($1::uuid[]) AND f.lifecycle='active' GROUP BY f.project_id", [projectIds]),
        pool.query(
          `SELECT p.id AS project_id, count(DISTINCT u.id)::int AS c
           FROM projects p
           JOIN users u ON u.active AND (
             EXISTS(SELECT 1 FROM memberships m WHERE m.project_id=p.id AND m.user_id=u.id)
             OR EXISTS(SELECT 1 FROM workspace_members wm WHERE wm.workspace_id=p.workspace_id AND wm.user_id=u.id AND wm.role='owner')
           )
           WHERE p.id = ANY($1::uuid[])
           GROUP BY p.id`,
          [projectIds],
        ),
        workspaceIds.length
          ? pool.query(
              `SELECT w.id AS workspace_id, count(DISTINCT u.id)::int AS c
               FROM workspaces w
               JOIN users u ON u.active AND (
                 EXISTS(SELECT 1 FROM workspace_members wm WHERE wm.workspace_id=w.id AND wm.user_id=u.id)
                 OR EXISTS(SELECT 1 FROM memberships m JOIN projects p ON p.id=m.project_id WHERE p.workspace_id=w.id AND m.user_id=u.id)
               )
               WHERE w.id = ANY($1::uuid[])
               GROUP BY w.id`,
              [workspaceIds],
            )
          : Promise.resolve({ rows: [] as any[] }),
      ])
    : Array.from({ length: 8 }, () => ({ rows: [] as any[] }));

  const byProj = (res: { rows: any[] }) => new Map(res.rows.map((r: any) => [r.project_id, r]));
  const pendingMap = byProj(pendingRes), todoMap = byProj(todoRes), actMap = byProj(actRes), tableMap = byProj(tableRes), recMap = byProj(recRes), fileMap = byProj(fileRes), projUserMap = byProj(projUserRes);
  const wsUserMap = new Map(wsUserRes.rows.map((r: any) => [r.workspace_id, Number(r.c || 0)]));

  const projectRows = projects.map((p: any) => {
    const overdue = Number(todoMap.get(p.id)?.overdue || 0);
    const pending = Number(pendingMap.get(p.id)?.c || 0);
    const storageBytes = Number(recMap.get(p.id)?.bytes || 0) + Number(fileMap.get(p.id)?.bytes || 0);
    return {
      id: p.id,
      workspace_id: p.workspace_id,
      workspace_name: p.workspace_name,
      name: p.name,
      lifecycle: p.lifecycle || "active",
      engineering_stage: p.engineering_stage || "—",
      business_stage: p.business_stage || "—",
      user_count: Number(projUserMap.get(p.id)?.c || 0),
      table_count: Number(tableMap.get(p.id)?.c || 0),
      record_count: Number(recMap.get(p.id)?.c || 0),
      storage_bytes: storageBytes,
      activity_count: Number(actMap.get(p.id)?.total || 0),
      progress: Number(actMap.get(p.id)?.progress || 0),
      pending_approvals: pending,
      open_todos: Number(todoMap.get(p.id)?.open || 0),
      overdue_todos: overdue,
      health: overdue > 0 ? "warn" : pending > 5 ? "attention" : "good",
    };
  });

  const workspaceRows = workspaces.map((w: any) => {
    const wProjects = projectRows.filter((p: any) => p.workspace_id === w.id);
    return {
      id: w.id,
      name: w.name,
      lifecycle: w.lifecycle || "active",
      user_count: wsUserMap.get(w.id) || 0,
      project_count: wProjects.length,
      active_project_count: wProjects.filter((p: any) => p.lifecycle === "active").length,
      table_count: wProjects.reduce((s: number, p: any) => s + p.table_count, 0),
      record_count: wProjects.reduce((s: number, p: any) => s + p.record_count, 0),
      storage_bytes: wProjects.reduce((s: number, p: any) => s + p.storage_bytes, 0),
    };
  });

  res.json({ workspaces: workspaceRows, projects: projectRows });
});

// 8. Ontology Action Impact & Invariant Evaluation (Admin & Superadmin only)
workbenchTools.post("/projects/:project/ontology-impact", async (req, res) => {
  const a = await access(req.user.id, id.parse(req.params.project));
  await requireAdminOrSuperadmin(req.user.id, a.workspace_id);
  const body = z
    .object({
      objects: z.array(
        z.object({
          id: z.string().min(1),
          objectType: z.string().min(1),
          title: z.string().min(1),
          status: z.enum(["draft", "pending", "approved", "closed", "blocked"]),
          unit: z.string().optional(),
          currency: z.string().optional(),
          critical: z.boolean().optional(),
          version: z.number().int().min(0),
        }),
      ),
      links: z.array(
        z.object({
          from: z.string().min(1),
          to: z.string().min(1),
          relation: z.enum(["blocks", "depends_on", "supplies", "impacts", "belongs_to_wbs"]),
        }),
      ),
      action: z.object({
        actionType: z.enum(["delay_object", "block_object", "close_object", "transfer_value"]),
        targetId: z.string().min(1),
        expectedVersion: z.number().int().min(0),
        deltaDays: z.number().optional(),
        unit: z.string().optional(),
        currency: z.string().optional(),
      }),
    })
    .parse(req.body);
  res.json(evaluateOntologyActionImpact(body.objects, body.links, body.action));
});
