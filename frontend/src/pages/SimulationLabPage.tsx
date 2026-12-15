import React, { useState } from "react";
import { Pause, Play, RotateCcw, Square } from "lucide-react";
import { Area, AreaChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { apiFetch } from "../api/client";
import { useAssetTelemetry } from "../hooks/useAssetTelemetry";
import { useAppStore } from "../stores/useAppStore";
import { DataReadout, ErrorBanner, PageHeader, SectionCard, StatusPill } from "../components/DesignSystem";

const PRESET_SCENARIOS = [
  { id: "healthy", label: "Healthy Machine", sev: 0.0 },
  { id: "tool_wear", label: "Gradual Tool Wear", sev: 0.55 },
  { id: "imbalance", label: "Rotor Imbalance", sev: 0.6 },
  { id: "bearing_fault", label: "Bearing Fault", sev: 0.85 },
  { id: "misalignment", label: "Misalignment", sev: 0.65 },
  { id: "looseness", label: "Mechanical Looseness", sev: 0.7 },
  { id: "overheating", label: "Overheating", sev: 0.8 },
  { id: "sensor_disconnect", label: "Sensor Disconnection", sev: 0.0 },
];

const ALL_SCENARIOS = [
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

function SimulatedMachineSchematic({ scenario, rpm, severity, running }: { scenario: string; rpm: number; severity: number; running: boolean }) {
  const spinDur = Math.max(0.4, 60 / Math.max(rpm, 60) * 6);
  const stressColor =
    scenario === "sensor_disconnect"
      ? "#666666"
      : scenario === "healthy"
      ? "#00E5B0"
      : severity > 0.65 || scenario === "overheating"
      ? "#FF4545"
      : "#FFB547";

  return (
    <div className="bg-[#080808] border border-[#242424] rounded-xl p-3 flex items-center justify-between gap-4">
      <svg viewBox="0 0 120 80" className="w-28 h-20 shrink-0" aria-hidden="true">
        <rect x="6" y="16" width="38" height="48" rx="4" fill="#111111" stroke="#242424" />
        <rect x="44" y="34" width="34" height="12" fill="#161616" stroke="#363636" />
        <g style={{ transformOrigin: "94px 40px", animation: running && scenario !== "sensor_disconnect" ? `spin ${spinDur}s linear infinite` : "none" }}>
          <circle cx="94" cy="40" r="18" fill="none" stroke={stressColor} strokeWidth="2" />
          <line x1="94" y1="22" x2="94" y2="58" stroke="#242424" strokeWidth="1.5" />
          <line x1="76" y1="40" x2="112" y2="40" stroke="#242424" strokeWidth="1.5" />
          <circle cx="94" cy="40" r="4" fill={stressColor} />
        </g>
      </svg>
      <div className="text-xs space-y-1 flex-1 min-w-0">
        <div className="font-mono text-[10px] uppercase tracking-widest text-[#FFB547]">SIMULATED SCHEMATIC</div>
        <div className="font-semibold text-[#F5F5F5] truncate">{scenario.replace(/_/g, " ")}</div>
        <div className="font-mono text-[11px] text-[#888888]">
          {(rpm / 60).toFixed(1)} Hz &bull; Severity {(severity * 100).toFixed(0)}%
        </div>
      </div>
    </div>
  );
}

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
  const [isStarting, setIsStarting] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const startSim = async () => {
    if (isStarting || simState === "running") return;
    if (!selectedAssetId) {
      setErrMsg("Register or select an asset first.");
      return;
    }
    setIsStarting(true);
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
    } finally {
      setIsStarting(false);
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
      // ignore if stopped
    }
  };

  const snap = telemetry.snapshot;
  const waveform = snap?.waveform || [];
  const fftData = snap?.fft ? snap.fft.frequencies_hz.map((f, i) => ({ freq: f, amp: snap.fft!.amplitudes_g[i] })) : [];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="RESOURCES // SYNTHESIS ENGINE"
        title="Simulation Lab"
        description="Deterministic triaxial waveform & thermal generator. ML inference runs purely on generated measurements without scenario-label leakage."
        actions={<StatusPill status={simState === "running" ? "simulated" : simState === "paused" ? "paused" : "disconnected"} label={simState.toUpperCase()} />}
      />

      {errMsg && <ErrorBanner message={errMsg} />}

      {/* Preset Scenario Selector */}
      <div className="flex flex-wrap gap-2">
        {PRESET_SCENARIOS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => {
              setScenario(p.id);
              setFaultSeverity(p.sev);
              pushLiveUpdate({ scenario: p.id, fault_severity: p.sev });
            }}
            className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
              scenario === p.id
                ? "bg-[#00E5B0]/15 border-[#00E5B0]/50 text-[#00E5B0]"
                : "bg-[#111111] border-[#242424] text-[#A3A3A3] hover:text-[#F5F5F5]"
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-4 space-y-4">
          <SimulatedMachineSchematic scenario={scenario} rpm={rpm} severity={faultSeverity} running={simState === "running"} />

          <SectionCard title="Experiment Controls" className="space-y-3 text-xs">
            <label className="block space-y-1">
              <span className="text-[#888888]">Scenario (All 14)</span>
              <select
                aria-label="Simulation Scenario"
                value={scenario}
                onChange={(e) => {
                  setScenario(e.target.value);
                  pushLiveUpdate({ scenario: e.target.value });
                }}
                className="w-full bg-[#080808] border border-[#242424] rounded-lg px-2.5 py-2 text-[#F5F5F5]"
              >
                {ALL_SCENARIOS.map((sc) => (
                  <option key={sc} value={sc}>{sc.replace(/_/g, " ")}</option>
                ))}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-[#888888]">Fault Severity: <strong className="font-mono text-[#F5F5F5]">{faultSeverity.toFixed(2)}</strong></span>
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
                className="w-full accent-[#00E5B0]"
              />
            </label>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="space-y-1">
                <span className="text-[#888888]">RPM ({(rpm / 60).toFixed(1)} Hz)</span>
                <input type="number" value={rpm} onChange={(e) => { const v = Number(e.target.value); setRpm(v); pushLiveUpdate({ rpm: v }); }} className="w-full bg-[#080808] border border-[#242424] rounded-lg px-2.5 py-1.5 font-mono" />
              </label>
              <label className="space-y-1">
                <span className="text-[#888888]">Load (%)</span>
                <input type="number" min={0} max={150} value={loadPct} onChange={(e) => { const v = Number(e.target.value); setLoadPct(v); pushLiveUpdate({ load_pct: v }); }} className="w-full bg-[#080808] border border-[#242424] rounded-lg px-2.5 py-1.5 font-mono" />
              </label>
              <label className="space-y-1">
                <span className="text-[#888888]">Noise Level</span>
                <input type="number" step={0.01} min={0} max={2} value={noiseLevel} onChange={(e) => { const v = Number(e.target.value); setNoiseLevel(v); pushLiveUpdate({ noise_level: v }); }} className="w-full bg-[#080808] border border-[#242424] rounded-lg px-2.5 py-1.5 font-mono" />
              </label>
              <label className="space-y-1">
                <span className="text-[#888888]">Sampling (Hz)</span>
                <input type="number" min={50} max={10000} value={samplingRateHz} onChange={(e) => setSamplingRateHz(Number(e.target.value))} className="w-full bg-[#080808] border border-[#242424] rounded-lg px-2.5 py-1.5 font-mono" />
              </label>
              <label className="space-y-1">
                <span className="text-[#888888]">Duration (s)</span>
                <input type="number" min={5} max={3600} value={durationS} onChange={(e) => setDurationS(Number(e.target.value))} className="w-full bg-[#080808] border border-[#242424] rounded-lg px-2.5 py-1.5 font-mono" />
              </label>
              <label className="space-y-1">
                <span className="text-[#888888]">Seed</span>
                <input type="number" value={seed} onChange={(e) => setSeed(Number(e.target.value))} className="w-full bg-[#080808] border border-[#242424] rounded-lg px-2.5 py-1.5 font-mono" />
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-[#888888]">Speed Multiplier: <strong className="font-mono text-[#F5F5F5]">{speedMultiplier}x</strong></span>
              <input type="range" min={0.5} max={5} step={0.5} value={speedMultiplier} onChange={(e) => { const v = Number(e.target.value); setSpeedMultiplier(v); pushLiveUpdate({ speed_multiplier: v }); }} className="w-full accent-[#00E5B0]" />
            </label>

            <div className="flex flex-wrap gap-2 pt-2">
              <button
                type="button"
                disabled={isStarting || simState === "running"}
                onClick={startSim}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#00E5B0] hover:bg-[#00cca0] text-black font-semibold disabled:opacity-40"
              >
                <Play className="w-3.5 h-3.5" /> Start
              </button>
              {simState === "running" && (
                <button type="button" onClick={pauseSim} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#FFB547] text-black font-semibold">
                  <Pause className="w-3.5 h-3.5" /> Pause
                </button>
              )}
              {simState === "paused" && (
                <button type="button" onClick={resumeSim} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#00E5B0] text-black font-semibold">
                  <Play className="w-3.5 h-3.5" /> Resume
                </button>
              )}
              <button type="button" onClick={stopSim} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#FF4545] text-white font-semibold">
                <Square className="w-3.5 h-3.5" /> Stop
              </button>
              <button type="button" onClick={resetForm} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#161616] border border-[#242424] text-[#F5F5F5]">
                <RotateCcw className="w-3.5 h-3.5" /> Reset
              </button>
            </div>
          </SectionCard>
        </div>

        <div className="lg:col-span-8 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <DataReadout
              title="ML Prediction"
              value={snap?.vibration_prediction?.predicted_class || "Awaiting"}
              subtitle={snap?.vibration_prediction?.confidence != null ? `Conf: ${(snap.vibration_prediction.confidence * 100).toFixed(1)}%` : undefined}
              tone={snap?.vibration_prediction?.predicted_class === "Severe" ? "crit" : snap?.vibration_prediction?.predicted_class === "Healthy" ? "ok" : "default"}
            />
            <DataReadout
              title="Health Index"
              value={snap?.health?.overall_score != null ? snap.health.overall_score.toFixed(1) : "—"}
              unit="/ 100"
              subtitle={snap?.health?.condition_category}
            />
            <DataReadout
              title="Anomaly Index"
              value={snap?.anomaly?.anomaly_score != null ? snap.anomaly.anomaly_score.toFixed(3) : "—"}
              subtitle={snap?.anomaly?.is_anomalous ? "Outlier" : "Normal envelope"}
            />
            <DataReadout
              title="RMS / Dom. Freq"
              value={snap?.time_features?.rms != null ? Number(snap.time_features.rms).toFixed(3) : "—"}
              unit={snap?.time_features?.rms != null ? "g" : undefined}
              subtitle={snap?.frequency_features ? `${snap.frequency_features.dominant_freq_hz.toFixed(1)} Hz` : undefined}
            />
          </div>

          <SectionCard title="Generated Triaxial Waveform (X-axis) [g]">
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={waveform}>
                  <CartesianGrid stroke="#1c1c1c" strokeDasharray="3 3" />
                  <XAxis dataKey="seq" stroke="#666666" tick={{ fontSize: 10 }} />
                  <YAxis stroke="#666666" tick={{ fontSize: 10 }} />
                  <Tooltip contentStyle={{ backgroundColor: "#111111", borderColor: "#242424", fontSize: 12, color: "#F5F5F5" }} />
                  <Line type="monotone" dataKey="x" name="Accel X (g)" stroke="#00E5B0" dot={false} isAnimationActive={false} strokeWidth={1.6} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </SectionCard>

          <SectionCard title="Live FFT Spectrum [g]">
            <div className="h-48">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={fftData}>
                  <CartesianGrid stroke="#1c1c1c" strokeDasharray="3 3" />
                  <XAxis dataKey="freq" stroke="#666666" tick={{ fontSize: 10 }} />
                  <YAxis stroke="#666666" tick={{ fontSize: 10 }} />
                  <Tooltip contentStyle={{ backgroundColor: "#111111", borderColor: "#242424", fontSize: 12, color: "#F5F5F5" }} />
                  <Area type="monotone" dataKey="amp" name="FFT (g)" stroke="#22C55E" fill="#22C55E" fillOpacity={0.14} isAnimationActive={false} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </SectionCard>
        </div>
      </div>
    </div>
  );
}
