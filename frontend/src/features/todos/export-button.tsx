import { useState } from "react";
import { Download } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { GetRecords } from "../../../wailsjs/go/backend/App";
import { ApiService } from "@/services/api";
import { buildTodosExport } from "./export-data";

export function TodosExportButton() {
  const [busy, setBusy] = useState(false);
  const handleExport = async () => {
    setBusy(true);
    try {
      // Direct Wails reads throw on failure; ApiService can mask failed reads.
      const todos = await GetRecords("todos", false);
      const contents = buildTodosExport(todos ?? []);
      const saved = await ApiService.saveExportBlob(new Blob([contents], { type: "application/json" }),
        `todos-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
      if (saved) toast.success("To-dos exported", { description: `${todos?.length ?? 0} saved tasks, including private and completed tasks. Import in Productivity → To-dos → Import. This file contains readable personal data.` });
    } catch {
      toast.error("Unable to export to-dos. No complete export was saved.");
    } finally { setBusy(false); }
  };
  return <Button variant="outline" disabled={busy} onClick={handleExport} className="gap-2">
    <Download className="h-4 w-4" />{busy ? "Exporting…" : "Export for Productivity"}
  </Button>;
}
