import assert from "node:assert/strict";
import test from "node:test";
import { buildTodosExport } from "./export-data.ts";

test("exports complete source records without filtering private or completed tasks", () => {
  const todos = [{ id: "uuid", title: "Synthetic task", private: true, is_complete: true, priority: "urgent", failed_deadlines: [{ reason: "Synthetic reason" }], createdAt: "2026-03-08T01:30:00-08:00" }];
  const archive = JSON.parse(buildTodosExport(todos, "America/Los_Angeles", "2026-10-26T19:00:00Z"));
  assert.equal(archive.format, "data-desktop-todos");
  assert.equal(archive.version, 1);
  assert.equal(archive.timeZone, "America/Los_Angeles");
  assert.deepEqual(archive.todos, todos);
  assert.deepEqual(JSON.parse(buildTodosExport([])).todos, []);
});
