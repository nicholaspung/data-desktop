export const metricArchiveDatasets = ["metric_categories", "metrics", "experiments", "experiment_metrics", "daily_logs"] as const;

// Export the raw records, including unknown fields, original IDs and references.
// This is a historical archive; image fields retain references, not file bytes.
export function buildMetricArchiveExport(
  datasets: Record<(typeof metricArchiveDatasets)[number], Record<string, unknown>[]>,
  exportedAt = new Date().toISOString(),
): string {
  let count = 0;
  for (const kind of metricArchiveDatasets) {
    if (!Array.isArray(datasets[kind])) throw new Error(`Missing ${kind} dataset.`);
    const ids = new Set<string>();
    for (const row of datasets[kind]) {
      if (typeof row.id !== "string" || !row.id || row.id.length > 500 || ids.has(row.id)) throw new Error(`Missing, oversized or duplicate ${kind} record ID.`);
      if (new TextEncoder().encode(JSON.stringify({ format: "data-desktop-metrics", version: 1, exportedAt, record: row })).length > 180_000)
        throw new Error(`A ${kind} record exceeds the supported archive size. No archive was saved.`);
      ids.add(row.id);
      count++;
    }
  }
  if (count > 100_000) throw new Error("This archive exceeds the supported 100,000 records.");
  const contents = JSON.stringify({ format: "data-desktop-metrics", version: 1, exportedAt, datasets }, null, 2);
  if (new TextEncoder().encode(contents).length > 32 * 1024 * 1024) throw new Error("This archive exceeds the supported 32 MiB file size.");
  return contents;
}
