import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Thermometer } from "lucide-react";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { apiFetch } from "../api/client";
import { useAssetTelemetry } from "../hooks/useAssetTelemetry";
import { useAppStore } from "../stores/useAppStore";
import type { Asset } from "../types";
import { DataReadout, EmptyState, ErrorBanner, PageHeader, SectionCard, StatusPill } from "../components/DesignSystem";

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
    if (c === null || c === undefined) return "—";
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
    <div className="space-y-6">
      <PageHeader
        eyebrow="MONITOR // THERMAL TELEMETRY"
        title="Thermal Analysis"
        description="Asset-specific temperature thresholds, baseline deviation, rate-of-change, and rolling z-score anomaly indicators."
        actions={<StatusPill status={liveTherm?.rule_status || (probeResult?.rule_status as string) || "unknown"} />}
      />

      {errMsg && <ErrorBanner message={errMsg} />}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <DataReadout title="Current Temperature" value={formatTemp(liveTherm?.current_temp_c ?? (probeResult?.current_temp_c as number | undefined))} subtitle={`Baseline: ${formatTemp(asset?.baseline_temp_c)}`} icon={<Thermometer className="w-4 h-4 text-[#00E5B0]" />} />
        <DataReadout title="Warn / Max Limits" value={`${formatTemp(asset?.warn_temp_c)} / ${formatTemp(asset?.max_temp_c)}`} subtitle="Machine configured" />
        <DataReadout title="Rate of Change" value={liveTherm ? `${liveTherm.rate_of_change_c_per_min}` : probeResult ? `${String(probeResult.rate_of_change_c_per_min)}` : "—"} unit="°C/min" />
        <DataReadout title="Statistical Anomaly" value={liveTherm ? (liveTherm.statistical_anomaly.is_anomalous ? `Outlier (z=${liveTherm.statistical_anomaly.z_score})` : `Normal (z=${liveTherm.statistical_anomaly.z_score})`) : "Awaiting"} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2">
          <SectionCard title={`Temperature History (${operatingMode})`}>
            {chartData.length === 0 ? (
              <EmptyState title="No Thermal Readings" description="Start a simulation, replay, or live sensor session to observe temperature curves." />
            ) : (
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData}>
                    <CartesianGrid stroke="#1c1c1c" strokeDasharray="3 3" />
                    <XAxis dataKey="time" stroke="#666666" tick={{ fontSize: 10 }} />
                    <YAxis stroke="#666666" tick={{ fontSize: 11 }} />
                    <Tooltip contentStyle={{ backgroundColor: "#111111", borderColor: "#242424", fontSize: 12, color: "#F5F5F5" }} />
                    {asset && <ReferenceLine y={tempUnit === "F" ? (asset.warn_temp_c * 9) / 5 + 32 : asset.warn_temp_c} stroke="#FFB547" strokeDasharray="4 4" label="Warn" />}
                    {asset && <ReferenceLine y={tempUnit === "F" ? (asset.max_temp_c * 9) / 5 + 32 : asset.max_temp_c} stroke="#FF4545" strokeDasharray="4 4" label="Max" />}
                    <Line type="monotone" dataKey="temp" name={`Temp (°${tempUnit})`} stroke="#FF4545" dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </SectionCard>
        </div>

        <SectionCard title="Threshold Evaluation" subtitle="Test temperature against asset limits">
          <div className="space-y-4 text-xs">
            <label className="block space-y-2">
              <span className="text-[#888888]">
                Test Temperature: <strong className="font-mono text-[#F5F5F5]">{probeTemp} °C</strong> ({((probeTemp * 9) / 5 + 32).toFixed(1)} °F)
              </span>
              <input type="range" min={10} max={130} value={probeTemp} onChange={(e) => setProbeTemp(Number(e.target.value))} className="w-full accent-[#00E5B0]" />
            </label>
            <button type="button" onClick={evaluateManual} className="w-full py-2.5 rounded-xl bg-[#00E5B0] hover:bg-[#00cca0] text-black font-semibold">
              Analyze Thermal State
            </button>
            {probeResult && (
              <div className="bg-[#080808] p-3.5 rounded-xl border border-[#242424] space-y-2">
                <div className="flex justify-between items-center">
                  <span className="text-[#888888]">Rule Status:</span>
                  <StatusPill status={String(probeResult.rule_status)} />
                </div>
                <div>Deviation from Baseline: <strong className="font-mono">{String(probeResult.deviation_from_baseline_c)} °C</strong></div>
                <div className="text-[#737373]">{String(probeResult.limitations)}</div>
              </div>
            )}
          </div>
        </SectionCard>
      </div>
    </div>
  );
}
