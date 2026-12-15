import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Thermometer } from "lucide-react";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { apiFetch } from "../api/client";
import { useAssetTelemetry } from "../hooks/useAssetTelemetry";
import { useAppStore } from "../stores/useAppStore";
import type { Asset } from "../types";
import { EmptyState, ErrorBanner, MetricCard, StatusBadge } from "../components/UiPrimitives";

export function ThermalAnalysisPage() {
  const { selectedAssetId, operatingMode, tempUnit } = useAppStore();
  const telemetry = useAssetTelemetry(selectedAssetId);
  const [probeTemp, setProbeTemp] = useState(45);
  const [probeResult, setProbeResult] = useState<Record<string, unknown> | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const { data: assets = [] } = useQuery({
    queryKey: ["assets"],
    queryFn: () => apiFetch<Asset[]>("/assets"),
  });
  const asset = assets.find((a) => a.id === selectedAssetId) || assets[0];

  const { data: readings = [] } = useQuery({
    queryKey: ["thermal-readings", selectedAssetId, operatingMode],
    queryFn: () => apiFetch<Array<{ id: number; timestamp: string; temperature_c: number | null }>>(`/readings?asset_id=${selectedAssetId}&data_source=${operatingMode}&limit=120`),
    enabled: Boolean(selectedAssetId),
    refetchInterval: 4000,
  });

  const formatTemp = (c: number | null | undefined) => {
    if (c === null || c === undefined) return "Unavailable";
    return tempUnit === "F" ? `${((c * 9) / 5 + 32).toFixed(1)} °F` : `${c.toFixed(1)} °C`;
  };

  const evaluateManual = async () => {
    if (!selectedAssetId) {
      setErrMsg("Select an asset first.");
      return;
    }
    setErrMsg(null);
    try {
      const hist = readings.map((r) => r.temperature_c).filter((t): t is number => t !== null).slice(-20).reverse();
      const res = await apiFetch<Record<string, unknown>>("/thermal/analyze", {
        method: "POST",
        body: JSON.stringify({
          asset_id: selectedAssetId,
          data_source: operatingMode,
          current_temp_c: probeTemp,
          history_temps_c: hist,
        }),
      });
      setProbeResult(res);
    } catch (e) {
      setErrMsg((e as Error).message);
    }
  };

  const liveTherm = telemetry.snapshot?.thermal;
  const chartData = [...readings]
    .reverse()
    .filter((r) => r.temperature_c !== null)
    .map((r) => ({
      time: new Date(r.timestamp).toLocaleTimeString(),
      temp: tempUnit === "F" ? Number((((r.temperature_c as number) * 9) / 5 + 32).toFixed(2)) : r.temperature_c,
    }));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Thermal Analysis</h1>
          <p className="text-xs text-slate-400">Asset-specific temperature thresholds, baseline deviation, rate-of-change, and statistical anomaly detection</p>
        </div>
        <StatusBadge status={liveTherm?.rule_status || (probeResult?.rule_status as string) || "unknown"} />
      </div>

      {errMsg && <ErrorBanner message={errMsg} />}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <MetricCard title="Current Temperature" value={formatTemp(liveTherm?.current_temp_c ?? (probeResult?.current_temp_c as number | undefined))} subtitle={`Baseline: ${formatTemp(asset?.baseline_temp_c)}`} icon={<Thermometer className="w-4 h-4 text-cyan-400" />} />
        <MetricCard title="Asset Limits (Warn / Max)" value={`${formatTemp(asset?.warn_temp_c)} / ${formatTemp(asset?.max_temp_c)}`} subtitle="Configured per machine" />
        <MetricCard title="Rate of Change" value={liveTherm ? `${liveTherm.rate_of_change_c_per_min} °C/min` : probeResult ? `${String(probeResult.rate_of_change_c_per_min)} °C/min` : "N/A"} />
        <MetricCard
          title="Statistical Anomaly"
          value={
            liveTherm
              ? liveTherm.statistical_anomaly.is_anomalous
                ? `Anomalous (z=${liveTherm.statistical_anomaly.z_score})`
                : `Normal (z=${liveTherm.statistical_anomaly.z_score})`
              : "Awaiting stream"
          }
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 bg-vertex-panel border border-vertex-border rounded-xl p-4">
          <h2 className="text-sm font-semibold mb-2">Temperature History ({operatingMode})</h2>
          {chartData.length === 0 ? (
            <EmptyState title="No Thermal Readings" description="Start a simulation, replay, or live sensor session to view temperature trends." />
          ) : (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="time" stroke="#64748b" tick={{ fontSize: 10 }} />
                  <YAxis stroke="#64748b" tick={{ fontSize: 11 }} />
                  <Tooltip contentStyle={{ backgroundColor: "#0f172a", borderColor: "#334155", fontSize: 12 }} />
                  {asset && <ReferenceLine y={tempUnit === "F" ? (asset.warn_temp_c * 9) / 5 + 32 : asset.warn_temp_c} stroke="#f59e0b" strokeDasharray="4 4" label="Warn" />}
                  {asset && <ReferenceLine y={tempUnit === "F" ? (asset.max_temp_c * 9) / 5 + 32 : asset.max_temp_c} stroke="#ef4444" strokeDasharray="4 4" label="Max" />}
                  <Line type="monotone" dataKey="temp" name={`Temp (°${tempUnit})`} stroke="#f43f5e" dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="bg-vertex-panel border border-vertex-border rounded-xl p-4 space-y-3 text-xs">
          <h2 className="text-sm font-semibold">Evaluate Temperature Against Asset Limits</h2>
          <label className="block space-y-1">
            <span className="text-slate-400">Test Temperature: {probeTemp} °C ({((probeTemp * 9) / 5 + 32).toFixed(1)} °F)</span>
            <input type="range" min={10} max={130} value={probeTemp} onChange={(e) => setProbeTemp(Number(e.target.value))} className="w-full" />
          </label>
          <button type="button" onClick={evaluateManual} className="w-full py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-semibold">
            Analyze Thermal State
          </button>
          {probeResult && (
            <div className="bg-vertex-surface p-3 rounded-lg border border-vertex-border space-y-1.5">
              <div className="flex justify-between">
                <span>Rule Status:</span>
                <StatusBadge status={String(probeResult.rule_status)} />
              </div>
              <div>Deviation from Baseline: <strong>{String(probeResult.deviation_from_baseline_c)} °C</strong></div>
              <div className="text-slate-400">{String(probeResult.limitations)}</div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
