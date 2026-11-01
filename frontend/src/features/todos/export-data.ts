// Read complete database records, including private/completed tasks and fields
// absent from the visible list. Keep source timestamps and IDs unchanged.
export function buildTodosExport(
  todos: Record<string, unknown>[],
  timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone,
  exportedAt = new Date().toISOString(),
): string {
  return JSON.stringify({ format: "data-desktop-todos", version: 1, exportedAt, timeZone, todos }, null, 2);
}
