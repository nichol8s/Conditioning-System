import React, { useState } from "react";
import { Pause, Play, RotateCcw, Square } from "lucide-react";
import { Area, AreaChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { apiFetch } from "../api/client";
import { useAssetTelemetry } from "../hooks/useAssetTelemetry";
import { useAppStore } from "../stores/useAppStore";
import { ErrorBanner, MetricCard, StatusBadge } from "../components/UiPrimitives";

const SCENARIOS = [
  "healthy",
  "tool_wear",
  "imbalance",
  "misalignment",
  "bearing_fault",
  "looseness",
  "overheating",
  "corrosion",
  "vibration_spike",
  "sensor_disconnect",
  "sensor_saturation",
  "sensor_noise",
  "missing_data",
  "combined_faults",
];

export function SimulationLabPage() {
  const { selectedAssetId, setOperatingMode } = useAppStore();
  const telemetry = useAssetTelemetry(selectedAssetId);

  const [scenario, setScenario] = useState("healthy");
  const [faultSeverity, setFaultSeverity] = useState(0.0);
  const [rpm, setRpm] = useState(1800);
  const [loadPct, setLoadPct] = useState(50);
  const [noiseLevel, setNoiseLevel] = useState(0.05);
  const [samplingRateHz, setSamplingRateHz] = useState(1000);
  const [durationS, setDurationS] = useState(120);
  const [seed, setSeed] = useState(42);
  const [speedMultiplier, setSpeedMultiplier] = useState(1.0);
  const [simState, setSimState] = useState<"idle" | "running" | "paused">("idle");
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const startSim = async () => {
    if (!selectedAssetId) {
      setErrMsg("Select or register an asset first.");
      return;
    }
    setErrMsg(null);
    try {
      setOperatingMode("simulation");
      await apiFetch("/simulation/start", {
        method: "POST",
        body: JSON.stringify({
          asset_id: selectedAssetId,
          scenario,
          rpm,
          sampling_rate_hz: samplingRateHz,
          duration_s: durationS,
          load_pct: loadPct,
          fault_severity: faultSeverity,
          noise_level: noiseLevel,
          ambient_temp_c: 25,
          sensor_drift: 0.0,
          seed,
          speed_multiplier: speedMultiplier,
        }),
      });
      setSimState("running");
    } catch (e) {
      setErrMsg((e as Error).message);
    }
  };

  const pauseSim = async () => {
    if (!selectedAssetId) return;
    await apiFetch(`/simulation/${selectedAssetId}/pause`, { method: "POST" });
    setSimState("paused");
  };

  const resumeSim = async () => {
    if (!selectedAssetId) return;
    await apiFetch(`/simulation/${selectedAssetId}/resume`, { method: "POST" });
    setSimState("running");
  };

  const stopSim = async () => {
    if (!selectedAssetId) return;
    await apiFetch(`/simulation/${selectedAssetId}/stop`, { method: "POST" });
    setSimState("idle");
  };

  const resetForm = async () => {
    await stopSim();
    setScenario("healthy");
    setFaultSeverity(0.0);
    setRpm(1800);
    setLoadPct(50);
    setNoiseLevel(0.05);
    setSeed(42);
  };

  const pushLiveUpdate = async (patch: Record<string, unknown>) => {
    if (!selectedAssetId || simState === "idle") return;
    try {
      await apiFetch(`/simulation/${selectedAssetId}`, { method: "PATCH", body: JSON.stringify(patch) });
    } catch {
      // ignore if already stopped
    }
  };

  const snap = telemetry.snapshot;
  const waveform = snap?.waveform || [];
  const fftData = snap?.fft ? snap.fft.frequencies_hz.map((f, i) => ({ freq: f, amp: snap.fft!.amplitudes_g[i] })) : [];

  return (
    <div className="space-y-5">
      <div className="bg-amber-500/15 border border-amber-500/40 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-200">
        <span>
          <strong>SIMULATION LAB BANNER:</strong> Deterministic physical waveform synthesis. ML models infer purely from generated measurements (scenario label is hidden from inference).
        </span>
        <StatusBadge status={simState === "running" ? "simulated" : simState === "paused" ? "paused" : "disconnected"} label={simState.toUpperCase()} />
      </div>

      {errMsg && <ErrorBanner message={errMsg} />}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="bg-vertex-panel border border-vertex-border rounded-xl p-4 space-y-3 text-xs">
          <h2 className="text-sm font-semibold">Simulation Parameters</h2>

          <label className="block space-y-1">
            <span className="text-slate-400">Scenario</span>
            <select
              value={scenario}
              onChange={(e) => {
                setScenario(e.target.value);
                pushLiveUpdate({ scenario: e.target.value });
              }}
              className="w-full bg-vertex-surface border border-vertex-border rounded-lg px-2.5 py-1.5"
            >
              {SCENARIOS.map((sc) => (
                <option key={sc} value={sc}>{sc.replace(/_/g, " ")}</option>
              ))}
            </select>
          </label>

          <label className="block space-y-1">
            <span className="text-slate-400">Fault Severity: {faultSeverity.toFixed(2)}</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={faultSeverity}
              onChange={(e) => {
                const v = Number(e.target.value);
                setFaultSeverity(v);
                pushLiveUpdate({ fault_severity: v });
              }}
              className="w-full"
            />
          </label>

          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1">
              <span className="text-slate-400">RPM ({(rpm / 60).toFixed(1)} Hz)</span>
              <input type="number" value={rpm} onChange={(e) => { const v = Number(e.target.value); setRpm(v); pushLiveUpdate({ rpm: v }); }} className="w-full bg-vertex-surface border border-vertex-border rounded px-2 py-1.5" />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">Load (%)</span>
              <input type="number" min={0} max={150} value={loadPct} onChange={(e) => { const v = Number(e.target.value); setLoadPct(v); pushLiveUpdate({ load_pct: v }); }} className="w-full bg-vertex-surface border border-vertex-border rounded px-2 py-1.5" />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">Noise Level</span>
              <input type="number" step={0.01} min={0} max={2} value={noiseLevel} onChange={(e) => { const v = Number(e.target.value); setNoiseLevel(v); pushLiveUpdate({ noise_level: v }); }} className="w-full bg-vertex-surface border border-vertex-border rounded px-2 py-1.5" />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">Sampling (Hz)</span>
              <input type="number" min={50} max={10000} value={samplingRateHz} onChange={(e) => setSamplingRateHz(Number(e.target.value))} className="w-full bg-vertex-surface border border-vertex-border rounded px-2 py-1.5" />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">Duration (s)</span>
              <input type="number" min={5} max={3600} value={durationS} onChange={(e) => setDurationS(Number(e.target.value))} className="w-full bg-vertex-surface border border-vertex-border rounded px-2 py-1.5" />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">Seed</span>
              <input type="number" value={seed} onChange={(e) => setSeed(Number(e.target.value))} className="w-full bg-vertex-surface border border-vertex-border rounded px-2 py-1.5" />
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-slate-400">Playback Speed: {speedMultiplier}x</span>
            <input type="range" min={0.5} max={5} step={0.5} value={speedMultiplier} onChange={(e) => { const v = Number(e.target.value); setSpeedMultiplier(v); pushLiveUpdate({ speed_multiplier: v }); }} className="w-full" />
          </label>

          <div className="flex flex-wrap gap-2 pt-2">
            <button type="button" onClick={startSim} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold">
              <Play className="w-3.5 h-3.5" /> Start
            </button>
            {simState === "running" ? (
              <button type="button" onClick={pauseSim} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-semibold">
                <Pause className="w-3.5 h-3.5" /> Pause
              </button>
            ) : simState === "paused" ? (
              <button type="button" onClick={resumeSim} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-semibold">
                <Play className="w-3.5 h-3.5" /> Resume
              </button>
            ) : null}
            <button type="button" onClick={stopSim} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white font-semibold">
              <Square className="w-3.5 h-3.5" /> Stop
            </button>
            <button type="button" onClick={resetForm} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-vertex-border hover:bg-slate-800">
              <RotateCcw className="w-3.5 h-3.5" /> Reset
            </button>
          </div>
        </div>

        <div className="lg:col-span-2 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <MetricCard title="ML Prediction" value={snap?.vibration_prediction?.predicted_class || "Awaiting"} subtitle={snap?.vibration_prediction?.confidence != null ? `Conf: ${(snap.vibration_prediction.confidence * 100).toFixed(1)}%` : undefined} />
            <MetricCard title="Health Score" value={snap?.health?.overall_score != null ? `${snap.health.overall_score.toFixed(1)}` : "Unknown"} subtitle={snap?.health?.condition_category} />
            <MetricCard title="Anomaly Index" value={snap?.anomaly?.anomaly_score != null ? snap.anomaly.anomaly_score.toFixed(3) : "N/A"} subtitle={snap?.anomaly?.is_anomalous ? "Outlier" : "Normal envelope"} />
            <MetricCard title="RMS / Dom. Freq" value={snap?.time_features?.rms != null ? `${Number(snap.time_features.rms).toFixed(3)} g` : "N/A"} subtitle={snap?.frequency_features ? `${snap.frequency_features.dominant_freq_hz.toFixed(1)} Hz` : undefined} />
          </div>

          <div className="bg-vertex-panel border border-vertex-border rounded-xl p-4">
            <h3 className="text-sm font-semibold mb-2">Generated Triaxial Waveform (X-axis) [g]</h3>
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={waveform}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="seq" stroke="#64748b" tick={{ fontSize: 10 }} />
                  <YAxis stroke="#64748b" tick={{ fontSize: 10 }} />
                  <Tooltip contentStyle={{ backgroundColor: "#0f172a", borderColor: "#334155", fontSize: 12 }} />
                  <Line type="monotone" dataKey="x" name="Accel X (g)" stroke="#06b6d4" dot={false} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-vertex-panel border border-vertex-border rounded-xl p-4">
            <h3 className="text-sm font-semibold mb-2">Live FFT Spectrum [g]</h3>
            <div className="h-44">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={fftData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="freq" stroke="#64748b" tick={{ fontSize: 10 }} />
                  <YAxis stroke="#64748b" tick={{ fontSize: 10 }} />
                  <Tooltip contentStyle={{ backgroundColor: "#0f172a", borderColor: "#334155", fontSize: 12 }} />
                  <Area type="monotone" dataKey="amp" name="FFT (g)" stroke="#10b981" fill="#10b981" fillOpacity={0.2} isAnimationActive={false} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
