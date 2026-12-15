import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "../api/client";
import { useAppStore } from "../stores/useAppStore";
import { ErrorBanner, LoadingState, PageHeader, SectionCard, StatusPill } from "../components/DesignSystem";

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

  if (isLoading) return <LoadingState />;
  const rt = cfg?.runtime || {};

  return (
    <div className="space-y-6 max-w-5xl">
      <PageHeader
        eyebrow="SYSTEM // CONFIGURATION"
        title="Settings &amp; Diagnostics"
        description="Measurement units, data retention, experimental fusion weights, integration readiness, and system diagnostics."
      />

      {errMsg && <ErrorBanner message={errMsg} />}
      {savedMsg && <div className="bg-[#00E5B0]/10 border border-[#00E5B0]/30 text-[#00E5B0] rounded-xl px-4 py-2.5 text-xs">{savedMsg}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
        <SectionCard title="Platform Preferences" className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-[#A3A3A3]">Interface Theme</span>
            <button type="button" onClick={toggleTheme} className="px-3 py-1.5 rounded-lg border border-[#242424] bg-[#080808] hover:border-[#363636]">
              Current: {theme.toUpperCase()} (Toggle)
            </button>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-[#A3A3A3]">Temperature Display Unit</span>
            <select value={tempUnit} onChange={(e) => setTempUnit(e.target.value as "C" | "F")} className="bg-[#080808] border border-[#242424] rounded-lg px-3 py-1.5">
              <option value="C">Celsius (°C)</option>
              <option value="F">Fahrenheit (°F)</option>
            </select>
          </div>

          <label className="flex items-center justify-between">
            <span className="text-[#A3A3A3]">Raw Reading Retention (hours)</span>
            <input type="number" min={1} max={720} value={retentionHours} onChange={(e) => setRetentionHours(Number(e.target.value))} className="w-24 bg-[#080808] border border-[#242424] rounded-lg px-2.5 py-1.5 font-mono" />
          </label>

          <label className="flex items-center justify-between">
            <span className="text-[#A3A3A3]">Experimental Fusion Vibration Weight</span>
            <input type="number" step={0.05} min={0.1} max={0.8} value={vibWeight} onChange={(e) => setVibWeight(Number(e.target.value))} className="w-24 bg-[#080808] border border-[#242424] rounded-lg px-2.5 py-1.5 font-mono" />
          </label>

          <button type="button" onClick={savePreferences} className="w-full py-2.5 rounded-xl bg-[#00E5B0] hover:bg-[#00cca0] text-black font-semibold">
            Save Preferences
          </button>
        </SectionCard>

        <SectionCard title="Runtime &amp; Integration Status" className="space-y-3">
          <div className="space-y-2.5">
            <div className="flex justify-between items-center">
              <span className="text-[#888888]">SMTP Email Notifications</span>
              <StatusPill status={rt.smtp_enabled ? (rt.smtp_configured ? "active" : "simulated") : "disconnected"} label={rt.smtp_enabled ? (rt.smtp_use_mock ? "Mock Provider" : "SMTP Enabled") : "Disabled (env)"} />
            </div>
            <div className="flex justify-between items-center">
              <span className="text-[#888888]">Local Ollama ({String(rt.ollama_model)})</span>
              <StatusPill status={diag?.ollama_available ? "connected" : "unavailable"} label={diag?.ollama_available ? "Reachable" : "Offline (Fallback Active)"} />
            </div>
            <div className="flex justify-between items-center">
              <span className="text-[#888888]">Authentication</span>
              <StatusPill status={rt.auth_enabled ? "active" : "info"} label={rt.auth_enabled ? "JWT Enabled" : "Local Dev Mode"} />
            </div>
          </div>

          <div className="pt-3 border-t border-[#242424]">
            <div className="font-semibold text-[#F5F5F5] mb-2">System Diagnostics</div>
            <pre className="bg-[#080808] border border-[#242424] rounded-xl p-3 font-mono text-[11px] overflow-x-auto text-[#A3A3A3]">
              {JSON.stringify(diag || {}, null, 2)}
            </pre>
          </div>
        </SectionCard>
      </div>
    </div>
  );
}
