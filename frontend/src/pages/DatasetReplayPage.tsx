import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Play, Square, UploadCloud } from "lucide-react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { apiFetch } from "../api/client";
import { useAssetTelemetry } from "../hooks/useAssetTelemetry";
import { useAppStore } from "../stores/useAppStore";
import { EmptyState, ErrorBanner, PageHeader, SectionCard, StatusPill } from "../components/DesignSystem";

export function DatasetReplayPage() {
  const { selectedAssetId, setOperatingMode } = useAppStore();
  const telemetry = useAssetTelemetry(selectedAssetId);
  const qc = useQueryClient();

  const [uploadRes, setUploadRes] = useState<Record<string, unknown> | null>(null);
  const [datasetName, setDatasetName] = useState("");
  const [colMap, setColMap] = useState<{ timestamp: string; x: string; y: string; z: string; temperature_c: string }>({
    timestamp: "",
    x: "",
    y: "",
    z: "",
    temperature_c: "",
  });
  const [samplingRate, setSamplingRate] = useState(50);
  const [playbackSpeed, setPlaybackSpeed] = useState(1.0);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const { data: datasets = [] } = useQuery({
    queryKey: ["datasets"],
    queryFn: () => apiFetch<Array<Record<string, unknown>>>("/datasets"),
  });

  const handleUpload = async (file: File | null) => {
    if (!file) return;
    setErrMsg(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await apiFetch<Record<string, unknown>>("/datasets/upload", { method: "POST", body: fd });
      setUploadRes(res);
      setDatasetName(String(res.dataset_name));
      const cols = (res.columns as string[]) || [];
      setColMap({
        timestamp: cols.find((c) => /time|date|ts/i.test(c)) || "",
        x: cols.find((c) => /^(x|ax|vib_1|vib_feature_1)/i.test(c)) || cols.find((c) => c !== "timestamp") || "",
        y: cols.find((c) => /^(y|ay|vib_2)/i.test(c)) || "",
        z: cols.find((c) => /^(z|az|vib_3)/i.test(c)) || "",
        temperature_c: cols.find((c) => /temp/i.test(c)) || "",
      });
      qc.invalidateQueries({ queryKey: ["datasets"] });
    } catch (e) {
      setErrMsg((e as Error).message);
    }
  };

  const startReplay = async () => {
    if (!selectedAssetId || !datasetName) {
      setErrMsg("Select an asset and upload/select a dataset first.");
      return;
    }
    setErrMsg(null);
    try {
      setOperatingMode("replay");
      const cleanMap: Record<string, string> = {};
      Object.entries(colMap).forEach(([k, v]) => {
        if (v) cleanMap[k] = v;
      });
      const res = await apiFetch<{ total_rows: number }>("/replay/start", {
        method: "POST",
        body: JSON.stringify({
          asset_id: selectedAssetId,
          dataset_name: datasetName,
          column_mapping: cleanMap,
          sampling_rate_hz: samplingRate,
          playback_speed: playbackSpeed,
          unit: "g",
        }),
      });
      setStatusMsg(`Replay started for '${datasetName}' (${res.total_rows} rows).`);
    } catch (e) {
      setErrMsg((e as Error).message);
    }
  };

  const stopReplay = async () => {
    if (!selectedAssetId) return;
    await apiFetch(`/replay/${selectedAssetId}/stop`, { method: "POST" });
    setStatusMsg("Replay stopped.");
  };

  const cols = (uploadRes?.columns as string[]) || [];
  const previewRows = (uploadRes?.preview as Array<Record<string, unknown>>) || [];
  const waveform = telemetry.snapshot?.waveform || [];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="RESOURCES // DATA PROVENANCE"
        title="Dataset &amp; Historical Replay"
        description="Upload CSV datasets, validate schemas, map telemetry axes, and stream historical runs with isolated replay provenance."
      />

      {errMsg && <ErrorBanner message={errMsg} />}
      {statusMsg && <div className="bg-[#00E5B0]/10 border border-[#00E5B0]/30 text-[#00E5B0] rounded-xl px-4 py-2.5 text-xs">{statusMsg}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <SectionCard title="Upload &amp; Column Mapping" className="space-y-3 text-xs">
          <label className="block border border-dashed border-[#363636] hover:border-[#00E5B0]/60 rounded-xl p-6 text-center cursor-pointer bg-[#080808]">
            <UploadCloud className="w-7 h-7 text-[#00E5B0] mx-auto mb-1.5" />
            <div className="font-semibold text-[#F5F5F5]">Upload CSV Dataset</div>
            <div className="text-[#737373] mt-0.5">Schema &amp; numeric columns validated</div>
            <input type="file" accept=".csv" className="hidden" onChange={(e) => handleUpload(e.target.files?.[0] || null)} />
          </label>

          {cols.length > 0 && (
            <div className="space-y-2.5 pt-3 border-t border-[#242424]">
              <div className="font-semibold text-[#F5F5F5]">Mapping ({datasetName})</div>
              {(["timestamp", "x", "y", "z", "temperature_c"] as const).map((field) => (
                <label key={field} className="flex items-center justify-between gap-2">
                  <span className="text-[#888888]">{field}:</span>
                  <select
                    value={colMap[field]}
                    onChange={(e) => setColMap({ ...colMap, [field]: e.target.value })}
                    className="w-40 bg-[#080808] border border-[#242424] rounded-lg px-2 py-1 text-[#F5F5F5]"
                  >
                    <option value="">(none)</option>
                    {cols.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </label>
              ))}
              <div className="grid grid-cols-2 gap-2 pt-1">
                <label className="space-y-1">
                  <span className="text-[#888888]">Rate (Hz)</span>
                  <input type="number" value={samplingRate} onChange={(e) => setSamplingRate(Number(e.target.value))} className="w-full bg-[#080808] border border-[#242424] rounded-lg px-2 py-1.5 font-mono" />
                </label>
                <label className="space-y-1">
                  <span className="text-[#888888]">Speed (x)</span>
                  <input type="number" step={0.5} min={0.5} max={10} value={playbackSpeed} onChange={(e) => setPlaybackSpeed(Number(e.target.value))} className="w-full bg-[#080808] border border-[#242424] rounded-lg px-2 py-1.5 font-mono" />
                </label>
              </div>
              <div className="flex gap-2 pt-2">
                <button type="button" onClick={startReplay} className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-[#00E5B0] hover:bg-[#00cca0] text-black font-semibold">
                  <Play className="w-3.5 h-3.5" /> Start Replay
                </button>
                <button type="button" onClick={stopReplay} className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-[#161616] border border-[#242424] text-[#F5F5F5]">
                  <Square className="w-3.5 h-3.5" /> Stop
                </button>
              </div>
            </div>
          )}
        </SectionCard>

        <div className="lg:col-span-2 space-y-4">
          <SectionCard title="Replay Telemetry Stream">
            {waveform.length === 0 ? (
              <EmptyState title="No Active Replay" description="Upload a CSV file and click 'Start Replay' to stream historical records." />
            ) : (
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={waveform}>
                    <CartesianGrid stroke="#1c1c1c" strokeDasharray="3 3" />
                    <XAxis dataKey="seq" stroke="#666666" tick={{ fontSize: 10 }} />
                    <YAxis stroke="#666666" tick={{ fontSize: 10 }} />
                    <Tooltip contentStyle={{ backgroundColor: "#111111", borderColor: "#242424", fontSize: 12, color: "#F5F5F5" }} />
                    <Line type="monotone" dataKey="x" name="X" stroke="#00E5B0" dot={false} isAnimationActive={false} />
                    <Line type="monotone" dataKey="temp_c" name="Temp (°C)" stroke="#FF4545" dot={false} isAnimationActive={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </SectionCard>

          {previewRows.length > 0 && (
            <SectionCard title="Uploaded CSV Preview (First 15 Rows)">
              <div className="overflow-x-auto max-h-56">
                <table className="w-full text-xs text-left">
                  <thead className="text-[#888888] border-b border-[#242424]">
                    <tr>{cols.map((c) => <th key={c} className="py-1.5 pr-3">{c}</th>)}</tr>
                  </thead>
                  <tbody className="divide-y divide-[#242424]">
                    {previewRows.map((row, idx) => (
                      <tr key={idx}>
                        {cols.map((c) => <td key={c} className="py-1 pr-3 font-mono">{String(row[c] ?? "")}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </SectionCard>
          )}

          <SectionCard title={`Registered Dataset Manifests (${datasets.length})`}>
            <div className="space-y-2 text-xs">
              {datasets.map((d) => (
                <div key={String(d.id)} className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-[#080808] border border-[#242424]">
                  <div>
                    <div className="font-semibold text-[#F5F5F5]">{String(d.name)} ({String(d.version)})</div>
                    <div className="text-[#737373]">{String(d.record_count)} rows &bull; {String(d.source)}</div>
                  </div>
                  <StatusPill status={String(d.classification)} />
                </div>
              ))}
            </div>
          </SectionCard>
        </div>
      </div>
    </div>
  );
}
