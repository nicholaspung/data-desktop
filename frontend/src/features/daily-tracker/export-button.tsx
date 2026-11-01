import { useState } from "react";
import { Download } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { GetRecords } from "../../../wailsjs/go/backend/App";
import { ApiService } from "@/services/api";
import { buildMetricArchiveExport, metricArchiveDatasets } from "./export-data";

export function MetricArchiveExportButton() {
  const [busy, setBusy] = useState(false);
  const handleExport = async () => {
    setBusy(true);
    try {
      const datasets = {} as Record<(typeof metricArchiveDatasets)[number], Record<string, unknown>[]>;
      // Read complete datasets directly; UI filters/privacy/pagination must not
      // hide history, and ApiService's empty-array error fallback is unsuitable.
      for (const kind of metricArchiveDatasets) datasets[kind] = await GetRecords(kind, false) ?? [];
      const contents = buildMetricArchiveExport(datasets);
      const path = await ApiService.saveExportBlob(new Blob([contents], { type: "application/json" }),
        `metrics-archive-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
      if (path) toast.success("Metrics archive exported", {
        description: "Import in Productivity → Legacy Data → Import Metrics. Includes all metric history and experiment metadata, including private records. Image files are not included. Keep this readable file private.",
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to export metrics. No complete archive was saved.");
    } finally { setBusy(false); }
  };
  return <Button variant="outline" disabled={busy} onClick={handleExport} className="gap-2">
    <Download className="h-4 w-4" />{busy ? "Exporting…" : "Export Metrics for Productivity"}
  </Button>;
}
