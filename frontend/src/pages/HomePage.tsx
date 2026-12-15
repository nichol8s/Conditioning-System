import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Boxes, Cpu, Database, FlaskConical, Play, Radio, ShieldAlert } from "lucide-react";
import { apiFetch } from "../api/client";
import { useBackendStatus } from "../hooks/useBackendStatus";
import { useAppStore } from "../stores/useAppStore";
import type { Asset } from "../types";
import { HeroSignalField } from "../components/HeroSignalField";
import { ErrorBanner, SectionCard, StatusPill } from "../components/DesignSystem";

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
    session_uid: string;
    data_source: string;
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
    timestamp: string;
  }>;
  recent_inspections: Array<{
    id: number;
    asset_id: number;
    image_filename: string;
    predicted_class: string;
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

const CAPABILITIES = [
  {
    to: "/monitoring",
    tag: "TELEMETRY",
    title: "Live Monitoring",
    desc: "High-precision triaxial acceleration waveforms, vector magnitude, and thermal tracking with strict hardware state honesty.",
    visual: (
      <svg viewBox="0 0 200 56" className="w-full h-14">
        <path d="M4 28 Q 22 6, 40 28 T 76 28 T 112 28 T 148 28 T 196 28" fill="none" stroke="#00E5B0" strokeWidth="1.8" />
        <path d="M4 30 Q 25 46, 46 30 T 88 30 T 130 30 T 196 30" fill="none" stroke="#444444" strokeWidth="1.2" />
      </svg>
    ),
  },
  {
    to: "/analytics",
    tag: "DSP ENGINE",
    title: "Signal Intelligence",
    desc: "Coherent-gain-normalized FFT, Welch PSD, 13 time-domain metrics, velocity RMS integration, and Nyquist-bounded harmonics.",
    visual: (
      <svg viewBox="0 0 200 56" className="w-full h-14">
        {[12, 18, 44, 16, 26, 10, 34, 14, 20, 9, 15, 8].map((h, i) => (
          <rect key={i} x={10 + i * 15} y={50 - h} width="8" height={h} rx="2" fill={i === 2 ? "#00E5B0" : "#242424"} />
        ))}
      </svg>
    ),
  },
  {
    to: "/vision",
    tag: "SURFACE QC",
    title: "Vision Inspection",
    desc: "Laplacian sharpness, exposure & glare validation with experimental HSV/texture corrosion screening and honest model status.",
    visual: (
      <svg viewBox="0 0 200 56" className="w-full h-14">
        <rect x="64" y="6" width="72" height="44" rx="6" fill="none" stroke="#242424" strokeWidth="1.4" />
        <path d="M74 16h12M74 16v12M126 16h-12M126 16v12M74 40h12M74 40v-12M126 40h-12M126 40v-12" stroke="#00E5B0" strokeWidth="1.6" />
        <circle cx="100" cy="28" r="6" fill="none" stroke="#F5F5F5" strokeWidth="1.2" />
      </svg>
    ),
  },
  {
    to: "/maintenance",
    tag: "RELIABILITY",
    title: "Predictive Maintenance",
    desc: "Multimodal health fusion, critical safety overrides, maintenance work-order scheduling, and conservative RUL trend estimation.",
    visual: (
      <svg viewBox="0 0 200 56" className="w-full h-14">
        <path d="M10 14 L60 16 L110 24 L155 38 L190 46" fill="none" stroke="#FFB547" strokeWidth="1.8" />
        <line x1="10" y1="42" x2="190" y2="42" stroke="#FF4545" strokeDasharray="4 4" strokeWidth="1" />
      </svg>
    ),
  },
  {
    to: "/simulation",
    tag: "SYNTHESIS",
    title: "Simulation Lab",
    desc: "Deterministic 14-scenario physical waveform generator to test tool wear, imbalance, bearing impacts, and sensor faults.",
    visual: (
      <svg viewBox="0 0 200 56" className="w-full h-14">
        <circle cx="100" cy="28" r="18" fill="none" stroke="#242424" strokeWidth="1.4" />
        <circle cx="100" cy="28" r="10" fill="none" stroke="#00E5B0" strokeDasharray="6 4" strokeWidth="1.6" />
        <circle cx="100" cy="28" r="2.5" fill="#00E5B0" />
      </svg>
    ),
  },
  {
    to: "/assistant",
    tag: "ASSISTANT",
    title: "VERTEX Intelligence",
    desc: "Read-only maintenance reasoning grounded in database telemetry with local Ollama (qwen3:4b) and deterministic fallback.",
    visual: (
      <svg viewBox="0 0 200 56" className="w-full h-14">
        <rect x="16" y="10" width="168" height="36" rx="8" fill="#080808" stroke="#242424" />
        <line x1="28" y1="22" x2="96" y2="22" stroke="#00E5B0" strokeWidth="2" />
        <line x1="28" y1="33" x2="148" y2="33" stroke="#363636" strokeWidth="2" />
      </svg>
    ),
  },
];

export function HomePage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { operatingMode, setOperatingMode, setSelectedAssetId } = useAppStore();
  const backend = useBackendStatus();
  const [demoErr, setDemoErr] = useState<string | null>(null);

  const { data: assets = [] } = useQuery({
    queryKey: ["assets"],
    queryFn: () => apiFetch<Asset[]>("/assets"),
    enabled: backend.isOnline,
  });

  const { data: summary } = useQuery({
    queryKey: ["dashboard-summary", operatingMode],
    queryFn: () => apiFetch<DashboardSummary>(`/dashboard/summary?data_source=${operatingMode}`),
    enabled: backend.isOnline,
    refetchInterval: 6000,
  });

  const createDemoMut = useMutation({
    mutationFn: () => apiFetch<Asset>("/assets/demo", { method: "POST" }),
    onSuccess: (created) => {
      setDemoErr(null);
      setSelectedAssetId(created.id);
      setOperatingMode("simulation");
      qc.invalidateQueries({ queryKey: ["assets"] });
      qc.invalidateQueries({ queryKey: ["dashboard-summary"] });
    },
    onError: (e: Error) => setDemoErr(e.message),
  });

  const readiness = backend.readiness;

  return (
    <div className="space-y-14">
      {/* Section B: Hero */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center pt-2">
        <div className="lg:col-span-6 space-y-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#111111] border border-[#242424] font-mono text-[11px] uppercase tracking-[0.14em] text-[#00E5B0]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#00E5B0]" />
            Industrial Intelligence Platform
          </div>

          <div className="space-y-3">
            <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-[#F5F5F5] leading-[1.06]">
              See beyond the surface.
            </h1>
            <p className="font-display text-xl sm:text-2xl text-[#A3A3A3] font-medium">
              Understand your machines before they fail.
            </p>
          </div>

          <p className="text-sm sm:text-base text-[#888888] max-w-xl leading-relaxed">
            Real-time condition monitoring, intelligent diagnostics and predictive maintenance in one unified platform.
            Strict telemetry provenance separates live hardware, deterministic simulation, and dataset replay.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              to="/monitoring"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#00E5B0] hover:bg-[#00cca0] text-black text-sm font-semibold transition-colors"
            >
              <span>Start Monitoring</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <button
              type="button"
              onClick={() => {
                setOperatingMode("simulation");
                navigate("/simulation");
              }}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#111111] hover:bg-[#161616] border border-[#242424] hover:border-[#363636] text-[#F5F5F5] text-sm font-medium transition-colors"
            >
              <Play className="w-4 h-4 text-[#00E5B0]" />
              <span>Explore Simulation</span>
            </button>
          </div>
        </div>

        <div className="lg:col-span-6">
          <HeroSignalField />
        </div>
      </section>

      {/* Section C: System Status Strip */}
      <section aria-label="System Status" className="bg-[#080808] border border-[#242424] rounded-2xl p-4">
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4 text-xs">
          <div className="space-y-1">
            <div className="font-mono text-[10px] uppercase tracking-wider text-[#666666]">Backend API</div>
            <StatusPill status={backend.isOnline ? "online" : "offline"} label={backend.isOnline ? "Connected" : "Offline"} />
          </div>
          <div className="space-y-1">
            <div className="font-mono text-[10px] uppercase tracking-wider text-[#666666]">Acquisition Mode</div>
            <div className="font-mono text-sm font-semibold text-[#F5F5F5] uppercase">{operatingMode}</div>
          </div>
          <div className="space-y-1">
            <div className="font-mono text-[10px] uppercase tracking-wider text-[#666666]">Connected Sensors</div>
            <div className="font-mono text-sm font-semibold text-[#F5F5F5] tabular-nums">
              {readiness ? `${readiness.details.connected_sensors ?? 0} / ${readiness.details.total_sensors ?? 0}` : "—"}
            </div>
          </div>
          <div className="space-y-1">
            <div className="font-mono text-[10px] uppercase tracking-wider text-[#666666]">Active ML Models</div>
            <div className="font-mono text-sm font-semibold text-[#F5F5F5] tabular-nums">
              {readiness ? `${readiness.models_loaded} verified` : "Unavailable"}
            </div>
          </div>
          <div className="space-y-1">
            <div className="font-mono text-[10px] uppercase tracking-wider text-[#666666]">Database</div>
            <StatusPill status={readiness?.database ? "ok" : "unavailable"} label={readiness?.database ? "Ready" : "Unavailable"} />
          </div>
        </div>
      </section>

      {/* Section D: Explore Capabilities Bento */}
      <section className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#00E5B0]">Capabilities</div>
            <h2 className="font-display text-2xl font-bold text-[#F5F5F5] mt-1">Engineered for diagnostic clarity</h2>
          </div>
          <span className="text-xs text-[#737373]">Press Ctrl+K anywhere to jump across workspaces</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {CAPABILITIES.map((cap) => (
            <Link
              key={cap.to}
              to={cap.to}
              className="group bg-[#111111] border border-[#242424] hover:border-[#00E5B0]/50 rounded-2xl p-5 flex flex-col justify-between gap-4 transition-colors"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] uppercase tracking-widest text-[#737373]">{cap.tag}</span>
                  <ArrowRight className="w-4 h-4 text-[#666666] group-hover:text-[#00E5B0] group-hover:translate-x-0.5 transition-all" />
                </div>
                <div className="bg-[#080808] border border-[#242424] rounded-xl p-2">{cap.visual}</div>
                <h3 className="font-display text-base font-semibold text-[#F5F5F5]">{cap.title}</h3>
                <p className="text-xs text-[#888888] leading-relaxed">{cap.desc}</p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Section E: Machine Intelligence OR Clean Onboarding */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#00E5B0]">Fleet &amp; Onboarding</div>
            <h2 className="font-display text-2xl font-bold text-[#F5F5F5] mt-1">
              {assets.length === 0 ? "Initialize your monitoring workspace" : "Machine Intelligence"}
            </h2>
          </div>
          {assets.length > 0 && (
            <Link to="/assets" className="text-xs text-[#00E5B0] hover:underline inline-flex items-center gap-1">
              Manage fleet <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          )}
        </div>

        {demoErr && <ErrorBanner message={demoErr} />}

        {assets.length === 0 ? (
          <div className="bg-[#111111] border border-[#242424] rounded-2xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1 max-w-xl">
                <h3 className="font-display text-base font-semibold text-[#F5F5F5]">No machines registered yet</h3>
                <p className="text-xs text-[#888888]">
                  Start by registering real industrial equipment, connecting serial/MQTT sensors, importing a CSV run, or creating an explicitly labeled simulated demonstration asset.
                </p>
              </div>
              <button
                type="button"
                disabled={!backend.isOnline || createDemoMut.isPending}
                onClick={() => createDemoMut.mutate()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#00E5B0] hover:bg-[#00cca0] text-black text-xs font-semibold disabled:opacity-50"
              >
                <FlaskConical className="w-4 h-4" />
                {createDemoMut.isPending ? "Creating..." : "Create Simulated Demo Asset"}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <Link to="/assets?new=1" className="p-4 rounded-xl bg-[#080808] border border-[#242424] hover:border-[#363636] space-y-1.5">
                <Boxes className="w-4 h-4 text-[#00E5B0]" />
                <div className="font-semibold text-[#F5F5F5]">Register your first machine</div>
                <div className="text-[#737373]">Define nominal RPM, thermal limits, and vibration thresholds.</div>
              </Link>
              <Link to="/simulation" className="p-4 rounded-xl bg-[#080808] border border-[#242424] hover:border-[#363636] space-y-1.5">
                <FlaskConical className="w-4 h-4 text-[#00E5B0]" />
                <div className="font-semibold text-[#F5F5F5]">Explore simulation</div>
                <div className="text-[#737373]">Synthesize bearing faults, imbalance, or tool wear safely offline.</div>
              </Link>
              <Link to="/replay" className="p-4 rounded-xl bg-[#080808] border border-[#242424] hover:border-[#363636] space-y-1.5">
                <Database className="w-4 h-4 text-[#00E5B0]" />
                <div className="font-semibold text-[#F5F5F5]">Import a dataset</div>
                <div className="text-[#737373]">Upload CSV recordings, map axes, and replay historical runs.</div>
              </Link>
              <Link to="/assets" className="p-4 rounded-xl bg-[#080808] border border-[#242424] hover:border-[#363636] space-y-1.5">
                <Radio className="w-4 h-4 text-[#00E5B0]" />
                <div className="font-semibold text-[#F5F5F5]">Connect hardware</div>
                <div className="text-[#737373]">Configure Serial (ADXL345/ESP32) or MQTT gateways.</div>
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {assets.slice(0, 6).map((a) => {
              const latest = summary?.latest_health_assessments.find((h) => h.asset_id === a.id);
              return (
                <Link
                  key={a.id}
                  to={`/assets/${a.id}`}
                  onClick={() => setSelectedAssetId(a.id)}
                  className="bg-[#111111] border border-[#242424] hover:border-[#363636] rounded-2xl p-5 space-y-3 transition-colors"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-mono text-xs text-[#00E5B0]">{a.asset_code}</div>
                      <div className="font-display text-base font-semibold text-[#F5F5F5] mt-0.5">{a.name}</div>
                    </div>
                    <StatusPill status={latest?.condition_category || a.status || "idle"} />
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#242424] text-xs">
                    <div>
                      <div className="text-[#737373]">Nominal Speed</div>
                      <div className="font-mono text-[#F5F5F5]">{a.nominal_rpm} RPM</div>
                    </div>
                    <div>
                      <div className="text-[#737373]">Health Index</div>
                      <div className="font-mono text-[#F5F5F5]">
                        {latest?.overall_score != null ? `${latest.overall_score.toFixed(1)} / 100` : "No assessment"}
                      </div>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {/* Section F: Recent Activity */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionCard
          title="Recent Alerts &amp; Incidents"
          subtitle={`Filtered by source: ${operatingMode}`}
          right={<Link to="/alerts" className="text-xs text-[#00E5B0] hover:underline">Open Queue</Link>}
        >
          {!summary || summary.critical_alert_items.length === 0 ? (
            <div className="text-xs text-[#737373] py-4">No active critical alerts recorded for '{operatingMode}'.</div>
          ) : (
            <div className="space-y-2">
              {summary.critical_alert_items.map((al) => (
                <div key={al.id} className="p-3 rounded-xl bg-[#080808] border border-[#FF4545]/30 text-xs flex items-start gap-2.5">
                  <ShieldAlert className="w-4 h-4 text-[#FF4545] shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold text-[#F5F5F5]">{al.title}</div>
                    <div className="text-[#888888] mt-0.5">{al.message}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </SectionCard>

        <SectionCard
          title="Recent Inspections &amp; Active Sessions"
          subtitle="Persisted vision inspections and live/simulated streams"
          right={<Link to="/vision" className="text-xs text-[#00E5B0] hover:underline">Inspect</Link>}
        >
          {!summary || (summary.recent_inspections.length === 0 && summary.active_sessions.length === 0) ? (
            <div className="text-xs text-[#737373] py-4">No recent vision inspections or running acquisition sessions.</div>
          ) : (
            <div className="space-y-2 text-xs">
              {summary.active_sessions.map((s) => (
                <div key={s.session_uid} className="p-2.5 rounded-xl bg-[#080808] border border-[#00E5B0]/30 flex items-center justify-between">
                  <span className="font-mono text-[#F5F5F5]">{s.session_uid} (Asset #{s.asset_id})</span>
                  <StatusPill status={s.data_source} />
                </div>
              ))}
              {summary.recent_inspections.slice(0, 4).map((insp) => (
                <div key={insp.id} className="p-2.5 rounded-xl bg-[#080808] border border-[#242424] flex items-center justify-between">
                  <span className="truncate text-[#F5F5F5] max-w-[200px]">{insp.image_filename}</span>
                  <StatusPill status={insp.predicted_class} />
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      </section>
    </div>
  );
}
