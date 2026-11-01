import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { buildTimeTrackerExport } from "./export-data.ts";

test("dedicated export preserves source IDs, complete categories, sensitive metadata and exact timestamps", () => {
  const fixture = JSON.parse(readFileSync(new URL("./export-fixture.json", import.meta.url), "utf8"));
  const output = JSON.parse(buildTimeTrackerExport(fixture.entries, fixture.categories, fixture.exportedAt));
  assert.deepEqual(output, fixture);
  assert.deepEqual(JSON.parse(buildTimeTrackerExport([], [], fixture.exportedAt)).entries, []);
});
