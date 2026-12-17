import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { trialStore, visitorKey, week } from "../server/trial-storage.ts";
test("independent UTF-8 trial quotas persist and expire per entry", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "trial-"));
  t.after(() => rmSync(dir, { recursive: true }));
  const a = visitorKey("a"),
    b = visitorKey("b"),
    s = trialStore(dir);
  assert.equal(s.access(a, "中".repeat(341), 0).used, 1023);
  assert.equal(s.access(a, "a", 5).used, 1024);
  assert(s.access(a, "b", 10).full);
  assert.equal(s.access(b, "b".repeat(1024), 10).used, 1024);
  assert.equal(trialStore(dir).access(a, "", week).used, 1);
  s.purge(week + 5);
  assert.equal(s.access(a, "", week + 6).used, 0);
  assert.equal(s.access(b, "", week + 6).used, 1024);
});
