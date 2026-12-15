import React from "react";
import { useQuery } from "@tanstack/react-query";
import { Activity, AlertTriangle, Boxes, Cpu, Eye, Radio, Wrench } from "lucide-react";
import { Link } from "react-router-dom";
import { apiFetch } from "../api/client";
import { useAssetTelemetry } from "../hooks/useAssetTelemetry";
import { useAppStore } from "../stores/useAppStore";
import { EmptyState, ErrorBanner, LoadingSpinner, MetricCard, StatusBadge } from "../components/UiPrimitives";

interface DashboardSummary {
  timestamp: string;
  data_source_filter: string;
  system_status: string;
  counts: {
    registered_assets: number;
    total_sensors: number;
    active_sensors: number;
    disconnected_sensors: number;
    open_alerts: number;
    critical_alerts: number;
    open_maintenance_orders: number;
    active_acquisition_sessions: number;
  };
  active_sessions: Array<{
    asset_id: number;
    session_id: number;
    session_uid: string;
    data_source: string;
    paused: boolean;
    elapsed_s: number;
    status: string;
  }>;
  latest_health_assessments: Array<{
    id: number;
    asset_id: number;
    data_source: string;
    overall_score: number | null;
    condition_category: string;
    data_coverage: number;
    critical_warnings: string[];
    timestamp: string;
  }>;
  recent_inspections: Array<{
    id: number;
    asset_id: number;
    image_filename: string;
    predicted_class: string;
    confidence: number | null;
    model_status: string;
    timestamp: string;
  }>;
  critical_alert_items: Array<{
    id: number;
    asset_id: number;
    title: string;
    message: string;
    data_source: string;
    last_seen_at: string;
  }>;
}

export function CommandCenterPage() {
  const { selectedAssetId, operatingMode, tempUnit } = useAppStore();
  const telemetry = useAssetTelemetry(selectedAssetId);

  const { data: summary, isLoading, error } = useQuery({
    queryKey: ["dashboard-summary", operatingMode],
    queryFn: () => apiFetch<DashboardSummary>(`/dashboard/summary?data_source=${operatingMode}`),
    refetchInterval: 4000,
  });

  if (isLoading) return <LoadingSpinner label="Loading Command Centre telemetry..." />;
  if (error) return <ErrorBanner message={(error as Error).message} />;
  if (!summary) return null;

  const snap = telemetry.snapshot;
  const vibRms = snap?.time_features?.rms;
  const tempC = snap?.thermal?.current_temp_c;
  const displayTemp =
    tempC !== undefined && tempC !== null
      ? tempUnit === "F"
        ? `${((tempC * 9) / 5 + 32).toFixed(1)} °F`
        : `${tempC.toFixed(1)} °C`
      : "Unavailable";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-100">Command Centre</h1>
          <p className="text-xs text-slate-400">
            Real-time industrial overview &bull; Data Source Filter: <span className="text-cyan-400 font-medium">{operatingMode}</span>
          </p>
        </div>
        <div className="flex items-center gap-2">
          <StatusBadge status={summary.system_status} />
          <StatusBadge status={telemetry.connected ? "connected" : "disconnected"} label={telemetry.connected ? "WS Stream Ready" : "WS Disconnected"} />
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          title="Registered Assets"
          value={summary.counts.registered_assets}
          subtitle={`${summary.counts.active_acquisition_sessions} active session(s)`}
          icon={<Boxes className="w-4 h-4 text-cyan-400" />}
        />
        <MetricCard
          title="Sensor Fleet"
          value={`${summary.counts.active_sensors} / ${summary.counts.total_sensors}`}
          subtitle={`${summary.counts.disconnected_sensors} disconnected / unavailable`}
          icon={<Radio className="w-4 h-4 text-emerald-400" />}
          tone={summary.counts.active_sensors > 0 ? "ok" : "default"}
        />
        <MetricCard
          title="Critical Alerts"
          value={summary.counts.critical_alerts}
          subtitle={`${summary.counts.open_alerts} total open alerts (${operatingMode})`}
          icon={<AlertTriangle className="w-4 h-4 text-red-400" />}
          tone={summary.counts.critical_alerts > 0 ? "crit" : "ok"}
        />
        <MetricCard
          title="Maintenance Queue"
          value={summary.counts.open_maintenance_orders}
          subtitle="Scheduled or in-progress work orders"
          icon={<Wrench className="w-4 h-4 text-amber-400" />}
        />
      </div>

      {/* Selected Asset Live Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="bg-vertex-panel border border-vertex-border rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <Activity className="w-4 h-4 text-cyan-400" />
              Selected Asset Live Summary
            </h2>
            <StatusBadge status={snap?.connection_status || "disconnected"} />
          </div>
          {!snap ? (
            <EmptyState
              title="No Active Stream for Selected Asset"
              description="Start a Live Hardware session, Simulation Lab scenario, or Dataset Replay to observe telemetry."
              action={
                <Link to="/simulation" className="inline-block px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-xs font-medium text-white">
                  Open Simulation Lab
                </Link>
              }
            />
          ) : (
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="bg-vertex-surface rounded-lg p-3 border border-vertex-border">
                <div className="text-slate-400">Vibration RMS</div>
                <div className="text-lg font-bold tabular-nums mt-0.5">
                  {vibRms !== undefined && vibRms !== null ? `${vibRms.toFixed(3)} g` : "Unavailable"}
                </div>
              </div>
              <div className="bg-vertex-surface rounded-lg p-3 border border-vertex-border">
                <div className="text-slate-400">Temperature</div>
                <div className="text-lg font-bold tabular-nums mt-0.5">{displayTemp}</div>
              </div>
              <div className="bg-vertex-surface rounded-lg p-3 border border-vertex-border">
                <div className="text-slate-400">ML Condition</div>
                <div className="mt-1">
                  <StatusBadge status={snap.vibration_prediction?.predicted_class || "unknown"} />
                </div>
              </div>
              <div className="bg-vertex-surface rounded-lg p-3 border border-vertex-border">
                <div className="text-slate-400">Health Index</div>
                <div className="text-lg font-bold tabular-nums mt-0.5">
                  {snap.health?.overall_score !== null && snap.health?.overall_score !== undefined
                    ? `${snap.health.overall_score.toFixed(1)} / 100`
                    : "Unknown"}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Recent Health Assessments */}
        <div className="bg-vertex-panel border border-vertex-border rounded-xl p-4">
          <h2 className="text-sm font-semibold flex items-center gap-2 mb-3">
            <Cpu className="w-4 h-4 text-cyan-400" />
            Recent Health Assessments ({operatingMode})
          </h2>
          {summary.latest_health_assessments.length === 0 ? (
            <EmptyState title="No Assessments Yet" description="Health assessments appear once sensor windows are analyzed." />
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {summary.latest_health_assessments.map((h) => (
                <div key={h.id} className="flex items-center justify-between p-2.5 rounded-lg bg-vertex-surface border border-vertex-border text-xs">
                  <div>
                    <div className="font-medium text-slate-200">
                      Asset #{h.asset_id} &bull; {h.overall_score !== null ? `${h.overall_score}/100` : "Unknown"}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {new Date(h.timestamp).toLocaleTimeString()} &bull; Coverage {(h.data_coverage * 100).toFixed(0)}%
                    </div>
                  </div>
                  <StatusBadge status={h.condition_category} />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Critical Alerts & Vision */}
        <div className="bg-vertex-panel border border-vertex-border rounded-xl p-4 space-y-4">
          <div>
            <h2 className="text-sm font-semibold flex items-center gap-2 mb-2">
              <AlertTriangle className="w-4 h-4 text-red-400" />
              Active Critical Alerts
            </h2>
            {summary.critical_alert_items.length === 0 ? (
              <div className="text-xs text-slate-400 py-2">No active critical alerts for source '{operatingMode}'.</div>
            ) : (
              <div className="space-y-2">
                {summary.critical_alert_items.map((a) => (
                  <div key={a.id} className="p-2.5 rounded-lg bg-red-500/10 border border-red-500/30 text-xs">
                    <div className="font-semibold text-red-300">{a.title}</div>
                    <div className="text-slate-300 mt-0.5">{a.message}</div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="pt-2 border-t border-vertex-border">
            <h2 className="text-sm font-semibold flex items-center gap-2 mb-2">
              <Eye className="w-4 h-4 text-cyan-400" />
              Recent Vision Inspections
            </h2>
            {summary.recent_inspections.length === 0 ? (
              <div className="text-xs text-slate-400">No vision inspections recorded.</div>
            ) : (
              <div className="space-y-1.5">
                {summary.recent_inspections.slice(0, 3).map((insp) => (
                  <div key={insp.id} className="flex items-center justify-between text-xs bg-vertex-surface p-2 rounded-lg border border-vertex-border">
                    <span className="truncate max-w-[160px] text-slate-300">{insp.image_filename}</span>
                    <StatusBadge status={insp.predicted_class} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
