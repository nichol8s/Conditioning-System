import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, Check, Plus, Wrench } from "lucide-react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { apiFetch } from "../api/client";
import { useAppStore } from "../stores/useAppStore";
import type { MaintenanceRecord } from "../types";
import { EmptyState, ErrorBanner, PageHeader, SectionCard, StatusPill } from "../components/DesignSystem";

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
    queryFn: () =>
      apiFetch<Array<{ id: number; timestamp: string; overall_score: number | null; condition_category: string; critical_warnings: string[] }>>(
        `/health/history?asset_id=${selectedAssetId}&data_source=${operatingMode}&limit=100`
      ),
    enabled: Boolean(selectedAssetId),
  });

  const { data: rul } = useQuery({
    queryKey: ["rul", selectedAssetId, operatingMode],
    queryFn: () =>
      apiFetch<{ available: boolean; estimated_hours_remaining: number | null; uncertainty_hours: number | null; message: string; reason?: string }>(
        `/rul/${selectedAssetId}?data_source=${operatingMode}`
      ),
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
    <div className="space-y-6">
      <PageHeader
        eyebrow="INTELLIGENCE // RELIABILITY"
        title="Predictive Maintenance &amp; RUL"
        description="Multimodal health degradation history, conservative RUL trend estimation, and maintenance work-order lifecycle."
      />

      {errMsg && <ErrorBanner message={errMsg} />}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2">
          <SectionCard title={`Asset Health History (${operatingMode})`}>
            {chartData.length === 0 ? (
              <EmptyState title="No Health History" description="Run simulation, replay, or live monitoring to persist health assessments." />
            ) : (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData}>
                    <CartesianGrid stroke="#1c1c1c" strokeDasharray="3 3" />
                    <XAxis dataKey="time" stroke="#666666" tick={{ fontSize: 10 }} />
                    <YAxis domain={[0, 100]} stroke="#666666" tick={{ fontSize: 11 }} />
                    <Tooltip contentStyle={{ backgroundColor: "#111111", borderColor: "#242424", fontSize: 12, color: "#F5F5F5" }} />
                    <Line type="monotone" dataKey="score" name="Health Index" stroke="#00E5B0" strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </SectionCard>
        </div>

        <SectionCard title="Remaining Useful Life (RUL)" right={<CalendarClock className="w-4 h-4 text-[#00E5B0]" />}>
          <div className="space-y-3 text-xs">
            {rul ? (
              <div className="bg-[#080808] p-3.5 rounded-xl border border-[#242424] space-y-2">
                <StatusPill status={rul.available ? "experimental" : "unavailable"} label={rul.available ? "Trend Available (Experimental)" : "RUL Unavailable"} />
                <div className="text-sm font-semibold text-[#F5F5F5]">{rul.message}</div>
                {rul.reason && <div className="text-[#888888]">{rul.reason}</div>}
              </div>
            ) : (
              <div className="text-[#737373]">Select an asset to evaluate RUL availability.</div>
            )}

            <div className="bg-[#080808] p-3.5 rounded-xl border border-[#242424] space-y-1">
              <div className="font-semibold text-[#F5F5F5]">Inspection Guidance</div>
              <div className="text-[#888888]">
                {latestHealth?.condition_category === "Critical"
                  ? "Critical condition detected. Isolate machine and perform qualified human inspection immediately."
                  : latestHealth?.condition_category === "High risk" || latestHealth?.condition_category === "Moderate wear"
                  ? "Schedule physical inspection and verify tool or bearing wear."
                  : "No immediate intervention indicated; continue scheduled monitoring."}
              </div>
            </div>
          </div>
        </SectionCard>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <SectionCard title="Schedule Work Order" right={<Plus className="w-4 h-4 text-[#00E5B0]" />}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createWo.mutate();
            }}
            className="space-y-3 text-xs"
          >
            <input required placeholder="Work order title" value={title} onChange={(e) => setTitle(e.target.value)} className="w-full bg-[#080808] border border-[#242424] rounded-lg px-3 py-2" />
            <div className="grid grid-cols-2 gap-2">
              <select value={mType} onChange={(e) => setMType(e.target.value)} className="bg-[#080808] border border-[#242424] rounded-lg px-2.5 py-2">
                <option value="preventive">Preventive</option>
                <option value="corrective">Corrective</option>
                <option value="inspection">Inspection</option>
                <option value="calibration">Calibration</option>
              </select>
              <select value={priority} onChange={(e) => setPriority(e.target.value)} className="bg-[#080808] border border-[#242424] rounded-lg px-2.5 py-2">
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </select>
            </div>
            <input placeholder="Assigned technician" value={assignedTo} onChange={(e) => setAssignedTo(e.target.value)} className="w-full bg-[#080808] border border-[#242424] rounded-lg px-3 py-2" />
            <button type="submit" disabled={createWo.isPending} className="w-full py-2.5 rounded-xl bg-[#00E5B0] hover:bg-[#00cca0] text-black font-semibold">
              Create Work Order
            </button>
          </form>
        </SectionCard>

        <div className="lg:col-span-2">
          <SectionCard title={`Maintenance Work Orders (${workOrders.length})`} right={<Wrench className="w-4 h-4 text-[#FFB547]" />}>
            {workOrders.length === 0 ? (
              <EmptyState title="No Work Orders" description="Create a preventive or corrective maintenance work order on the left." />
            ) : (
              <div className="space-y-2">
                {workOrders.map((wo) => (
                  <div key={wo.id} className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-[#080808] border border-[#242424] text-xs">
                    <div>
                      <div className="font-semibold text-[#F5F5F5]">
                        <span className="font-mono text-[#00E5B0] mr-2">{wo.work_order_code}</span>
                        {wo.title}
                      </div>
                      <div className="text-[#888888] mt-0.5">
                        {wo.maintenance_type} &bull; Priority: {wo.priority} {wo.assigned_to ? `• ${wo.assigned_to}` : ""}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusPill status={wo.status} />
                      {wo.status !== "completed" && (
                        <button
                          type="button"
                          onClick={() => completeWo.mutate(wo.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#22C55E]/15 border border-[#22C55E]/35 text-[#22C55E]"
                        >
                          <Check className="w-3 h-3" /> Complete
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </SectionCard>
        </div>
      </div>
    </div>
  );
}
