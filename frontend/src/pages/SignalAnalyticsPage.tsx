import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, Play } from "lucide-react";
import { Area, AreaChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { apiFetch, getApiBase } from "../api/client";
import { useAssetTelemetry } from "../hooks/useAssetTelemetry";
import { useAppStore } from "../stores/useAppStore";
import { EmptyState, MetricCard } from "../components/UiPrimitives";

export function SignalAnalyticsPage() {
  const { selectedAssetId, operatingMode } = useAppStore();
  const telemetry = useAssetTelemetry(selectedAssetId);
  const [manualAnalysis, setManualAnalysis] = useState<Record<string, unknown> | null>(null);
  const [testFreq, setTestFreq] = useState(120);

  const { data: trends } = useQuery({
    queryKey: ["signal-trends", selectedAssetId, operatingMode],
    queryFn: () =>
      apiFetch<{ count: number; items: Array<Record<string, unknown>> }>(
        `/features/trends?asset_id=${selectedAssetId}&data_source=${operatingMode}&limit=120`
      ),
    enabled: Boolean(selectedAssetId),
    refetchInterval: 5000,
  });

  const runDspProbe = async () => {
    const fs = 1000;
    const x = Array.from({ length: 512 }, (_, i) => Number((1.2 * Math.sin((2 * Math.PI * testFreq * i) / fs) + 0.3 * Math.sin((2 * Math.PI * 2 * testFreq * i) / fs)).toFixed(5)));
    const res = await apiFetch<Record<string, unknown>>("/signal/analyze", {
      method: "POST",
      body: JSON.stringify({ x, sampling_rate_hz: fs, rpm: testFreq * 60, window_function: "hann" }),
    });
    setManualAnalysis(res);
  };

  const snap = telemetry.snapshot;
  const fftSource = (manualAnalysis?.fft as { frequencies_hz: number[]; amplitudes_g: number[] } | undefined) || snap?.fft;
  const freqFeatures = (manualAnalysis?.frequency_features as Record<string, unknown> | undefined) || snap?.frequency_features;
  const tf = (manualAnalysis?.time_features as Record<string, number> | undefined) || snap?.time_features;

  const fftData = fftSource
    ? fftSource.frequencies_hz.map((f, idx) => ({ freq: f, amp: fftSource.amplitudes_g[idx] }))
    : [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Signal Analytics (FFT &amp; Feature Trends)</h1>
          <p className="text-xs text-slate-400">Amplitude-normalized FFT, Nyquist-bounded harmonics, kurtosis, and crest factor trends</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 bg-vertex-panel border border-vertex-border rounded-lg px-2 py-1 text-xs">
            <span className="text-slate-400">DSP Test Sine (Hz):</span>
            <input type="number" value={testFreq} onChange={(e) => setTestFreq(Number(e.target.value))} className="w-16 bg-vertex-surface border border-vertex-border rounded px-1.5 py-0.5" />
            <button type="button" onClick={runDspProbe} className="inline-flex items-center gap-1 px-2 py-1 rounded bg-cyan-600 hover:bg-cyan-500 text-white font-medium">
              <Play className="w-3 h-3" /> Analyze
            </button>
          </div>
          {selectedAssetId && (
            <a
              href={`${getApiBase()}/api/v1/features/trends?asset_id=${selectedAssetId}&data_source=${operatingMode}&export_csv=true`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-vertex-border bg-vertex-panel text-xs hover:bg-slate-800"
            >
              <Download className="w-3.5 h-3.5" /> Export CSV
            </a>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <MetricCard title="Dominant Freq" value={freqFeatures?.dominant_freq_hz != null ? `${Number(freqFeatures.dominant_freq_hz).toFixed(1)} Hz` : "N/A"} subtitle={`Nyquist: ${freqFeatures?.nyquist_hz ?? "—"} Hz`} />
        <MetricCard title="Spectral Centroid" value={freqFeatures?.spectral_centroid_hz != null ? `${Number(freqFeatures.spectral_centroid_hz).toFixed(1)} Hz` : "N/A"} subtitle={`Entropy: ${freqFeatures?.spectral_entropy != null ? Number(freqFeatures.spectral_entropy).toFixed(3) : "—"}`} />
        <MetricCard title="Kurtosis (Pearson)" value={tf?.kurtosis != null ? Number(tf.kurtosis).toFixed(2) : "N/A"} subtitle="Gaussian baseline ≈ 3.0" />
        <MetricCard title="Crest Factor" value={tf?.crest_factor != null ? Number(tf.crest_factor).toFixed(2) : "N/A"} subtitle="Peak / RMS ratio" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-vertex-panel border border-vertex-border rounded-xl p-4">
          <h2 className="text-sm font-semibold mb-2">FFT Magnitude Spectrum [g]</h2>
          {fftData.length === 0 ? (
            <EmptyState title="No Spectrum Available" description="Stream live/simulated data or click 'Analyze' above to compute an FFT spectrum." />
          ) : (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={fftData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="freq" stroke="#64748b" tick={{ fontSize: 11 }} label={{ value: "Frequency (Hz)", position: "insideBottom", offset: -2, fill: "#94a3b8", fontSize: 11 }} />
                  <YAxis stroke="#64748b" tick={{ fontSize: 11 }} />
                  <Tooltip contentStyle={{ backgroundColor: "#0f172a", borderColor: "#334155", fontSize: 12 }} />
                  <Area type="monotone" dataKey="amp" name="Amplitude (g)" stroke="#06b6d4" fill="#06b6d4" fillOpacity={0.2} isAnimationActive={false} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="bg-vertex-panel border border-vertex-border rounded-xl p-4">
          <h2 className="text-sm font-semibold mb-2">Historical RMS &amp; Kurtosis Trends ({operatingMode})</h2>
          {!trends || trends.items.length === 0 ? (
            <EmptyState title="No Historical Windows" description="Run a simulation or live session to persist extracted feature trends." />
          ) : (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trends.items}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="id" stroke="#64748b" tick={{ fontSize: 11 }} />
                  <YAxis stroke="#64748b" tick={{ fontSize: 11 }} />
                  <Tooltip contentStyle={{ backgroundColor: "#0f172a", borderColor: "#334155", fontSize: 12 }} />
                  <Legend />
                  <Line type="monotone" dataKey="rms_g" name="RMS (g)" stroke="#10b981" dot={false} />
                  <Line type="monotone" dataKey="kurtosis" name="Kurtosis" stroke="#f59e0b" dot={false} />
                  <Line type="monotone" dataKey="crest_factor" name="Crest Factor" stroke="#38bdf8" dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
