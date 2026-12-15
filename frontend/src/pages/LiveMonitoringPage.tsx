import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, Maximize2, Minimize2, Pause, Play, Radio, Square } from "lucide-react";
import { Brush, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { apiFetch } from "../api/client";
import { useAssetTelemetry } from "../hooks/useAssetTelemetry";
import { useAppStore } from "../stores/useAppStore";
import type { Sensor } from "../types";
import { DataReadout, EmptyState, ErrorBanner, PageHeader, SectionCard, StatusPill } from "../components/DesignSystem";

export function LiveMonitoringPage() {
  const { selectedAssetId, operatingMode, tempUnit } = useAppStore();
  const telemetry = useAssetTelemetry(selectedAssetId);
  const [windowPoints, setWindowPoints] = useState(60);
  const [fullscreenChart, setFullscreenChart] = useState(false);
  const [selectedLiveSensorId, setSelectedLiveSensorId] = useState<string>("");
  const [liveMsg, setLiveMsg] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const { data: sensors = [] } = useQuery({
    queryKey: ["sensors", selectedAssetId],
    queryFn: () => apiFetch<Sensor[]>(`/sensors?asset_id=${selectedAssetId}`),
    enabled: Boolean(selectedAssetId),
  });

  const liveSensors = sensors.filter((s) => s.protocol === "serial" || s.protocol === "mqtt");
  const sourceMatchesMode = telemetry.dataSource === operatingMode;
  const snap = sourceMatchesMode ? telemetry.snapshot : null;
  const waveform = (snap?.waveform || []).slice(-windowPoints);
  const tf = snap?.time_features;
  const tempVal = snap?.thermal?.current_temp_c;

  const startLive = async () => {
    setErrMsg(null);
    setLiveMsg(null);
    const sid = Number(selectedLiveSensorId || liveSensors[0]?.id);
    if (!selectedAssetId || !sid) {
      setErrMsg("Assign a Serial or MQTT sensor on Asset Management before connecting Live Mode.");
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
    setLiveMsg("Live session disconnected.");
  };

  const exportWindowCsv = () => {
    if (waveform.length === 0) return;
    const header = "seq,timestamp,x_g,y_g,z_g,magnitude_g,temp_c,quality\n";
    const rows = waveform
      .map((w) => `${w.seq},${w.t},${w.x ?? ""},${w.y ?? ""},${w.z ?? ""},${w.mag ?? ""},${w.temp_c ?? ""},${w.q}`)
      .join("\n");
    const blob = new Blob([header + rows], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `vertex_monitoring_asset_${selectedAssetId}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="MONITOR // LIVE WORKSPACE"
        title="Live Monitoring"
        description="Triaxial acceleration waveforms, vector magnitude, and thermal telemetry. Pausing display preserves backend acquisition."
        actions={
          <>
            <select
              aria-label="Time Window"
              value={windowPoints}
              onChange={(e) => setWindowPoints(Number(e.target.value))}
              className="bg-[#111111] border border-[#242424] rounded-lg px-3 py-2 text-xs text-[#F5F5F5]"
            >
              <option value={30}>30 samples</option>
              <option value={60}>60 samples</option>
              <option value={120}>120 samples</option>
            </select>
            <button
              type="button"
              onClick={() => telemetry.setPausedDisplay(!telemetry.pausedDisplay)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#242424] bg-[#111111] hover:border-[#363636] text-xs font-medium"
            >
              {telemetry.pausedDisplay ? <Play className="w-3.5 h-3.5 text-[#00E5B0]" /> : <Pause className="w-3.5 h-3.5 text-[#FFB547]" />}
              {telemetry.pausedDisplay ? "Resume Display" : "Pause Display"}
            </button>
            <button
              type="button"
              onClick={exportWindowCsv}
              disabled={waveform.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#242424] bg-[#111111] hover:border-[#363636] text-xs font-medium disabled:opacity-40"
            >
              <Download className="w-3.5 h-3.5" /> Export Window
            </button>
          </>
        }
      />

      {operatingMode === "live" && (
        <div className="bg-[#111111] border border-[#242424] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2.5">
            <Radio className="w-4 h-4 text-[#00E5B0]" />
            <span className="font-semibold text-[#F5F5F5]">Hardware Adapter:</span>
            <select
              value={selectedLiveSensorId || liveSensors[0]?.id || ""}
              onChange={(e) => setSelectedLiveSensorId(e.target.value)}
              className="bg-[#080808] border border-[#242424] rounded-lg px-2.5 py-1.5"
            >
              {liveSensors.length === 0 ? (
                <option value="">No Serial/MQTT sensor configured</option>
              ) : (
                liveSensors.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.sensor_code} ({s.protocol})
                  </option>
                ))
              )}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={startLive}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#00E5B0] hover:bg-[#00cca0] text-black font-semibold"
            >
              <Play className="w-3.5 h-3.5" /> Connect Live
            </button>
            <button
              type="button"
              onClick={stopLive}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#161616] border border-[#242424] text-[#F5F5F5]"
            >
              <Square className="w-3.5 h-3.5" /> Disconnect
            </button>
          </div>
        </div>
      )}

      {errMsg && <ErrorBanner message={errMsg} kind="hardware_disconnected" />}
      {liveMsg && <div className="bg-[#00E5B0]/10 border border-[#00E5B0]/30 text-[#00E5B0] rounded-xl px-4 py-2.5 text-xs">{liveMsg}</div>}

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <DataReadout
          title="Sensor Status"
          value={snap?.connection_status || "Disconnected"}
          subtitle={`Quality: ${snap?.data_quality || "unavailable"}`}
          tone={snap?.connection_status === "connected" ? "ok" : snap?.connection_status === "simulated" ? "warn" : "default"}
        />
        <DataReadout
          title="Acceleration RMS"
          value={tf?.rms != null ? Number(tf.rms).toFixed(3) : "—"}
          unit={tf?.rms != null ? "g" : undefined}
          subtitle={tf?.velocity_rms_mms != null ? `Vel: ${Number(tf.velocity_rms_mms).toFixed(2)} mm/s` : "Awaiting window"}
        />
        <DataReadout
          title="Peak Amplitude"
          value={tf?.peak_amplitude != null ? Number(tf.peak_amplitude).toFixed(3) : "—"}
          unit={tf?.peak_amplitude != null ? "g" : undefined}
          subtitle={`fs: ${snap?.sampling_rate_hz || "—"} Hz`}
        />
        <DataReadout
          title="Temperature"
          value={tempVal != null ? (tempUnit === "F" ? ((tempVal * 9) / 5 + 32).toFixed(1) : tempVal.toFixed(1)) : "—"}
          unit={tempVal != null ? `°${tempUnit}` : undefined}
          subtitle={snap?.thermal?.rule_status || "No thermal stream"}
        />
        <DataReadout
          title="Last Timestamp"
          value={sourceMatchesMode && telemetry.lastEventAt ? new Date(telemetry.lastEventAt).toLocaleTimeString() : "Unavailable"}
          subtitle={`Provenance: ${sourceMatchesMode ? telemetry.dataSource : `none (${operatingMode})`}`}
        />
      </div>

      {!snap || waveform.length === 0 ? (
        <EmptyState
          title="Sensor Disconnected / No Telemetry Stream"
          description="No real or simulated waveform is currently streaming for this asset. Connect supported hardware, start Simulation Lab, or start a Dataset Replay."
        />
      ) : (
        <div className={fullscreenChart ? "fixed inset-4 z-50 bg-[#080808] border border-[#242424] rounded-2xl p-6 overflow-y-auto space-y-4" : "grid grid-cols-1 lg:grid-cols-2 gap-4"}>
          <SectionCard
            title="Triaxial Acceleration (X, Y, Z) [g]"
            subtitle={`Provenance: ${telemetry.dataSource}`}
            right={
              <div className="flex items-center gap-2">
                <StatusPill status={telemetry.dataSource} />
                <button
                  type="button"
                  aria-label="Toggle fullscreen chart"
                  onClick={() => setFullscreenChart(!fullscreenChart)}
                  className="p-1.5 rounded-lg bg-[#161616] border border-[#242424] text-[#A3A3A3] hover:text-[#F5F5F5]"
                >
                  {fullscreenChart ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                </button>
              </div>
            }
          >
            <div className={fullscreenChart ? "h-[340px]" : "h-80"}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={waveform}>
                  {telemetry.pausedDisplay&&<Brush dataKey="seq" height={24} fill="#111" stroke="#00e5b0"/>}
                  <CartesianGrid stroke="#1c1c1c" strokeDasharray="3 3" />
                  <XAxis dataKey="seq" stroke="#666666" tick={{ fontSize: 11 }} />
                  <YAxis stroke="#666666" tick={{ fontSize: 11 }} />
                  <Tooltip contentStyle={{ backgroundColor: "#111111", borderColor: "#242424", fontSize: 12, color: "#F5F5F5" }} />
                  <Legend />
                  <Line type="monotone" dataKey="x" name="X (g)" stroke="#00E5B0" dot={false} isAnimationActive={false} strokeWidth={1.8} />
                  <Line type="monotone" dataKey="y" name="Y (g)" stroke="#F5F5F5" dot={false} isAnimationActive={false} strokeWidth={1.2} />
                  <Line type="monotone" dataKey="z" name="Z (g)" stroke="#FFB547" dot={false} isAnimationActive={false} strokeWidth={1.2} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </SectionCard>

          <SectionCard title="Vector Magnitude [g] &amp; Temperature [°C]" right={<StatusPill status={snap.thermal?.rule_status || "normal"} />}>
            <div className={fullscreenChart ? "h-[340px]" : "h-80"}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={waveform}>
                  {telemetry.pausedDisplay&&<Brush dataKey="seq" height={24} fill="#111" stroke="#00e5b0"/>}
                  <CartesianGrid stroke="#1c1c1c" strokeDasharray="3 3" />
                  <XAxis dataKey="seq" stroke="#666666" tick={{ fontSize: 11 }} />
                  <YAxis yAxisId="left" stroke="#666666" tick={{ fontSize: 11 }} />
                  <YAxis yAxisId="right" orientation="right" stroke="#FF4545" tick={{ fontSize: 11 }} />
                  <Tooltip contentStyle={{ backgroundColor: "#111111", borderColor: "#242424", fontSize: 12, color: "#F5F5F5" }} />
                  <Legend />
                  <Line yAxisId="left" type="monotone" dataKey="mag" name="Magnitude (g)" stroke="#00E5B0" dot={false} isAnimationActive={false} strokeWidth={1.6} />
                  <Line yAxisId="right" type="monotone" dataKey="temp_c" name="Temp (°C)" stroke="#FF4545" dot={false} isAnimationActive={false} strokeWidth={1.6} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </SectionCard>
        </div>
      )}
    </div>
  );
}
