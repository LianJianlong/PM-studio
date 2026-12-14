import test from "node:test";
import assert from "node:assert/strict";
import {
  tableDecision,
  canRecordAction,
  tableAllowed,
} from "../server/auth.ts";
const t = { project_id: "p", id: "t", lifecycle: "active", department_id: "a" };
const all = { read: true, create: true, update: true, delete: true };
const a = {
  id: "p",
  role: "editor",
  department_ids: ["a", "b"],
  table_ids: ["t"],
  crud_permissions: { t: all },
};
test("object scope, parent project and read gate constrain every action", () => {
  for (const g of [
    { ...a, id: "q" },
    { ...a, department_ids: ["b"] },
    { ...a, table_ids: ["x"] },
    { ...a, crud_permissions: { t: { ...all, read: false } } },
  ]) {
    assert(!tableAllowed(g, t));
    for (const k of ["create", "update", "delete"] as const)
      assert(!canRecordAction(g, t, k));
  }
});
test("writes depend on lifecycle and role, including manager on frozen tables", () => {
  for (const g of [
    { ...a, role: "viewer" },
    { ...a, lifecycle: "frozen" },
    { ...a, workspace_lifecycle: "frozen" },
  ]) {
    assert(tableAllowed(g, t));
    assert(!tableDecision(g, t).update);
  }
  assert(
    !canRecordAction(
      { ...a, role: "manager" },
      { ...t, lifecycle: "frozen" },
      "delete",
    ),
  );
  assert(canRecordAction(a, t, "create"));
});
