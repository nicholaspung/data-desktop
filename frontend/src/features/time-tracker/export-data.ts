// Versioned handoff to Productivity. Keep raw source metadata in the archive;
// category IDs must remain resolvable even when a table has hidden columns.
export function buildTimeTrackerExport(
  entries: Record<string, unknown>[],
  categories: Record<string, unknown>[],
  exportedAt = new Date().toISOString()
): string {
  return JSON.stringify({
    format: "data-desktop-time-tracker",
    version: 1,
    exportedAt,
    entries,
    categories,
  }, null, 2);
}
