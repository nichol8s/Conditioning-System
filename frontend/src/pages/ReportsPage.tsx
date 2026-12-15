import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, FileBarChart2 } from "lucide-react";
import { apiFetch, getApiBase } from "../api/client";
import { useAppStore } from "../stores/useAppStore";
import { LoadingState, PageHeader, SectionCard } from "../components/DesignSystem";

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
    <div className="space-y-6">
      <PageHeader
        eyebrow="RESOURCES // EXPORTS"
        title="Engineering Reports"
        description="Generate structured CSV and ReportLab PDF diagnostics directly from persisted database telemetry."
        actions={
          <div className="flex items-center gap-2">
            <a href={downloadUrl("csv")} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#242424] bg-[#111111] hover:border-[#363636] text-xs">
              <Download className="w-3.5 h-3.5 text-[#00E5B0]" /> Export CSV
            </a>
            <a href={downloadUrl("pdf")} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#00E5B0] hover:bg-[#00cca0] text-xs font-semibold text-black">
              <FileBarChart2 className="w-3.5 h-3.5" /> Export PDF
            </a>
          </div>
        }
      />

      <div className="flex flex-wrap gap-3 text-xs">
        <select aria-label="Report Type" value={reportType} onChange={(e) => setReportType(e.target.value)} className="bg-[#111111] border border-[#242424] rounded-lg px-3 py-2">
          {REPORT_TYPES.map((rt) => <option key={rt.value} value={rt.value}>{rt.label}</option>)}
        </select>
        <select aria-label="Source Filter" value={sourceFilter} onChange={(e) => setSourceFilter(e.target.value)} className="bg-[#111111] border border-[#242424] rounded-lg px-3 py-2">
          <option value="">All Sources</option>
          <option value="live">Live Only</option>
          <option value="simulation">Simulation Only</option>
          <option value="replay">Replay Only</option>
        </select>
      </div>

      {isLoading ? (
        <LoadingState />
      ) : (
        <SectionCard title="Structured Report Preview" subtitle={`Filter: ${String(report?.data_source_filter ?? "all")}`}>
          <pre className="bg-[#080808] border border-[#242424] rounded-xl p-4 text-xs font-mono overflow-x-auto max-h-[500px] text-[#A3A3A3]">
            {JSON.stringify(report, null, 2)}
          </pre>
        </SectionCard>
      )}
    </div>
  );
}
