import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye, Loader2, UploadCloud, ZoomIn, ZoomOut } from "lucide-react";
import { apiFetch } from "../api/client";
import { useAppStore } from "../stores/useAppStore";
import { EmptyState, ErrorBanner, PageHeader, SectionCard, StatusPill } from "../components/DesignSystem";

export function VisionInspectionPage() {
  const { selectedAssetId } = useAppStore();
  const qc = useQueryClient();
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [zoomed, setZoomed] = useState(false);
  const [result, setResult] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const { data: history = [] } = useQuery({
    queryKey: ["vision-history", selectedAssetId],
    queryFn: () => apiFetch<Array<Record<string, unknown>>>(`/vision/inspections?asset_id=${selectedAssetId || ""}&limit=15`),
    enabled:!!selectedAssetId,
  });

  React.useEffect(()=>()=>{if(previewUrl)URL.revokeObjectURL(previewUrl)},[previewUrl])
  const onFileChange = (f: File | null) => {
    if(loading)return
    if(f&&!["image/png","image/jpeg","image/webp"].includes(f.type)){setErrMsg("Use a PNG, JPEG or WebP image.");return}
    setResult(null)
    setFile(f);
    setErrMsg(null);
    setZoomed(false);
    setPreviewUrl(f ? URL.createObjectURL(f) : null);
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
    <div className="space-y-6">
      <PageHeader
        eyebrow="INSPECT // SURFACE VISION"
        title="Vision Inspection"
        description="Deterministic image quality assessment (sharpness, brightness, glare) and experimental HSV/texture corrosion screening."
      />

      {errMsg && <ErrorBanner message={errMsg} />}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionCard title="Image Upload &amp; Preview" subtitle="Supports PNG, JPG, WEBP up to 25 MB">
          <label onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();onFileChange(e.dataTransfer.files[0]||null)}} className="block focus-within:ring-2 border border-dashed border-[#363636] hover:border-[#00E5B0]/60 rounded-2xl p-8 text-center cursor-pointer bg-[#080808] transition-colors">
            <UploadCloud className="w-8 h-8 text-[#00E5B0] mx-auto mb-2" />
            <div className="text-sm font-medium text-[#F5F5F5]">Drop surface image here or click to browse</div>
            <div className="text-xs text-[#737373] mt-1">Validated for Laplacian sharpness, exposure, and specular glare</div>
            <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => onFileChange(e.target.files?.[0] || null)} />
          </label>

          {previewUrl && (
            <div className="mt-4 space-y-3">
              <div className="relative bg-[#080808] border border-[#242424] rounded-xl p-2 overflow-auto max-h-80">
                <button
                  type="button"
                  onClick={() => setZoomed(!zoomed)}
                  aria-label="Toggle image zoom"
                  className="absolute top-3 right-3 z-10 p-1.5 rounded-lg bg-black/80 border border-[#242424] text-[#F5F5F5]"
                >
                  {zoomed ? <ZoomOut className="w-4 h-4" /> : <ZoomIn className="w-4 h-4" />}
                </button>
                <img
                  src={previewUrl}
                  alt="Inspection preview"
                  className={`mx-auto rounded-lg object-contain transition-transform ${zoomed ? "max-w-none w-[180%]" : "max-h-64"}`}
                />
              </div>

              <button
                type="button"
                onClick={runInspection}
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#00E5B0] hover:bg-[#00cca0] text-black text-xs font-semibold disabled:opacity-60"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Eye className="w-4 h-4" />}
                {loading ? "Evaluating Image Quality & Features..." : "Run Surface Inspection"}
              </button>
            </div>
          )}
        </SectionCard>

        <SectionCard title="Inspection Diagnostics" subtitle="Honest model status &amp; quality gates">
          {!result ? (
            <EmptyState
              title="Awaiting Surface Image"
              description="Upload a machine surface photo to run sharpness/exposure checks and experimental corrosion screening. Supervised cracks/tool-wear CNN is currently unavailable without a labeled dataset."
            />
          ) : (
            <div className="space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-[#080808] p-4 rounded-xl border border-[#242424]">
                <div>
                  <div className="text-[#737373]">Classification</div>
                  <div className="font-display text-lg font-bold text-[#F5F5F5] mt-0.5">{String(result.predicted_class)}</div>
                </div>
                <div className="flex items-center gap-2">
                  <StatusPill status={String(result.model_status)} label={`Model: ${String(result.model_status)}`} />
                  {result.confidence != null && (
                    <span className="font-mono px-2.5 py-1 rounded-lg bg-[#161616] border border-[#242424]">
                      {(Number(result.confidence) * 100).toFixed(1)}%
                    </span>
                  )}
                </div>
              </div>

              {warnings.length > 0 && (
                <div className="bg-[#FFB547]/10 border border-[#FFB547]/35 rounded-xl p-3 text-[#FFB547] space-y-1">
                  <div className="font-semibold">Image Quality Warnings</div>
                  {warnings.map((w, i) => <div key={i}>&bull; {w}</div>)}
                </div>
              )}

              {qMetrics && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div className="bg-[#080808] p-2.5 rounded-lg border border-[#242424]">
                    <div className="text-[#737373]">Sharpness</div>
                    <div className="font-mono font-semibold text-[#F5F5F5]">{qMetrics.sharpness_laplacian_var}</div>
                  </div>
                  <div className="bg-[#080808] p-2.5 rounded-lg border border-[#242424]">
                    <div className="text-[#737373]">Brightness</div>
                    <div className="font-mono font-semibold text-[#F5F5F5]">{qMetrics.brightness_mean}/255</div>
                  </div>
                  <div className="bg-[#080808] p-2.5 rounded-lg border border-[#242424]">
                    <div className="text-[#737373]">Contrast</div>
                    <div className="font-mono font-semibold text-[#F5F5F5]">{qMetrics.contrast_std}</div>
                  </div>
                  <div className="bg-[#080808] p-2.5 rounded-lg border border-[#242424]">
                    <div className="text-[#737373]">Glare</div>
                    <div className="font-mono font-semibold text-[#F5F5F5]">{(qMetrics.glare_fraction * 100).toFixed(1)}%</div>
                  </div>
                </div>
              )}

              <div className="bg-[#080808] p-3.5 rounded-xl border border-[#242424] text-[#A3A3A3] space-y-1.5">
                <div><strong className="text-[#F5F5F5]">Model Version:</strong> <span className="font-mono">{String(result.model_version)}</span></div>
                <div><strong className="text-[#F5F5F5]">Method:</strong> {String(result.explanation)}</div>
                <div className="text-[#737373]">Supervised Cracks/Tool-Wear CNN: Unavailable (requires labeled industrial defect image dataset).</div>
              </div>
            </div>
          )}
        </SectionCard>
      </div>

      <div id="history">
        <SectionCard title="Inspection History" subtitle="Persisted visual inspection logs">
          {history.length === 0 ? (
            <div className="text-xs text-[#737373]">No vision inspection records stored yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="text-[#737373] border-b border-[#242424]">
                  <tr>
                    <th className="py-2 pr-3">Timestamp</th>
                    <th className="py-2 pr-3">Filename</th>
                    <th className="py-2 pr-3">Result</th>
                    <th className="py-2 pr-3">Quality</th>
                    <th className="py-2">Model Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#242424]">
                  {history.map((h) => (
                    <tr key={String(h.id)}>
                      <td className="py-2.5 pr-3 font-mono text-[#888888]">{new Date(String(h.timestamp)).toLocaleString()}</td>
                      <td className="py-2.5 pr-3 text-[#F5F5F5]">{String(h.image_filename)}</td>
                      <td className="py-2.5 pr-3 font-medium">{String(h.predicted_class)}</td>
                      <td className="py-2.5 pr-3"><StatusPill status={h.quality_passed ? "ok" : "warning"} label={h.quality_passed ? "Passed" : "Warn"} /></td>
                      <td className="py-2.5"><StatusPill status={String(h.model_status)} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </SectionCard>
      </div>
    </div>
  );
}
