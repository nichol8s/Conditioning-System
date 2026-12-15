import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Settings } from "lucide-react";
import { apiFetch } from "../api/client";
import { useAppStore } from "../stores/useAppStore";
import { ErrorBanner, LoadingSpinner, StatusBadge } from "../components/UiPrimitives";

export function SettingsPage() {
  const { theme, toggleTheme, tempUnit, setTempUnit } = useAppStore();
  const qc = useQueryClient();
  const [retentionHours, setRetentionHours] = useState(24);
  const [vibWeight, setVibWeight] = useState(0.4);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const { data: cfg, isLoading } = useQuery({
    queryKey: ["system-config"],
    queryFn: () => apiFetch<{ runtime: Record<string, unknown>; preferences: Record<string, unknown> }>("/config"),
  });

  const { data: diag } = useQuery({
    queryKey: ["diagnostics"],
    queryFn: () => apiFetch<Record<string, unknown>>("/diagnostics"),
  });

  const savePreferences = async () => {
    setErrMsg(null);
    setSavedMsg(null);
    try {
      await apiFetch("/config", {
        method: "PUT",
        body: JSON.stringify({
          configs: {
            display_temp_unit: tempUnit,
            raw_retention_policy_hours: retentionHours,
            fusion_vibration_weight: vibWeight,
          },
        }),
      });
      setSavedMsg("Settings persisted to backend configuration.");
      qc.invalidateQueries({ queryKey: ["system-config"] });
    } catch (e) {
      setErrMsg((e as Error).message);
    }
  };

  if (isLoading) return <LoadingSpinner />;

  const rt = cfg?.runtime || {};

  return (
    <div className="space-y-5 max-w-5xl">
      <div>
        <h1 className="text-xl font-bold flex items-center gap-2"><Settings className="w-5 h-5 text-cyan-400" /> System Settings &amp; Diagnostics</h1>
        <p className="text-xs text-slate-400">Units, retention preferences, theme, AI/notification status, and backend diagnostics (secrets stay environment-only)</p>
      </div>

      {errMsg && <ErrorBanner message={errMsg} />}
      {savedMsg && <div className="bg-emerald-500/10 border border-emerald-500/40 text-emerald-300 rounded-lg px-4 py-2 text-xs">{savedMsg}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
        <div className="bg-vertex-panel border border-vertex-border rounded-xl p-4 space-y-4">
          <h2 className="text-sm font-semibold">Preferences</h2>

          <div className="flex items-center justify-between">
            <span>Dashboard Theme</span>
            <button type="button" onClick={toggleTheme} className="px-3 py-1.5 rounded-lg border border-vertex-border bg-vertex-surface hover:bg-slate-800">
              Current: {theme.toUpperCase()} (Switch)
            </button>
          </div>

          <div className="flex items-center justify-between">
            <span>Temperature Display Unit</span>
            <select value={tempUnit} onChange={(e) => setTempUnit(e.target.value as "C" | "F")} className="bg-vertex-surface border border-vertex-border rounded-lg px-3 py-1.5">
              <option value="C">Celsius (°C)</option>
              <option value="F">Fahrenheit (°F)</option>
            </select>
          </div>

          <label className="flex items-center justify-between">
            <span>Raw Reading Retention (hours)</span>
            <input type="number" min={1} max={720} value={retentionHours} onChange={(e) => setRetentionHours(Number(e.target.value))} className="w-24 bg-vertex-surface border border-vertex-border rounded-lg px-2.5 py-1.5" />
          </label>

          <label className="flex items-center justify-between">
            <span>Experimental Fusion Vibration Weight</span>
            <input type="number" step={0.05} min={0.1} max={0.8} value={vibWeight} onChange={(e) => setVibWeight(Number(e.target.value))} className="w-24 bg-vertex-surface border border-vertex-border rounded-lg px-2.5 py-1.5" />
          </label>

          <button type="button" onClick={savePreferences} className="w-full py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-semibold">
            Save Preferences
          </button>
        </div>

        <div className="bg-vertex-panel border border-vertex-border rounded-xl p-4 space-y-3">
          <h2 className="text-sm font-semibold">Runtime &amp; Integration Status</h2>
          <div className="space-y-2">
            <div className="flex justify-between">
              <span className="text-slate-400">SMTP Email Notifications</span>
              <StatusBadge status={rt.smtp_enabled ? (rt.smtp_configured ? "active" : "simulated") : "disconnected"} label={rt.smtp_enabled ? (rt.smtp_use_mock ? "Mock Provider" : "SMTP Enabled") : "Disabled (env)"} />
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Local Ollama ({String(rt.ollama_model)})</span>
              <StatusBadge status={diag?.ollama_available ? "connected" : "unavailable"} label={diag?.ollama_available ? "Reachable" : "Offline (Fallback Active)"} />
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Authentication</span>
              <StatusBadge status={rt.auth_enabled ? "active" : "info"} label={rt.auth_enabled ? "JWT Enabled" : "Local Dev Mode"} />
            </div>
          </div>

          <div className="pt-3 border-t border-vertex-border">
            <h3 className="font-semibold mb-1.5">System Diagnostics</h3>
            <pre className="bg-vertex-surface border border-vertex-border rounded-lg p-2.5 font-mono text-[11px] overflow-x-auto text-slate-300">
              {JSON.stringify(diag || {}, null, 2)}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
