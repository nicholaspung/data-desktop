import { useState } from "react";
import { Download } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { GetRecords } from "../../../wailsjs/go/backend/App";
import { ApiService } from "@/services/api";
import { buildTimeTrackerExport } from "./export-data";

export function TimeTrackerExportButton() {
  const [busy, setBusy] = useState(false);
  const handleExport = async () => {
    setBusy(true);
    try {
      // Read the database, not the filtered UI store. Call Wails directly so a
      // failed read cannot be mistaken for an empty dataset by ApiService.
      const entries = await GetRecords("time_entries", false);
      const categories = await GetRecords("time_categories", false);
      const contents = buildTimeTrackerExport(entries ?? [], categories ?? []);
      const savedPath = await ApiService.saveExportBlob(
        new Blob([contents], { type: "application/json" }),
        `time-tracker-${new Date().toISOString().replace(/[:.]/g, "-")}.json`
      );
      if (savedPath) toast.success("Time tracker exported", {
        description: `${entries?.length ?? 0} entries and ${categories?.length ?? 0} categories. Import this file in Productivity → Time Tracker → Settings. The file contains readable personal data.`,
      });
    } catch {
      toast.error("Unable to export time tracker. No complete export was saved.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Button variant="outline" disabled={busy} onClick={handleExport} className="gap-2">
      <Download className="h-4 w-4" />
      {busy ? "Exporting…" : "Export for Productivity"}
    </Button>
  );
}
