import React, { useState } from "react";
import { NavLink, Outlet } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  AlertTriangle,
  Bell,
  Bot,
  Boxes,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Database,
  Eye,
  FileBarChart2,
  FlaskConical,
  LayoutDashboard,
  Menu,
  Moon,
  Radio,
  Settings,
  Sun,
  Thermometer,
  Waves,
  Wrench,
} from "lucide-react";
import { apiFetch } from "../api/client";
import { useAppStore } from "../stores/useAppStore";
import type { AlertItem, Asset, OperatingMode } from "../types";

const NAV_ITEMS = [
  { to: "/", label: "Command Centre", icon: LayoutDashboard },
  { to: "/assets", label: "Asset Management", icon: Boxes },
  { to: "/monitoring", label: "Live Monitoring", icon: Activity },
  { to: "/analytics", label: "Signal Analytics", icon: Waves },
  { to: "/vision", label: "Vision Inspection", icon: Eye },
  { to: "/thermal", label: "Thermal Analysis", icon: Thermometer },
  { to: "/maintenance", label: "Predictive Maintenance", icon: Wrench },
  { to: "/simulation", label: "Simulation Lab", icon: FlaskConical },
  { to: "/replay", label: "Dataset & Replay", icon: Database },
  { to: "/models", label: "Model Management", icon: Cpu },
  { to: "/alerts", label: "Alerts", icon: AlertTriangle },
  { to: "/reports", label: "Reports", icon: FileBarChart2 },
  { to: "/assistant", label: "VERTEX Intelligence", icon: Bot },
  { to: "/settings", label: "Settings", icon: Settings },
];

export function AppLayout() {
  const {
    selectedAssetId,
    setSelectedAssetId,
    operatingMode,
    setOperatingMode,
    theme,
    toggleTheme,
    sidebarCollapsed,
    setSidebarCollapsed,
  } = useAppStore();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const { data: ready } = useQuery({
    queryKey: ["ready"],
    queryFn: () => apiFetch<{ ready: boolean; database: boolean; models_loaded: number; ollama_available: boolean }>("/ready"),
    refetchInterval: 10000,
  });

  const { data: assets = [] } = useQuery({
    queryKey: ["assets"],
    queryFn: () => apiFetch<Asset[]>("/assets"),
    refetchInterval: 15000,
  });

  React.useEffect(() => {
    if (assets.length > 0 && selectedAssetId === null) {
      setSelectedAssetId(assets[0].id);
    }
  }, [assets, selectedAssetId, setSelectedAssetId]);

  const { data: openAlerts = [] } = useQuery({
    queryKey: ["open-alerts-topbar"],
    queryFn: () => apiFetch<AlertItem[]>("/alerts?status=open&limit=10"),
    refetchInterval: 6000,
  });

  const activeAssetId = selectedAssetId ?? assets[0]?.id ?? null;

  return (
    <div className="min-h-screen flex bg-vertex-bg text-slate-100">
      {/* Sidebar */}
      <aside
        className={`${
          sidebarCollapsed ? "w-16" : "w-64"
        } hidden md:flex flex-col border-r border-vertex-border bg-vertex-surface transition-all duration-200 shrink-0`}
      >
        <div className="h-14 px-3 flex items-center justify-between border-b border-vertex-border">
          {!sidebarCollapsed && (
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-cyan-500/20 border border-cyan-500/50 flex items-center justify-center text-cyan-400 font-bold text-sm">
                V
              </div>
              <div>
                <div className="text-sm font-bold tracking-wide text-slate-100">VERTEX 2.0</div>
                <div className="text-[10px] text-slate-400">Industrial Condition AI</div>
              </div>
            </div>
          )}
          <button
            type="button"
            aria-label="Toggle sidebar"
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800"
          >
            {sidebarCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto py-3 px-2 space-y-1">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/"}
              className={({ isActive }) =>
                `flex items-center gap-3 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors ${
                  isActive
                    ? "bg-cyan-500/15 text-cyan-300 border border-cyan-500/30"
                    : "text-slate-400 hover:text-slate-100 hover:bg-slate-800/70"
                }`
              }
              title={label}
            >
              <Icon className="w-4 h-4 shrink-0" />
              {!sidebarCollapsed && <span className="truncate">{label}</span>}
            </NavLink>
          ))}
        </nav>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 md:hidden" onClick={() => setMobileMenuOpen(false)}>
          <div className="w-64 h-full bg-vertex-surface border-r border-vertex-border p-3 overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="text-sm font-bold text-cyan-400 mb-3 px-2">VERTEX 2.0</div>
            <nav className="space-y-1">
              {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={to === "/"}
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium ${
                      isActive ? "bg-cyan-500/15 text-cyan-300" : "text-slate-300 hover:bg-slate-800"
                    }`
                  }
                >
                  <Icon className="w-4 h-4" />
                  <span>{label}</span>
                </NavLink>
              ))}
            </nav>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="h-14 border-b border-vertex-border bg-vertex-surface/90 backdrop-blur px-2.5 sm:px-4 flex items-center justify-between gap-2 sm:gap-3 sticky top-0 z-30">
          <div className="flex items-center gap-1.5 sm:gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open menu"
              onClick={() => setMobileMenuOpen(true)}
              className="md:hidden p-1.5 rounded-lg text-slate-300 hover:bg-slate-800"
            >
              <Menu className="w-5 h-5" />
            </button>

            <label className="flex items-center gap-2 text-xs text-slate-400 min-w-0">
              <span className="hidden sm:inline">Asset:</span>
              <select
                aria-label="Select Asset"
                value={activeAssetId ?? ""}
                onChange={(e) => setSelectedAssetId(e.target.value ? Number(e.target.value) : null)}
                className="max-w-[120px] sm:max-w-[220px] md:max-w-xs truncate bg-vertex-panel border border-vertex-border rounded-lg px-2 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-cyan-500"
              >
                {assets.length === 0 ? (
                  <option value="">No Assets</option>
                ) : (
                  assets.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.asset_code} — {a.name}
                    </option>
                  ))
                )}
              </select>
            </label>

            <label className="flex items-center gap-2 text-xs text-slate-400 min-w-0">
              <span className="hidden sm:inline">Mode:</span>
              <select
                aria-label="Operating Mode"
                value={operatingMode}
                onChange={(e) => setOperatingMode(e.target.value as OperatingMode)}
                className="max-w-[96px] sm:max-w-none truncate bg-vertex-panel border border-vertex-border rounded-lg px-2 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-cyan-500"
              >
                <option value="live">Live Hardware</option>
                <option value="simulation">Simulation</option>
                <option value="replay">Dataset Replay</option>
              </select>
            </label>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs border border-vertex-border bg-vertex-panel">
              <Radio className={`w-3.5 h-3.5 ${ready?.ready ? "text-emerald-400" : "text-red-400"}`} />
              <span className="text-slate-300">{ready?.ready ? "API Connected" : "API Offline"}</span>
            </div>

            <div className="relative">
              <button
                type="button"
                aria-label="Notifications"
                onClick={() => setNotifOpen(!notifOpen)}
                className="relative p-2 rounded-lg border border-vertex-border bg-vertex-panel text-slate-300 hover:text-white"
              >
                <Bell className="w-4 h-4" />
                {openAlerts.length > 0 && (
                  <span className="absolute -top-1 -right-1 px-1.5 py-0.2 rounded-full bg-red-600 text-[10px] font-bold text-white">
                    {openAlerts.length}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-vertex-panel border border-vertex-border rounded-xl shadow-2xl p-3 z-50">
                  <div className="flex items-center justify-between pb-2 border-b border-vertex-border">
                    <span className="text-xs font-semibold text-slate-200">Open Alerts ({openAlerts.length})</span>
                    <button type="button" onClick={() => setNotifOpen(false)} className="text-xs text-cyan-400">
                      Close
                    </button>
                  </div>
                  <div className="mt-2 max-h-64 overflow-y-auto space-y-2">
                    {openAlerts.length === 0 ? (
                      <div className="text-xs text-slate-400 py-4 text-center">No open alerts</div>
                    ) : (
                      openAlerts.map((al) => (
                        <div key={al.id} className="p-2 rounded-lg bg-vertex-surface border border-vertex-border text-xs">
                          <div className="flex justify-between font-medium">
                            <span className={al.severity === "critical" ? "text-red-400" : "text-amber-400"}>{al.title}</span>
                            <span className="text-slate-500">x{al.occurrence_count}</span>
                          </div>
                          <div className="text-slate-400 mt-0.5">{al.message}</div>
                          <div className="text-[10px] text-slate-500 mt-1">Source: {al.data_source}</div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              aria-label="Toggle theme"
              onClick={toggleTheme}
              className="p-2 rounded-lg border border-vertex-border bg-vertex-panel text-slate-300 hover:text-white"
            >
              {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {/* Operating Mode Provenance Banner */}
        {operatingMode === "simulation" && (
          <div className="bg-amber-500/10 border-b border-amber-500/30 px-4 py-1.5 text-xs text-amber-300 flex items-center justify-between">
            <span>
              <strong>SIMULATION MODE ACTIVE</strong> — Telemetry &amp; alerts in this mode are generated from synthetic signals and isolated from live hardware records.
            </span>
          </div>
        )}
        {operatingMode === "replay" && (
          <div className="bg-cyan-500/10 border-b border-cyan-500/30 px-4 py-1.5 text-xs text-cyan-300">
            <strong>DATASET REPLAY MODE</strong> — Displaying historical CSV replay data with preserved provenance.
          </div>
        )}

        <main className="flex-1 p-4 md:p-6 max-w-[1600px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
