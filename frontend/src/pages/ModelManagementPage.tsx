import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Cpu, Play, RotateCcw, XCircle } from "lucide-react";
import { apiFetch } from "../api/client";
import type { ModelVersion, TrainingJob } from "../types";
import { ErrorBanner, LoadingSpinner, StatusBadge } from "../components/UiPrimitives";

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
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Model Registry &amp; Training</h1>
          <p className="text-xs text-slate-400">Versioned artifacts with SHA-256 verification, group-split validation metrics, activation, and rollback</p>
        </div>
        <button type="button" onClick={() => rollbackMut.mutate("vibration")} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-vertex-border bg-vertex-panel text-xs hover:bg-slate-800">
          <RotateCcw className="w-3.5 h-3.5" /> Rollback Vibration Model
        </button>
      </div>

      {errMsg && <ErrorBanner message={errMsg} />}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Start Training */}
        <div className="bg-vertex-panel border border-vertex-border rounded-xl p-4 space-y-3 text-xs">
          <h2 className="text-sm font-semibold flex items-center gap-2"><Cpu className="w-4 h-4 text-cyan-400" /> Train Candidate Model</h2>
          <label className="block space-y-1">
            <span className="text-slate-400">Modality</span>
            <select value={modality} onChange={(e) => setModality(e.target.value as "vibration" | "anomaly")} className="w-full bg-vertex-surface border border-vertex-border rounded-lg px-2.5 py-1.5">
              <option value="vibration">Vibration Classifier</option>
              <option value="anomaly">Anomaly Detector (Isolation Forest)</option>
            </select>
          </label>
          {modality === "vibration" && (
            <label className="block space-y-1">
              <span className="text-slate-400">Algorithm</span>
              <select value={algorithm} onChange={(e) => setAlgorithm(e.target.value)} className="w-full bg-vertex-surface border border-vertex-border rounded-lg px-2.5 py-1.5">
                <option value="random_forest">Random Forest</option>
                <option value="gradient_boosting">Gradient Boosting</option>
                <option value="logistic_regression">Logistic Regression Baseline</option>
              </select>
            </label>
          )}
          <button type="button" onClick={() => startTrain.mutate()} disabled={startTrain.isPending} className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-semibold">
            <Play className="w-3.5 h-3.5" /> Start Background Training
          </button>

          <div className="pt-2 border-t border-vertex-border space-y-2">
            <div className="font-semibold text-slate-300">Training Jobs ({jobs.length})</div>
            <div className="max-h-56 overflow-y-auto space-y-2">
              {jobs.map((j) => (
                <div key={j.id} className="p-2 rounded-lg bg-vertex-surface border border-vertex-border space-y-1">
                  <div className="flex justify-between items-center">
                    <span className="font-mono font-semibold">{j.job_code}</span>
                    <StatusBadge status={j.status} />
                  </div>
                  <div className="text-slate-400">{j.modality} / {j.algorithm} &bull; {j.current_stage} ({j.progress_pct}%)</div>
                  {(j.status === "running" || j.status === "queued") && (
                    <button type="button" onClick={() => cancelJob.mutate(j.job_code)} className="inline-flex items-center gap-1 text-red-400 hover:text-red-300">
                      <XCircle className="w-3 h-3" /> Cancel
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Registered Models & Metrics */}
        <div className="lg:col-span-2 space-y-4">
          <div className="bg-vertex-panel border border-vertex-border rounded-xl p-4">
            <h2 className="text-sm font-semibold mb-3">Registered Model Versions ({models.length})</h2>
            {isLoading ? (
              <LoadingSpinner />
            ) : (
              <div className="space-y-2">
                {models.map((m) => (
                  <div
                    key={m.id}
                    onClick={() => setSelectedModel(m)}
                    className={`flex flex-wrap items-center justify-between gap-2 p-3 rounded-lg border cursor-pointer text-xs ${
                      inspected?.id === m.id ? "bg-cyan-500/10 border-cyan-500/50" : "bg-vertex-surface border-vertex-border"
                    }`}
                  >
                    <div>
                      <div className="font-semibold text-slate-100">{m.model_id} v{m.version} ({m.algorithm})</div>
                      <div className="text-slate-400">
                        Modality: {m.modality} &bull; Dataset: {m.dataset_version} &bull; SHA256: {m.artifact_checksum.slice(0, 12)}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={m.is_active ? "active" : m.status} />
                      {!m.is_active && m.status === "validated" && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            activateMut.mutate(m.id);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-semibold"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Activate
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {inspected && (
            <div className="bg-vertex-panel border border-vertex-border rounded-xl p-4 space-y-3 text-xs">
              <h3 className="text-sm font-semibold">Evaluation Details — {inspected.model_id} v{inspected.version}</h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {Object.entries(inspected.metrics_json)
                  .filter(([, v]) => typeof v === "number")
                  .slice(0, 8)
                  .map(([k, v]) => (
                    <div key={k} className="bg-vertex-surface p-2 rounded border border-vertex-border">
                      <div className="text-slate-400 truncate">{k}</div>
                      <div className="font-mono font-bold text-slate-100 mt-0.5">{String(v)}</div>
                    </div>
                  ))}
              </div>

              {cm && (
                <div>
                  <div className="font-semibold text-slate-300 mb-1.5">Held-Out Test Confusion Matrix</div>
                  <table className="border border-vertex-border text-center font-mono">
                    <thead>
                      <tr className="bg-vertex-surface text-slate-400">
                        <th className="p-2 border border-vertex-border">Actual \ Pred</th>
                        {classes.map((c) => <th key={c} className="p-2 border border-vertex-border">{c}</th>)}
                      </tr>
                    </thead>
                    <tbody>
                      {cm.map((row, rIdx) => (
                        <tr key={rIdx}>
                          <td className="p-2 border border-vertex-border bg-vertex-surface text-slate-300 font-semibold">{classes[rIdx]}</td>
                          {row.map((val, cIdx) => (
                            <td key={cIdx} className={`p-2 border border-vertex-border ${rIdx === cIdx ? "bg-emerald-500/15 text-emerald-300 font-bold" : "text-slate-400"}`}>
                              {val}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="text-slate-400">
                <strong>Known Limitations:</strong> {inspected.known_limitations}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
