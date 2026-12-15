import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Pause, Play, Radio, Square } from "lucide-react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { apiFetch } from "../api/client";
import { useAssetTelemetry } from "../hooks/useAssetTelemetry";
import { useAppStore } from "../stores/useAppStore";
import type { Sensor } from "../types";
import { EmptyState, ErrorBanner, MetricCard, StatusBadge } from "../components/UiPrimitives";

export function LiveMonitoringPage() {
  const { selectedAssetId, operatingMode, tempUnit } = useAppStore();
  const telemetry = useAssetTelemetry(selectedAssetId);
  const [windowPoints, setWindowPoints] = useState(60);
  const [selectedLiveSensorId, setSelectedLiveSensorId] = useState<string>("");
  const [liveMsg, setLiveMsg] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const { data: sensors = [] } = useQuery({
    queryKey: ["sensors", selectedAssetId],
    queryFn: () => apiFetch<Sensor[]>(`/sensors?asset_id=${selectedAssetId}`),
    enabled: Boolean(selectedAssetId),
  });

  const liveSensors = sensors.filter((s) => s.protocol === "serial" || s.protocol === "mqtt");
  const snap = telemetry.snapshot;
  const waveform = (snap?.waveform || []).slice(-windowPoints);
  const tf = snap?.time_features;
  const tempVal = snap?.thermal?.current_temp_c;

  const startLive = async () => {
    setErrMsg(null);
    setLiveMsg(null);
    const sid = Number(selectedLiveSensorId || liveSensors[0]?.id);
    if (!selectedAssetId || !sid) {
      setErrMsg("Assign a Serial or MQTT sensor to this asset on Asset Management before starting Live Mode.");
      return;
    }
    try {
      const res = await apiFetch<{ connected: boolean; connection_status: string; error?: string }>("/live/start", {
        method: "POST",
        body: JSON.stringify({ asset_id: selectedAssetId, sensor_id: sid }),
      });
      if (!res.connected) {
        setErrMsg(`Hardware disconnected (${res.connection_status}): ${res.error || "No physical device detected"}.`);
      } else {
        setLiveMsg("Live hardware acquisition started.");
      }
    } catch (e) {
      setErrMsg((e as Error).message);
    }
  };

  const stopLive = async () => {
    if (!selectedAssetId) return;
    await apiFetch(`/live/stop/${selectedAssetId}`, { method: "POST" });
    setLiveMsg("Live session stopped.");
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Live Monitoring</h1>
          <p className="text-xs text-slate-400">
            Triaxial acceleration waveforms &amp; thermal telemetry &bull; Pausing display preserves backend acquisition
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="text-xs text-slate-400 flex items-center gap-1.5">
            Window:
            <select value={windowPoints} onChange={(e) => setWindowPoints(Number(e.target.value))} className="bg-vertex-panel border border-vertex-border rounded-lg px-2 py-1 text-xs text-slate-100">
              <option value={30}>30 pts</option>
              <option value={60}>60 pts</option>
              <option value={120}>120 pts</option>
            </select>
          </label>
          <button
            type="button"
            onClick={() => telemetry.setPausedDisplay(!telemetry.pausedDisplay)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-vertex-border bg-vertex-panel text-xs font-medium hover:bg-slate-800"
          >
            {telemetry.pausedDisplay ? <Play className="w-3.5 h-3.5 text-emerald-400" /> : <Pause className="w-3.5 h-3.5 text-amber-400" />}
            {telemetry.pausedDisplay ? "Resume Display" : "Pause Display"}
          </button>
        </div>
      </div>

      {/* Live Hardware Controls when in Live Mode */}
      {operatingMode === "live" && (
        <div className="bg-vertex-panel border border-vertex-border rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            <Radio className="w-4 h-4 text-cyan-400" />
            <span className="font-semibold">Live Hardware Adapter:</span>
            <select
              value={selectedLiveSensorId || liveSensors[0]?.id || ""}
              onChange={(e) => setSelectedLiveSensorId(e.target.value)}
              className="bg-vertex-surface border border-vertex-border rounded px-2 py-1"
            >
              {liveSensors.length === 0 ? <option value="">No Serial/MQTT sensor configured</option> : liveSensors.map((s) => <option key={s.id} value={s.id}>{s.sensor_code} ({s.protocol})</option>)}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={startLive} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold">
              <Play className="w-3.5 h-3.5" /> Connect Live
            </button>
            <button type="button" onClick={stopLive} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-white">
              <Square className="w-3.5 h-3.5" /> Disconnect
            </button>
          </div>
        </div>
      )}

      {errMsg && <ErrorBanner message={errMsg} />}
      {liveMsg && <div className="bg-emerald-500/10 border border-emerald-500/40 text-emerald-300 rounded-lg px-4 py-2 text-xs">{liveMsg}</div>}

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <MetricCard title="Sensor Status" value={snap?.connection_status || "Disconnected"} subtitle={`Quality: ${snap?.data_quality || "unavailable"}`} />
        <MetricCard title="Accel RMS" value={tf?.rms != null ? `${Number(tf.rms).toFixed(3)} g` : "N/A"} subtitle={tf?.velocity_rms_mms != null ? `Vel: ${Number(tf.velocity_rms_mms).toFixed(2)} mm/s` : undefined} />
        <MetricCard title="Peak Amplitude" value={tf?.peak_amplitude != null ? `${Number(tf.peak_amplitude).toFixed(3)} g` : "N/A"} subtitle={`fs: ${snap?.sampling_rate_hz || "—"} Hz`} />
        <MetricCard
          title="Temperature"
          value={tempVal != null ? (tempUnit === "F" ? `${((tempVal * 9) / 5 + 32).toFixed(1)} °F` : `${tempVal.toFixed(1)} °C`) : "N/A"}
          subtitle={snap?.thermal?.rule_status || "No thermal stream"}
        />
        <MetricCard title="Last Update" value={telemetry.lastEventAt ? new Date(telemetry.lastEventAt).toLocaleTimeString() : "Never"} subtitle={`Source: ${telemetry.dataSource}`} />
      </div>

      {!snap || waveform.length === 0 ? (
        <EmptyState
          title="Sensor Disconnected / No Telemetry Stream"
          description="No real or simulated waveform is currently streaming for this asset. Start a hardware connection, simulation, or dataset replay."
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-vertex-panel border border-vertex-border rounded-xl p-4">
            <div className="flex justify-between items-center mb-2">
              <h2 className="text-sm font-semibold">Triaxial Acceleration (X, Y, Z) [g]</h2>
              <StatusBadge status={telemetry.dataSource} />
            </div>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={waveform}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="seq" stroke="#64748b" tick={{ fontSize: 11 }} />
                  <YAxis stroke="#64748b" tick={{ fontSize: 11 }} />
                  <Tooltip contentStyle={{ backgroundColor: "#0f172a", borderColor: "#334155", fontSize: 12 }} />
                  <Legend />
                  <Line type="monotone" dataKey="x" name="X (g)" stroke="#06b6d4" dot={false} isAnimationActive={false} />
                  <Line type="monotone" dataKey="y" name="Y (g)" stroke="#10b981" dot={false} isAnimationActive={false} />
                  <Line type="monotone" dataKey="z" name="Z (g)" stroke="#f59e0b" dot={false} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-vertex-panel border border-vertex-border rounded-xl p-4">
            <div className="flex justify-between items-center mb-2">
              <h2 className="text-sm font-semibold">Vector Magnitude [g] &amp; Temperature [°C]</h2>
              <StatusBadge status={snap.thermal?.rule_status || "normal"} />
            </div>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={waveform}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="seq" stroke="#64748b" tick={{ fontSize: 11 }} />
                  <YAxis yAxisId="left" stroke="#64748b" tick={{ fontSize: 11 }} />
                  <YAxis yAxisId="right" orientation="right" stroke="#f43f5e" tick={{ fontSize: 11 }} />
                  <Tooltip contentStyle={{ backgroundColor: "#0f172a", borderColor: "#334155", fontSize: 12 }} />
                  <Legend />
                  <Line yAxisId="left" type="monotone" dataKey="mag" name="Magnitude (g)" stroke="#38bdf8" dot={false} isAnimationActive={false} />
                  <Line yAxisId="right" type="monotone" dataKey="temp_c" name="Temp (°C)" stroke="#f43f5e" dot={false} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
