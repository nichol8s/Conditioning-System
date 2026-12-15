import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, Check, Plus, Wrench } from "lucide-react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { apiFetch } from "../api/client";
import { useAppStore } from "../stores/useAppStore";
import type { MaintenanceRecord } from "../types";
import { EmptyState, ErrorBanner, StatusBadge } from "../components/UiPrimitives";

export function PredictiveMaintenancePage() {
  const { selectedAssetId, operatingMode } = useAppStore();
  const qc = useQueryClient();
  const [title, setTitle] = useState("");
  const [mType, setMType] = useState("preventive");
  const [priority, setPriority] = useState("medium");
  const [assignedTo, setAssignedTo] = useState("");
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const { data: healthHistory = [] } = useQuery({
    queryKey: ["health-history", selectedAssetId, operatingMode],
    queryFn: () => apiFetch<Array<{ id: number; timestamp: string; overall_score: number | null; condition_category: string; critical_warnings: string[] }>>(`/health/history?asset_id=${selectedAssetId}&data_source=${operatingMode}&limit=100`),
    enabled: Boolean(selectedAssetId),
  });

  const { data: rul } = useQuery({
    queryKey: ["rul", selectedAssetId, operatingMode],
    queryFn: () => apiFetch<{ available: boolean; estimated_hours_remaining: number | null; uncertainty_hours: number | null; message: string; reason?: string }>(`/rul/${selectedAssetId}?data_source=${operatingMode}`),
    enabled: Boolean(selectedAssetId),
  });

  const { data: workOrders = [] } = useQuery({
    queryKey: ["maintenance", selectedAssetId],
    queryFn: () => apiFetch<MaintenanceRecord[]>(`/maintenance?asset_id=${selectedAssetId || ""}`),
  });

  const createWo = useMutation({
    mutationFn: () => {
      if (!selectedAssetId) throw new Error("Select an asset first");
      return apiFetch("/maintenance", {
        method: "POST",
        body: JSON.stringify({
          asset_id: selectedAssetId,
          title,
          maintenance_type: mType,
          priority,
          assigned_to: assignedTo || undefined,
        }),
      });
    },
    onSuccess: () => {
      setTitle("");
      setErrMsg(null);
      qc.invalidateQueries({ queryKey: ["maintenance", selectedAssetId] });
    },
    onError: (e: Error) => setErrMsg(e.message),
  });

  const completeWo = useMutation({
    mutationFn: (id: number) => apiFetch(`/maintenance/${id}`, { method: "PATCH", body: JSON.stringify({ status: "completed" }) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["maintenance", selectedAssetId] }),
  });

  const chartData = healthHistory
    .filter((h) => h.overall_score !== null)
    .map((h) => ({ time: new Date(h.timestamp).toLocaleTimeString(), score: h.overall_score }));

  const latestHealth = healthHistory[healthHistory.length - 1];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold">Predictive Maintenance &amp; RUL</h1>
        <p className="text-xs text-slate-400">Degradation tracking, conservative RUL estimation, and maintenance work-order management</p>
      </div>

      {errMsg && <ErrorBanner message={errMsg} />}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 bg-vertex-panel border border-vertex-border rounded-xl p-4">
          <h2 className="text-sm font-semibold mb-2">Asset Health History ({operatingMode})</h2>
          {chartData.length === 0 ? (
            <EmptyState title="No Health History" description="Run simulation, replay, or live monitoring to record health assessments." />
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="time" stroke="#64748b" tick={{ fontSize: 10 }} />
                  <YAxis domain={[0, 100]} stroke="#64748b" tick={{ fontSize: 11 }} />
                  <Tooltip contentStyle={{ backgroundColor: "#0f172a", borderColor: "#334155", fontSize: 12 }} />
                  <Line type="monotone" dataKey="score" name="Health Index" stroke="#10b981" strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="bg-vertex-panel border border-vertex-border rounded-xl p-4 space-y-3 text-xs">
          <h2 className="text-sm font-semibold flex items-center gap-2">
            <CalendarClock className="w-4 h-4 text-cyan-400" /> Remaining Useful Life (RUL)
          </h2>
          {rul ? (
            <div className="bg-vertex-surface p-3 rounded-lg border border-vertex-border space-y-2">
              <StatusBadge status={rul.available ? "experimental" : "unavailable"} label={rul.available ? "Trend Available (Experimental)" : "RUL Unavailable"} />
              <div className="text-sm font-semibold text-slate-100">{rul.message}</div>
              {rul.reason && <div className="text-slate-400">{rul.reason}</div>}
            </div>
          ) : (
            <div className="text-slate-400">Select an asset to evaluate RUL availability.</div>
          )}

          <div className="bg-vertex-surface p-3 rounded-lg border border-vertex-border space-y-1">
            <div className="font-semibold text-slate-200">Inspection Recommendation</div>
            <div className="text-slate-300">
              {latestHealth?.condition_category === "Critical"
                ? "Critical condition detected. Stop or isolate equipment and perform qualified human inspection."
                : latestHealth?.condition_category === "High risk" || latestHealth?.condition_category === "Moderate wear"
                ? "Schedule physical inspection and verify tool/bearing condition."
                : "No immediate intervention indicated; continue scheduled monitoring."}
            </div>
          </div>
        </div>
      </div>

      {/* Maintenance Scheduling & Work Orders */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createWo.mutate();
          }}
          className="bg-vertex-panel border border-vertex-border rounded-xl p-4 space-y-3 text-xs"
        >
          <h2 className="text-sm font-semibold flex items-center gap-2"><Plus className="w-4 h-4 text-cyan-400" /> Schedule Work Order</h2>
          <input required placeholder="Work order title" value={title} onChange={(e) => setTitle(e.target.value)} className="w-full bg-vertex-surface border border-vertex-border rounded-lg px-2.5 py-1.5" />
          <div className="grid grid-cols-2 gap-2">
            <select value={mType} onChange={(e) => setMType(e.target.value)} className="bg-vertex-surface border border-vertex-border rounded-lg px-2 py-1.5">
              <option value="preventive">Preventive</option>
              <option value="corrective">Corrective</option>
              <option value="inspection">Inspection</option>
              <option value="calibration">Calibration</option>
            </select>
            <select value={priority} onChange={(e) => setPriority(e.target.value)} className="bg-vertex-surface border border-vertex-border rounded-lg px-2 py-1.5">
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="critical">Critical</option>
            </select>
          </div>
          <input placeholder="Assigned technician" value={assignedTo} onChange={(e) => setAssignedTo(e.target.value)} className="w-full bg-vertex-surface border border-vertex-border rounded-lg px-2.5 py-1.5" />
          <button type="submit" disabled={createWo.isPending} className="w-full py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-semibold">
            Create Work Order
          </button>
        </form>

        <div className="lg:col-span-2 bg-vertex-panel border border-vertex-border rounded-xl p-4">
          <h2 className="text-sm font-semibold flex items-center gap-2 mb-3"><Wrench className="w-4 h-4 text-amber-400" /> Maintenance Work Orders ({workOrders.length})</h2>
          {workOrders.length === 0 ? (
            <EmptyState title="No Work Orders" description="Create a preventive or corrective maintenance work order on the left." />
          ) : (
            <div className="space-y-2">
              {workOrders.map((wo) => (
                <div key={wo.id} className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-vertex-surface border border-vertex-border text-xs">
                  <div>
                    <div className="font-semibold text-slate-200">{wo.work_order_code} — {wo.title}</div>
                    <div className="text-slate-400">{wo.maintenance_type} &bull; Priority: {wo.priority} {wo.assigned_to ? `• ${wo.assigned_to}` : ""}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={wo.status} />
                    {wo.status !== "completed" && (
                      <button type="button" onClick={() => completeWo.mutate(wo.id)} className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600/20 border border-emerald-500/40 text-emerald-300 hover:bg-emerald-600/30">
                        <Check className="w-3 h-3" /> Complete
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
