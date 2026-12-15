import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye, UploadCloud } from "lucide-react";
import { apiFetch } from "../api/client";
import { useAppStore } from "../stores/useAppStore";
import { EmptyState, ErrorBanner, StatusBadge } from "../components/UiPrimitives";

export function VisionInspectionPage() {
  const { selectedAssetId } = useAppStore();
  const qc = useQueryClient();
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const { data: history = [] } = useQuery({
    queryKey: ["vision-history", selectedAssetId],
    queryFn: () => apiFetch<Array<Record<string, unknown>>>(`/vision/inspections?asset_id=${selectedAssetId || ""}&limit=15`),
  });

  const onFileChange = (f: File | null) => {
    setFile(f);
    setErrMsg(null);
    if (f) {
      setPreviewUrl(URL.createObjectURL(f));
    } else {
      setPreviewUrl(null);
    }
  };

  const runInspection = async () => {
    if (!file || !selectedAssetId) {
      setErrMsg("Select an asset and choose an image file first.");
      return;
    }
    setLoading(true);
    setErrMsg(null);
    try {
      const fd = new FormData();
      fd.append("asset_id", String(selectedAssetId));
      fd.append("data_source", "upload");
      fd.append("file", file);
      const res = await apiFetch<Record<string, unknown>>("/vision/inspect", { method: "POST", body: fd });
      setResult(res);
      qc.invalidateQueries({ queryKey: ["vision-history", selectedAssetId] });
    } catch (e) {
      setErrMsg((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const warnings = (result?.quality_warnings as string[] | undefined) || [];
  const qMetrics = result?.quality_metrics as Record<string, number> | undefined;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold">Vision Inspection</h1>
        <p className="text-xs text-slate-400">
          Surface image validation, blur/lighting quality assessment, and experimental HSV/texture corrosion screening
        </p>
      </div>

      {errMsg && <ErrorBanner message={errMsg} />}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-vertex-panel border border-vertex-border rounded-xl p-4 space-y-4">
          <label className="block border-2 border-dashed border-vertex-border hover:border-cyan-500/60 rounded-xl p-6 text-center cursor-pointer bg-vertex-surface/40">
            <UploadCloud className="w-8 h-8 text-cyan-400 mx-auto mb-2" />
            <div className="text-sm font-medium">Upload Inspection Image (PNG, JPG, WEBP)</div>
            <div className="text-xs text-slate-400 mt-1">Validated for sharpness, brightness, glare &amp; format</div>
            <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => onFileChange(e.target.files?.[0] || null)} />
          </label>

          {previewUrl && (
            <div className="space-y-3">
              <img src={previewUrl} alt="Inspection preview" className="max-h-64 rounded-lg border border-vertex-border mx-auto object-contain" />
              <button
                type="button"
                onClick={runInspection}
                disabled={loading}
                className="w-full py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold"
              >
                {loading ? "Inspecting Image..." : "Run Surface Inspection"}
              </button>
            </div>
          )}
        </div>

        <div className="bg-vertex-panel border border-vertex-border rounded-xl p-4 space-y-3">
          <h2 className="text-sm font-semibold flex items-center gap-2">
            <Eye className="w-4 h-4 text-cyan-400" /> Inspection Results
          </h2>
          {!result ? (
            <EmptyState title="No Image Inspected" description="Upload a machine surface photo to run quality checks and experimental corrosion screening." />
          ) : (
            <div className="space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-vertex-surface p-3 rounded-lg border border-vertex-border">
                <div>
                  <div className="text-slate-400">Assessment</div>
                  <div className="text-base font-bold text-slate-100 mt-0.5">{String(result.predicted_class)}</div>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={String(result.model_status)} label={`Model: ${String(result.model_status)}`} />
                  {result.confidence != null && (
                    <span className="px-2.5 py-1 rounded bg-slate-800 font-mono">{(Number(result.confidence) * 100).toFixed(1)}%</span>
                  )}
                </div>
              </div>

              {warnings.length > 0 && (
                <div className="bg-amber-500/10 border border-amber-500/40 rounded-lg p-3 text-amber-300 space-y-1">
                  <div className="font-semibold">Image Quality Warnings:</div>
                  {warnings.map((w, i) => <div key={i}>&bull; {w}</div>)}
                </div>
              )}

              {qMetrics && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div className="bg-vertex-surface p-2 rounded border border-vertex-border">
                    <div className="text-slate-400">Sharpness</div>
                    <div className="font-mono font-semibold">{qMetrics.sharpness_laplacian_var}</div>
                  </div>
                  <div className="bg-vertex-surface p-2 rounded border border-vertex-border">
                    <div className="text-slate-400">Brightness</div>
                    <div className="font-mono font-semibold">{qMetrics.brightness_mean}/255</div>
                  </div>
                  <div className="bg-vertex-surface p-2 rounded border border-vertex-border">
                    <div className="text-slate-400">Contrast</div>
                    <div className="font-mono font-semibold">{qMetrics.contrast_std}</div>
                  </div>
                  <div className="bg-vertex-surface p-2 rounded border border-vertex-border">
                    <div className="text-slate-400">Glare</div>
                    <div className="font-mono font-semibold">{(qMetrics.glare_fraction * 100).toFixed(1)}%</div>
                  </div>
                </div>
              )}

              <div className="bg-vertex-surface p-3 rounded-lg border border-vertex-border text-slate-300 space-y-1">
                <div><strong>Model Version:</strong> {String(result.model_version)}</div>
                <div><strong>Explanation:</strong> {String(result.explanation)}</div>
                <div className="text-slate-400"><strong>Supervised Cracks/Tool-Wear CNN:</strong> Unavailable (requires labeled defect image dataset).</div>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="bg-vertex-panel border border-vertex-border rounded-xl p-4">
        <h2 className="text-sm font-semibold mb-3">Inspection History</h2>
        {history.length === 0 ? (
          <div className="text-xs text-slate-400">No vision inspection records stored yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="text-slate-400 border-b border-vertex-border">
                <tr>
                  <th className="py-2 pr-3">Timestamp</th>
                  <th className="py-2 pr-3">Filename</th>
                  <th className="py-2 pr-3">Result</th>
                  <th className="py-2 pr-3">Quality</th>
                  <th className="py-2">Model Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-vertex-border">
                {history.map((h) => (
                  <tr key={String(h.id)}>
                    <td className="py-2 pr-3 text-slate-400">{new Date(String(h.timestamp)).toLocaleString()}</td>
                    <td className="py-2 pr-3">{String(h.image_filename)}</td>
                    <td className="py-2 pr-3 font-medium">{String(h.predicted_class)}</td>
                    <td className="py-2 pr-3"><StatusBadge status={h.quality_passed ? "ok" : "warning"} label={h.quality_passed ? "Passed" : "Warn"} /></td>
                    <td className="py-2"><StatusBadge status={String(h.model_status)} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
