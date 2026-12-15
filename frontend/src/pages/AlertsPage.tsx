import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, BellRing, Check, CheckCircle2 } from "lucide-react";
import { apiFetch } from "../api/client";
import { useAppStore } from "../stores/useAppStore";
import type { AlertItem } from "../types";
import { EmptyState, ErrorBanner, LoadingState, PageHeader, StatusPill } from "../components/DesignSystem";

export function AlertsPage() {
  const { selectedAssetId } = useAppStore();
  const qc = useQueryClient();
  const [severityFilter, setSeverityFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [sourceFilter, setSourceFilter] = useState("");
  const [resolveNotes, setResolveNotes] = useState<Record<number, string>>({});
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const queryParams = new URLSearchParams();
  if (severityFilter) queryParams.set("severity", severityFilter);
  if (statusFilter) queryParams.set("status", statusFilter);
  if (sourceFilter) queryParams.set("data_source", sourceFilter);

  const { data: alerts = [], isLoading } = useQuery({
    queryKey: ["alerts", severityFilter, statusFilter, sourceFilter],
    queryFn: () => apiFetch<AlertItem[]>(`/alerts?${queryParams.toString()}`),
    refetchInterval: 4000,
  });

  const ackMut = useMutation({
    mutationFn: (id: number) => apiFetch(`/alerts/${id}/acknowledge`, { method: "POST", body: JSON.stringify({ actor: "operator" }) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["alerts"] }),
  });

  const resolveMut = useMutation({
    mutationFn: ({ id, note }: { id: number; note: string }) =>
      apiFetch(`/alerts/${id}/resolve`, { method: "POST", body: JSON.stringify({ actor: "operator", note }) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["alerts"] }),
    onError: (e: Error) => setErrMsg(e.message),
  });

  const triggerTest = async () => {
    if (!selectedAssetId) {
      setErrMsg("Select an asset first.");
      return;
    }
    const res = await apiFetch<{ alert_id: number }>(`/alerts/test-notification?asset_id=${selectedAssetId}`, { method: "POST" });
    setInfoMsg(`Test alert #${res.alert_id} logged (simulation isolated from external email).`);
    qc.invalidateQueries({ queryKey: ["alerts"] });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="INTELLIGENCE // INCIDENT QUEUE"
        title="Alerts"
        description="Deduplicated industrial alerts with cooldowns, acknowledgement, resolution notes, and strict simulation isolation."
        actions={
          <button type="button" onClick={triggerTest} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#242424] bg-[#111111] hover:border-[#363636] text-xs">
            <BellRing className="w-3.5 h-3.5 text-[#00E5B0]" /> Trigger Test Alert
          </button>
        }
      />

      {errMsg && <ErrorBanner message={errMsg} />}
      {infoMsg && <div className="bg-[#00E5B0]/10 border border-[#00E5B0]/30 text-[#00E5B0] rounded-xl px-4 py-2.5 text-xs">{infoMsg}</div>}

      <div className="flex flex-wrap gap-2 text-xs">
        <select aria-label="Filter severity" value={severityFilter} onChange={(e) => setSeverityFilter(e.target.value)} className="bg-[#111111] border border-[#242424] rounded-lg px-3 py-2">
          <option value="">All Severities</option>
          <option value="critical">Critical</option>
          <option value="warning">Warning</option>
          <option value="info">Info</option>
        </select>
        <select aria-label="Filter status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="bg-[#111111] border border-[#242424] rounded-lg px-3 py-2">
          <option value="">All Statuses</option>
          <option value="open">Open</option>
          <option value="acknowledged">Acknowledged</option>
          <option value="resolved">Resolved</option>
        </select>
        <select aria-label="Filter source" value={sourceFilter} onChange={(e) => setSourceFilter(e.target.value)} className="bg-[#111111] border border-[#242424] rounded-lg px-3 py-2">
          <option value="">All Data Sources</option>
          <option value="live">Live</option>
          <option value="simulation">Simulation</option>
          <option value="replay">Replay</option>
        </select>
      </div>

      {isLoading ? (
        <LoadingState />
      ) : alerts.length === 0 ? (
        <EmptyState title="No Matching Alerts" description="No alerts match the selected severity, status, or data source filters." />
      ) : (
        <div className="space-y-3">
          {alerts.map((al) => (
            <div key={al.id} className="bg-[#111111] border border-[#242424] rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <AlertTriangle className={`w-4 h-4 ${al.severity === "critical" ? "text-[#FF4545]" : al.severity === "warning" ? "text-[#FFB547]" : "text-[#00E5B0]"}`} />
                  <span className="font-display font-semibold text-sm text-[#F5F5F5]">{al.title}</span>
                  <StatusPill status={al.severity} />
                  <StatusPill status={al.status} />
                  <span className="font-mono px-2 py-0.5 rounded bg-[#080808] border border-[#242424] text-[#888888]">
                    src:{al.data_source} &bull; x{al.occurrence_count}
                  </span>
                </div>
                <div className="text-[#A3A3A3]">{al.message}</div>
                <div className="font-mono text-[11px] text-[#737373]">
                  Asset #{al.asset_id} &bull; {al.category} &bull; First seen: {new Date(al.first_seen_at).toLocaleString()}
                </div>
                {al.resolution_note && <div className="text-[#22C55E]">Resolution: {al.resolution_note}</div>}
              </div>

              {al.status !== "resolved" && (
                <div className="flex flex-wrap items-center gap-2">
                  {al.status === "open" && (
                    <button type="button" onClick={() => ackMut.mutate(al.id)} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#FFB547]/15 border border-[#FFB547]/35 text-[#FFB547]">
                      <Check className="w-3.5 h-3.5" /> Acknowledge
                    </button>
                  )}
                  <input
                    placeholder="Resolution note..."
                    value={resolveNotes[al.id] || ""}
                    onChange={(e) => setResolveNotes({ ...resolveNotes, [al.id]: e.target.value })}
                    className="bg-[#080808] border border-[#242424] rounded-lg px-2.5 py-1.5 text-[#F5F5F5]"
                  />
                  <button
                    type="button"
                    onClick={() => resolveMut.mutate({ id: al.id, note: resolveNotes[al.id] || "Verified and resolved by operator" })}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#22C55E] text-black font-semibold"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Resolve
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
