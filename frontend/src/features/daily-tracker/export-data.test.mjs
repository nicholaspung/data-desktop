import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { buildMetricArchiveExport } from "./export-data.ts";

test("export preserves complete raw records, old dates, privacy and dangling references", () => {
  const fixture = JSON.parse(readFileSync(new URL("./export-fixture.json", import.meta.url), "utf8"));
  assert.deepEqual(JSON.parse(buildMetricArchiveExport(fixture.datasets, fixture.exportedAt)), fixture);
  fixture.datasets.metrics.push(fixture.datasets.metrics[0]);
  assert.throws(() => buildMetricArchiveExport(fixture.datasets), /duplicate/);
});
