import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, FileBarChart2 } from "lucide-react";
import { apiFetch, getApiBase } from "../api/client";
import { useAppStore } from "../stores/useAppStore";
import { LoadingSpinner } from "../components/UiPrimitives";

const REPORT_TYPES = [
  { value: "machine_health", label: "Machine Health Report" },
  { value: "vibration_analysis", label: "Vibration Analysis Report" },
  { value: "asset_inspection", label: "Asset Vision Inspection Report" },
  { value: "thermal", label: "Thermal & Alerts Report" },
  { value: "maintenance", label: "Maintenance Work Orders Report" },
  { value: "model_evaluation", label: "Model Evaluation Report" },
];

export function ReportsPage() {
  const { selectedAssetId, operatingMode } = useAppStore();
  const [reportType, setReportType] = useState("machine_health");
  const [sourceFilter, setSourceFilter] = useState<string>(operatingMode);

  const params = new URLSearchParams({ report_type: reportType, format: "json" });
  if (selectedAssetId) params.set("asset_id", String(selectedAssetId));
  if (sourceFilter) params.set("data_source", sourceFilter);

  const { data: report, isLoading } = useQuery({
    queryKey: ["report-preview", reportType, selectedAssetId, sourceFilter],
    queryFn: () => apiFetch<Record<string, unknown>>(`/reports/generate?${params.toString()}`),
  });

  const downloadUrl = (fmt: "csv" | "pdf") => {
    const p = new URLSearchParams({ report_type: reportType, format: fmt });
    if (selectedAssetId) p.set("asset_id", String(selectedAssetId));
    if (sourceFilter) p.set("data_source", sourceFilter);
    return `${getApiBase()}/api/v1/reports/generate?${p.toString()}`;
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Engineering Reports</h1>
          <p className="text-xs text-slate-400">Export CSV and PDF reports generated directly from persisted database records</p>
        </div>
        <div className="flex items-center gap-2">
          <a href={downloadUrl("csv")} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-vertex-border bg-vertex-panel text-xs hover:bg-slate-800">
            <Download className="w-3.5 h-3.5 text-cyan-400" /> Export CSV
          </a>
          <a href={downloadUrl("pdf")} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-xs font-semibold text-white">
            <FileBarChart2 className="w-3.5 h-3.5" /> Export PDF
          </a>
        </div>
      </div>

      <div className="flex flex-wrap gap-3 text-xs">
        <select value={reportType} onChange={(e) => setReportType(e.target.value)} className="bg-vertex-panel border border-vertex-border rounded-lg px-3 py-1.5">
          {REPORT_TYPES.map((rt) => <option key={rt.value} value={rt.value}>{rt.label}</option>)}
        </select>
        <select value={sourceFilter} onChange={(e) => setSourceFilter(e.target.value)} className="bg-vertex-panel border border-vertex-border rounded-lg px-3 py-1.5">
          <option value="">All Sources</option>
          <option value="live">Live Only</option>
          <option value="simulation">Simulation Only</option>
          <option value="replay">Replay Only</option>
        </select>
      </div>

      {isLoading ? (
        <LoadingSpinner />
      ) : (
        <div className="bg-vertex-panel border border-vertex-border rounded-xl p-4 space-y-3">
          <div className="text-xs text-slate-400">
            Generated Preview &bull; Filter: <strong>{String(report?.data_source_filter)}</strong>
          </div>
          <pre className="bg-vertex-surface border border-vertex-border rounded-lg p-3 text-xs font-mono overflow-x-auto max-h-[480px] text-slate-300">
            {JSON.stringify(report, null, 2)}
          </pre>
        </div>
      )}
    </div>
  );
}
