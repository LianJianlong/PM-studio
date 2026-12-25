export type OntologyRelationKind = "blocks" | "depends_on" | "supplies" | "impacts" | "belongs_to_wbs";

export interface OntologyObjectNode {
  id: string;
  objectType: string;
  title: string;
  status: "draft" | "pending" | "approved" | "closed" | "blocked";
  unit?: string;
  currency?: string;
  critical?: boolean;
  version: number;
}

export interface OntologyLinkEdge {
  from: string;
  to: string;
  relation: OntologyRelationKind;
}

export interface OntologyActionInput {
  actionType: "delay_object" | "block_object" | "close_object" | "transfer_value";
  targetId: string;
  expectedVersion: number;
  deltaDays?: number;
  unit?: string;
  currency?: string;
}

export interface OntologyImpactResult {
  allowed: boolean;
  preconditionErrors: string[];
  invariantViolations: Array<{ objectId: string; objectType: string; rule: string; detail: string }>;
  impactChain: Array<{
    depth: number;
    fromId: string;
    relation: OntologyRelationKind;
    toId: string;
    toType: string;
    toTitle: string;
    severity: "critical" | "warning" | "info";
  }>;
  affectedCount: number;
  provenanceSummary: string;
}

export function evaluateOntologyActionImpact(
  objects: OntologyObjectNode[],
  links: OntologyLinkEdge[],
  action: OntologyActionInput,
  maxDepth = 5,
): OntologyImpactResult {
  const byId = new Map(objects.map((o) => [o.id, o]));
  const target = byId.get(action.targetId);
  const preconditionErrors: string[] = [];
  const invariantViolations: OntologyImpactResult["invariantViolations"] = [];

  if (!target) {
    return {
      allowed: false,
      preconditionErrors: ["目标业务对象不存在或不在当前授权范围"],
      invariantViolations: [],
      impactChain: [],
      affectedCount: 0,
      provenanceSummary: "Action rejected: target object missing",
    };
  }

  if (target.version !== action.expectedVersion) {
    preconditionErrors.push(`版本冲突：对象当前版本为 v${target.version}，请刷新后重试`);
  }
  if (action.actionType === "close_object" && target.status === "blocked") {
    preconditionErrors.push("处于阻断状态的对象不能直接闭环，请先解除前置阻断");
  }
  if (action.unit && target.unit && action.unit !== target.unit) {
    invariantViolations.push({
      objectId: target.id,
      objectType: target.objectType,
      rule: "UNIT_CONSISTENCY",
      detail: `计量单位不一致（${action.unit} ≠ ${target.unit}），禁止跨单位汇总`,
    });
  }
  if (action.currency && target.currency && action.currency !== target.currency) {
    invariantViolations.push({
      objectId: target.id,
      objectType: target.objectType,
      rule: "CURRENCY_CONSISTENCY",
      detail: `币种不一致（${action.currency} ≠ ${target.currency}），禁止跨币种混合计算`,
    });
  }

  const outgoing = new Map<string, OntologyLinkEdge[]>();
  for (const edge of links) {
    if (!byId.has(edge.from) || !byId.has(edge.to)) continue;
    if (!outgoing.has(edge.from)) outgoing.set(edge.from, []);
    outgoing.get(edge.from)!.push(edge);
  }

  const impactChain: OntologyImpactResult["impactChain"] = [];
  const visited = new Set<string>([target.id]);
  const queue: Array<{ id: string; depth: number }> = [{ id: target.id, depth: 0 }];

  while (queue.length) {
    const cur = queue.shift()!;
    if (cur.depth >= maxDepth) continue;
    for (const edge of outgoing.get(cur.id) || []) {
      const dest = byId.get(edge.to)!;
      const severity: "critical" | "warning" | "info" =
        dest.critical || edge.relation === "blocks" ? "critical" : edge.relation === "supplies" || edge.relation === "impacts" ? "warning" : "info";
      impactChain.push({
        depth: cur.depth + 1,
        fromId: cur.id,
        relation: edge.relation,
        toId: dest.id,
        toType: dest.objectType,
        toTitle: dest.title,
        severity,
      });
      if (action.actionType === "close_object" && edge.relation === "blocks" && dest.status !== "closed") {
        invariantViolations.push({
          objectId: dest.id,
          objectType: dest.objectType,
          rule: "CLOSURE_INTEGRITY",
          detail: `${target.title} 仍阻断下游对象 ${dest.title}`,
        });
      }
      if (!visited.has(dest.id)) {
        visited.add(dest.id);
        queue.push({ id: dest.id, depth: cur.depth + 1 });
      }
    }
  }

  const allowed = preconditionErrors.length === 0 && invariantViolations.length === 0;
  return {
    allowed,
    preconditionErrors,
    invariantViolations,
    impactChain,
    affectedCount: visited.size - 1,
    provenanceSummary: `${target.objectType}:${target.title} (v${target.version}) -> ${action.actionType} -> 影响 ${visited.size - 1} 个下游对象`,
  };
}
