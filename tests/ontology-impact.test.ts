import test from "node:test";
import assert from "node:assert/strict";
import { evaluateOntologyActionImpact } from "../shared/ontology-impact.ts";

test("Ontology Action Impact enforces optimistic lock, unit/currency invariants, and traverses impact graph", () => {
  const objects = [
    { id: "p1", objectType: "Procurement", title: "主变采购", status: "approved" as const, unit: "台", currency: "CNY", version: 2 },
    { id: "a1", objectType: "Activity", title: "主变吊装", status: "pending" as const, critical: true, version: 1 },
    { id: "m1", objectType: "Milestone", title: "并网发电", status: "pending" as const, critical: true, version: 1 },
  ];
  const links = [
    { from: "p1", to: "a1", relation: "supplies" as const },
    { from: "a1", to: "m1", relation: "blocks" as const },
  ];

  const ok = evaluateOntologyActionImpact(objects, links, {
    actionType: "delay_object",
    targetId: "p1",
    expectedVersion: 2,
    deltaDays: 5,
    unit: "台",
    currency: "CNY",
  });
  assert.equal(ok.allowed, true);
  assert.equal(ok.affectedCount, 2);
  assert.equal(ok.impactChain[0].toId, "a1");
  assert.equal(ok.impactChain[1].toId, "m1");
  assert.equal(ok.impactChain[1].severity, "critical");

  const unitMismatch = evaluateOntologyActionImpact(objects, links, {
    actionType: "transfer_value",
    targetId: "p1",
    expectedVersion: 2,
    unit: "米",
  });
  assert.equal(unitMismatch.allowed, false);
  assert.equal(unitMismatch.invariantViolations[0].rule, "UNIT_CONSISTENCY");

  const stale = evaluateOntologyActionImpact(objects, links, {
    actionType: "delay_object",
    targetId: "p1",
    expectedVersion: 1,
  });
  assert.equal(stale.allowed, false);
  assert.ok(stale.preconditionErrors[0].includes("版本冲突"));
});
