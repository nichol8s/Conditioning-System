import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Cpu, Play, RotateCcw, XCircle } from "lucide-react";
import { apiFetch } from "../api/client";
import type { ModelVersion, TrainingJob } from "../types";
import { ErrorBanner, LoadingState, PageHeader, SectionCard, StatusPill } from "../components/DesignSystem";

export function ModelManagementPage() {
  const qc = useQueryClient();
  const [modality, setModality] = useState<"vibration" | "anomaly">("vibration");
  const [algorithm, setAlgorithm] = useState("random_forest");
  const [selectedModel, setSelectedModel] = useState<ModelVersion | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const { data: models = [], isLoading } = useQuery({
    queryKey: ["models"],
    queryFn: () => apiFetch<ModelVersion[]>("/models"),
  });

  const { data: jobs = [] } = useQuery({
    queryKey: ["training-jobs"],
    queryFn: () => apiFetch<TrainingJob[]>("/training/jobs"),
    refetchInterval: 2000,
  });

  const startTrain = useMutation({
    mutationFn: () =>
      apiFetch<TrainingJob>("/training/start", {
        method: "POST",
        body: JSON.stringify({
          modality,
          algorithm: modality === "anomaly" ? "isolation_forest" : algorithm,
          dataset_name: "vertex_physical_vibration_v1",
        }),
      }),
    onSuccess: () => {
      setErrMsg(null);
      qc.invalidateQueries({ queryKey: ["training-jobs"] });
    },
    onError: (e: Error) => setErrMsg(e.message),
  });

  const activateMut = useMutation({
    mutationFn: (id: number) => apiFetch(`/models/${id}/activate`, { method: "POST" }),
    onSuccess: () => {
      setErrMsg(null);
      qc.invalidateQueries({ queryKey: ["models"] });
    },
    onError: (e: Error) => setErrMsg(e.message),
  });

  const rollbackMut = useMutation({
    mutationFn: (mod: string) => apiFetch(`/models/rollback/${mod}`, { method: "POST" }),
    onSuccess: () => {
      setErrMsg(null);
      qc.invalidateQueries({ queryKey: ["models"] });
    },
    onError: (e: Error) => setErrMsg(e.message),
  });

  const cancelJob = useMutation({
    mutationFn: (code: string) => apiFetch(`/training/jobs/${code}/cancel`, { method: "POST" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["training-jobs"] }),
  });

  const inspected = selectedModel || models.find((m) => m.modality === "vibration" && m.is_active) || models[0] || null;
  const cm = (inspected?.metrics_json?.confusion_matrix as number[][] | undefined) || null;
  const classes = (inspected?.metrics_json?.classes as string[] | undefined) || ["Healthy", "Moderate", "Severe"];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="INTELLIGENCE // MODEL REGISTRY"
        title="Model Management"
        description="SHA-256 verified artifacts, group-split evaluation metrics, background candidate training, activation gates, and rollback."
        actions={
          <button type="button" onClick={() => rollbackMut.mutate("vibration")} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#242424] bg-[#111111] hover:border-[#363636] text-xs">
            <RotateCcw className="w-3.5 h-3.5" /> Rollback Vibration Model
          </button>
        }
      />

      {errMsg && <ErrorBanner message={errMsg} />}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <SectionCard title="Train Candidate Model" right={<Cpu className="w-4 h-4 text-[#00E5B0]" />} className="space-y-3 text-xs">
          <label className="block space-y-1">
            <span className="text-[#888888]">Modality</span>
            <select aria-label="Modality" value={modality} onChange={(e) => setModality(e.target.value as "vibration" | "anomaly")} className="w-full bg-[#080808] border border-[#242424] rounded-lg px-2.5 py-2">
              <option value="vibration">Vibration Classifier</option>
              <option value="anomaly">Anomaly Detector (Isolation Forest)</option>
            </select>
          </label>
          {modality === "vibration" && (
            <label className="block space-y-1">
              <span className="text-[#888888]">Algorithm</span>
              <select aria-label="Algorithm" value={algorithm} onChange={(e) => setAlgorithm(e.target.value)} className="w-full bg-[#080808] border border-[#242424] rounded-lg px-2.5 py-2">
                <option value="random_forest">Random Forest</option>
                <option value="gradient_boosting">Gradient Boosting</option>
                <option value="logistic_regression">Logistic Regression Baseline</option>
              </select>
            </label>
          )}
          <button type="button" onClick={() => startTrain.mutate()} disabled={startTrain.isPending} className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-[#00E5B0] hover:bg-[#00cca0] text-black font-semibold">
            <Play className="w-3.5 h-3.5" /> Start Background Training
          </button>

          <div className="pt-3 border-t border-[#242424] space-y-2">
            <div className="font-semibold text-[#A3A3A3]">Training Jobs ({jobs.length})</div>
            <div className="max-h-56 overflow-y-auto space-y-2">
              {jobs.map((j) => (
                <div key={j.id} className="p-2.5 rounded-xl bg-[#080808] border border-[#242424] space-y-1">
                  <div className="flex justify-between items-center">
                    <span className="font-mono font-semibold text-[#F5F5F5]">{j.job_code}</span>
                    <StatusPill status={j.status} />
                  </div>
                  <div className="text-[#737373]">{j.modality} / {j.algorithm} &bull; {j.current_stage} ({j.progress_pct}%)</div>
                  {(j.status === "running" || j.status === "queued") && (
                    <button type="button" onClick={() => cancelJob.mutate(j.job_code)} className="inline-flex items-center gap-1 text-[#FF4545]">
                      <XCircle className="w-3 h-3" /> Cancel
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </SectionCard>

        <div className="lg:col-span-2 space-y-4">
          <SectionCard title={`Registered Model Versions (${models.length})`}>
            {isLoading ? (
              <LoadingState />
            ) : (
              <div className="space-y-2">
                {models.map((m) => (
                  <div
                    key={m.id}
                    onClick={() => setSelectedModel(m)}
                    className={`flex flex-wrap items-center justify-between gap-2 p-3.5 rounded-xl border cursor-pointer text-xs transition-colors ${
                      inspected?.id === m.id ? "bg-[#080808] border-[#00E5B0]/50" : "bg-[#080808] border-[#242424] hover:border-[#363636]"
                    }`}
                  >
                    <div>
                      <div className="font-semibold text-[#F5F5F5]">{m.model_id} v{m.version} ({m.algorithm})</div>
                      <div className="font-mono text-[11px] text-[#737373] mt-0.5">
                        {m.modality} &bull; {m.dataset_version} &bull; SHA256: {m.artifact_checksum.slice(0, 12)}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusPill status={m.is_active ? "active" : m.status} />
                      {!m.is_active && m.status === "validated" && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            activateMut.mutate(m.id);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#22C55E]/15 border border-[#22C55E]/40 text-[#22C55E] font-semibold"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Activate
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </SectionCard>

          {inspected && (
            <SectionCard title={`Evaluation Details — ${inspected.model_id} v${inspected.version}`}>
              <div className="space-y-4 text-xs">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {Object.entries(inspected.metrics_json)
                    .filter(([, v]) => typeof v === "number")
                    .slice(0, 8)
                    .map(([k, v]) => (
                      <div key={k} className="bg-[#080808] p-2.5 rounded-lg border border-[#242424]">
                        <div className="text-[#737373] truncate">{k}</div>
                        <div className="font-mono font-bold text-[#F5F5F5] mt-0.5">{String(v)}</div>
                      </div>
                    ))}
                </div>

                {cm && (
                  <div>
                    <div className="font-semibold text-[#A3A3A3] mb-2">Held-Out Test Confusion Matrix</div>
                    <table className="border border-[#242424] text-center font-mono">
                      <thead>
                        <tr className="bg-[#080808] text-[#888888]">
                          <th className="p-2 border border-[#242424]">Actual \ Pred</th>
                          {classes.map((c) => <th key={c} className="p-2 border border-[#242424]">{c}</th>)}
                        </tr>
                      </thead>
                      <tbody>
                        {cm.map((row, rIdx) => (
                          <tr key={rIdx}>
                            <td className="p-2 border border-[#242424] bg-[#080808] text-[#F5F5F5] font-semibold">{classes[rIdx]}</td>
                            {row.map((val, cIdx) => (
                              <td key={cIdx} className={`p-2 border border-[#242424] ${rIdx === cIdx ? "bg-[#00E5B0]/15 text-[#00E5B0] font-bold" : "text-[#737373]"}`}>
                                {val}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <div className="text-[#737373]">
                  <strong className="text-[#A3A3A3]">Known Limitations:</strong> {inspected.known_limitations}
                </div>
              </div>
            </SectionCard>
          )}
        </div>
      </div>
    </div>
  );
}
