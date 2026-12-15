import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, Play } from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { apiFetch, getApiBase } from "../api/client";
import { useAssetTelemetry } from "../hooks/useAssetTelemetry";
import { useAppStore } from "../stores/useAppStore";
import {
  DataReadout,
  EmptyState,
  PageHeader,
  SectionCard,
} from "../components/DesignSystem";

export function SignalAnalyticsPage() {
  const { selectedAssetId, operatingMode } = useAppStore();
  const telemetry = useAssetTelemetry(selectedAssetId);
  const [manualAnalysis, setManualAnalysis] = useState<Record<
    string,
    unknown
  > | null>(null);
  const [testFreq, setTestFreq] = useState(120);
  const [spectrumTab, setSpectrumTab] = useState<"fft" | "psd">("fft");

  const { data: trends } = useQuery({
    queryKey: ["signal-trends", selectedAssetId, operatingMode],
    queryFn: () =>
      apiFetch<{ count: number; items: Array<Record<string, unknown>> }>(
        `/features/trends?asset_id=${selectedAssetId}&data_source=${operatingMode}&limit=120`,
      ),
    enabled: Boolean(selectedAssetId),
    refetchInterval: 5000,
  });

  const [axis, selectAxis] = useState<"x" | "y" | "z">("x");
  const [windowFn, setWindow] = useState("hann");
  const [source, label] = useState("");
  const [error, fail] = useState("");
  const snap =
    telemetry.dataSource === operatingMode ? telemetry.snapshot : null;
  React.useEffect(() => {
    setManualAnalysis(null);
    setSpectrumTab("fft");
  }, [selectedAssetId, operatingMode]);
  const runDspProbe = async (capture = false) => {
    fail("");
    try {
      const fs = 1000;
      const x = Array.from({ length: 512 }, (_, i) =>
        Number(
          (
            1.2 * Math.sin((2 * Math.PI * testFreq * i) / fs) +
            0.3 * Math.sin((2 * Math.PI * 2 * testFreq * i) / fs)
          ).toFixed(5),
        ),
      );
      const samples = snap?.waveform?.map((p) => p[axis]);
      if (
        capture &&
        (!samples ||
          samples.length < 16 ||
          samples.some((x) => x == null) ||
          !snap?.sampling_rate_hz)
      )
        throw Error("A continuous window of at least 16 samples is required.");
      const res = await apiFetch<Record<string, unknown>>("/signal/analyze", {
        method: "POST",
        body: JSON.stringify({
          x: capture ? samples : x,
          sampling_rate_hz: capture ? snap?.sampling_rate_hz : fs,
          rpm: capture ? undefined : testFreq * 60,
          window_function: windowFn,
        }),
      });
      setManualAnalysis(res);
      label(
        (capture
          ? operatingMode +
            " / " +
            axis.toUpperCase() +
            " / " +
            telemetry.lastEventAt
          : "Synthetic probe / " + testFreq + " Hz") +
          " / " +
          windowFn,
      );
    } catch (e) {
      fail((e as Error).message);
    }
  };

  const fftSource =
    (manualAnalysis?.fft as
      { frequencies_hz: number[]; amplitudes_g: number[] } | undefined) ||
    snap?.fft;
  const psdSource = manualAnalysis?.psd as
    { frequencies_hz: number[]; power_g2_hz: number[] } | undefined;
  const freqFeatures =
    (manualAnalysis?.frequency_features as
      Record<string, unknown> | undefined) || snap?.frequency_features;
  const tf =
    (manualAnalysis?.time_features as Record<string, number> | undefined) ||
    snap?.time_features;

  const fftData = fftSource
    ? fftSource.frequencies_hz.map((f, idx) => ({
        freq: f,
        val: fftSource.amplitudes_g[idx],
      }))
    : [];
  const psdData = psdSource
    ? psdSource.frequencies_hz.map((f, idx) => ({
        freq: f,
        val: psdSource.power_g2_hz[idx],
      }))
    : [];
  const activeSpectrum =
    spectrumTab === "psd" && psdData.length > 0 ? psdData : fftData;
  const harmonics =
    (freqFeatures?.harmonics as
      | Record<
          string,
          {
            target_hz: number;
            amplitude: number | null;
            within_nyquist: boolean;
          }
        >
      | undefined) || {};

  return (
    <div className="space-y-6">
      <div className="tools glass">
        <select
          aria-label="Signal axis"
          value={axis}
          onChange={(e) => selectAxis(e.target.value as typeof axis)}
        >
          {["x", "y", "z"].map((a) => (
            <option key={a}>{a}</option>
          ))}
        </select>
        <select
          aria-label="Window function"
          value={windowFn}
          onChange={(e) => setWindow(e.target.value)}
        >
          <option>hann</option>
          <option>hamming</option>
        </select>
        <button disabled={!snap} onClick={() => runDspProbe(true)}>
          Analyze current frame
        </button>
        {manualAnalysis && (
          <>
            <span>{source}</span>
            <button
              onClick={() => {
                setManualAnalysis(null);
                setSpectrumTab("fft");
              }}
            >
              Return to stream
            </button>
          </>
        )}
        {error && <span role="alert">{error}</span>}
      </div>
      <PageHeader
        eyebrow="MONITOR // SIGNAL LAB"
        title="Signal Analytics"
        description="Coherent-gain-normalized FFT, Welch Power Spectral Density, Nyquist-bounded harmonics, and historical time-domain feature trends."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-2 bg-[#111111] border border-[#242424] rounded-lg px-2.5 py-1.5 text-xs">
              <span className="text-[#888888]">DSP Test Sine (Hz):</span>
              <input
                type="number"
                value={testFreq}
                onChange={(e) => setTestFreq(Number(e.target.value))}
                className="w-16 bg-[#080808] border border-[#242424] rounded px-1.5 py-0.5 font-mono text-[#F5F5F5]"
              />
              <button
                type="button"
                onClick={() => runDspProbe()}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#00E5B0] hover:bg-[#00cca0] text-black font-semibold"
              >
                <Play className="w-3 h-3" /> Analyze
              </button>
            </div>
            {selectedAssetId && (
              <a
                href={`${getApiBase()}/api/v1/features/trends?asset_id=${selectedAssetId}&data_source=${operatingMode}&export_csv=true`}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#242424] bg-[#111111] hover:border-[#363636] text-xs"
              >
                <Download className="w-3.5 h-3.5" /> Export CSV
              </a>
            )}
          </div>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <DataReadout
          title="Dominant Frequency"
          value={
            freqFeatures?.dominant_freq_hz != null
              ? Number(freqFeatures.dominant_freq_hz).toFixed(1)
              : "—"
          }
          unit="Hz"
          subtitle={`Nyquist limit: ${freqFeatures?.nyquist_hz ?? "—"} Hz`}
        />
        <DataReadout
          title="Spectral Centroid"
          value={
            freqFeatures?.spectral_centroid_hz != null
              ? Number(freqFeatures.spectral_centroid_hz).toFixed(1)
              : "—"
          }
          unit="Hz"
          subtitle={`Entropy: ${freqFeatures?.spectral_entropy != null ? Number(freqFeatures.spectral_entropy).toFixed(3) : "—"}`}
        />
        <DataReadout
          title="Kurtosis (Pearson)"
          value={tf?.kurtosis != null ? Number(tf.kurtosis).toFixed(2) : "—"}
          subtitle="Gaussian noise ≈ 3.0; >4.5 indicates impacts"
        />
        <DataReadout
          title="Crest Factor"
          value={
            tf?.crest_factor != null ? Number(tf.crest_factor).toFixed(2) : "—"
          }
          subtitle="Peak / RMS ratio"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionCard
          title={
            spectrumTab === "psd"
              ? "Welch Power Spectral Density [g²/Hz]"
              : "FFT Magnitude Spectrum [g]"
          }
          subtitle="Computed via NumPy rfft / SciPy Welch with window gain correction"
          right={
            <div className="inline-flex rounded-lg bg-[#080808] border border-[#242424] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setSpectrumTab("fft")}
                className={`px-2.5 py-1 rounded-md ${spectrumTab === "fft" ? "bg-[#161616] text-[#00E5B0]" : "text-[#888888]"}`}
              >
                FFT
              </button>
              <button
                type="button"
                onClick={() => setSpectrumTab("psd")}
                disabled={psdData.length === 0}
                className={`px-2.5 py-1 rounded-md disabled:opacity-40 ${spectrumTab === "psd" ? "bg-[#161616] text-[#00E5B0]" : "text-[#888888]"}`}
              >
                PSD
              </button>
            </div>
          }
        >
          {activeSpectrum.length === 0 ? (
            <EmptyState
              title="No Spectrum Available"
              description="Stream live/simulated data or click 'Analyze' above to compute an FFT & PSD spectrum."
            />
          ) : (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={activeSpectrum}>
                  <CartesianGrid stroke="#1c1c1c" strokeDasharray="3 3" />
                  <XAxis
                    dataKey="freq"
                    stroke="#666666"
                    tick={{ fontSize: 11 }}
                    label={{
                      value: "Frequency (Hz)",
                      position: "insideBottom",
                      offset: -2,
                      fill: "#737373",
                      fontSize: 11,
                    }}
                  />
                  <YAxis stroke="#666666" tick={{ fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#111111",
                      borderColor: "#242424",
                      fontSize: 12,
                      color: "#F5F5F5",
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="val"
                    name={
                      spectrumTab === "psd" ? "PSD (g²/Hz)" : "Amplitude (g)"
                    }
                    stroke="#00E5B0"
                    fill="#00E5B0"
                    fillOpacity={0.14}
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </SectionCard>

        <SectionCard
          title={`Historical RMS & Kurtosis Trends (${operatingMode})`}
          subtitle="Persisted signal windows over time"
        >
          {!trends || trends.items.length === 0 ? (
            <EmptyState
              title="No Historical Windows"
              description="Run a simulation, dataset replay, or live session to record feature trends."
            />
          ) : (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trends.items}>
                  <CartesianGrid stroke="#1c1c1c" strokeDasharray="3 3" />
                  <XAxis
                    dataKey="id"
                    stroke="#666666"
                    tick={{ fontSize: 11 }}
                  />
                  <YAxis stroke="#666666" tick={{ fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#111111",
                      borderColor: "#242424",
                      fontSize: 12,
                      color: "#F5F5F5",
                    }}
                  />
                  <Legend />
                  <Line
                    type="monotone"
                    dataKey="rms_g"
                    name="RMS (g)"
                    stroke="#00E5B0"
                    dot={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="kurtosis"
                    name="Kurtosis"
                    stroke="#FFB547"
                    dot={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="crest_factor"
                    name="Crest Factor"
                    stroke="#A3A3A3"
                    dot={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </SectionCard>
      </div>

      {/* Harmonics & Contextual Explanation */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionCard
          title="Rotational Harmonics (1X–5X)"
          subtitle="Enforces Nyquist boundary (fs / 2)"
        >
          {Object.keys(harmonics).length === 0 ? (
            <div className="text-xs text-[#737373]">
              Run a spectral analysis or stream telemetry to inspect harmonic
              amplitudes.
            </div>
          ) : (
            <div className="grid grid-cols-5 gap-2 text-xs font-mono">
              {Object.entries(harmonics).map(([k, v]) => (
                <div
                  key={k}
                  className="p-2.5 rounded-lg bg-[#080808] border border-[#242424]"
                >
                  <div className="text-[#00E5B0] font-semibold">{k}</div>
                  <div className="text-[#737373] text-[10px]">
                    {v.target_hz} Hz
                  </div>
                  <div className="text-[#F5F5F5] mt-1">
                    {v.within_nyquist && v.amplitude !== null
                      ? `${v.amplitude.toFixed(4)} g`
                      : "> Nyquist"}
                  </div>
                </div>
              ))}
            </div>
          )}
        </SectionCard>

        <SectionCard
          title="Diagnostic Interpretation Guide"
          subtitle="Scientific boundaries"
        >
          <ul className="text-xs text-[#888888] space-y-1.5 leading-relaxed">
            <li>
              <strong className="text-[#F5F5F5]">1X Dominance:</strong> Often
              associated with rotor mass imbalance; confirm with phase
              measurements.
            </li>
            <li>
              <strong className="text-[#F5F5F5]">2X / 3X Harmonics:</strong>{" "}
              Consistent with shaft misalignment or mechanical looseness.
            </li>
            <li>
              <strong className="text-[#F5F5F5]">
                High Kurtosis (&gt;4.5):
              </strong>{" "}
              Indicates impulsive events; bearing geometry is required to
              isolate BPFO/BPFI.
            </li>
            <li>
              <strong className="text-[#F5F5F5]">Velocity RMS (mm/s):</strong>{" "}
              Integrated from high-pass filtered acceleration (9806.65 mm/s²/g)
              with drift removal.
            </li>
          </ul>
        </SectionCard>
      </div>
    </div>
  );
}
