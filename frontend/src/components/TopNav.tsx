import React, { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  Bell,
  BookOpen,
  Bot,
  Boxes,
  ChevronDown,
  Command,
  Cpu,
  Database,
  Eye,
  FileBarChart2,
  FlaskConical,
  Menu,
  Radio,
  Settings,
  Thermometer,
  Waves,
  Wrench,
  X,
} from "lucide-react";
import { VertexLogo } from "./VertexLogo";
import type { AlertItem, Asset, OperatingMode } from "../types";
import { useAppStore } from "../stores/useAppStore";

interface NavGroup {
  label: string;
  items: Array<{ to: string; label: string; desc: string; icon: React.ReactNode }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: "Monitor",
    items: [
      { to: "/studio/monitoring", label: "Live Monitoring", desc: "Real-time triaxial waveforms & telemetry", icon: <Activity className="w-4 h-4 text-[#00E5B0]" /> },
      { to: "/studio/analytics", label: "Signal Analytics", desc: "FFT spectrum, PSD & harmonic analysis", icon: <Waves className="w-4 h-4 text-[#00E5B0]" /> },
      { to: "/studio/thermal", label: "Thermal Analysis", desc: "Machine thresholds & rate of change", icon: <Thermometer className="w-4 h-4 text-[#00E5B0]" /> },
      { to: "/studio/assets", label: "Assets", desc: "Fleet directory, sensors & configuration", icon: <Boxes className="w-4 h-4 text-[#00E5B0]" /> },
    ],
  },
  {
    label: "Inspect",
    items: [
      { to: "/studio/vision", label: "Vision Inspection", desc: "Surface quality & corrosion screening", icon: <Eye className="w-4 h-4 text-[#00E5B0]" /> },
      { to: "/studio/vision#history", label: "Inspection History", desc: "Recorded visual inspection logs", icon: <Eye className="w-4 h-4 text-[#888888]" /> },
    ],
  },
  {
    label: "Intelligence",
    items: [
      { to: "/studio/maintenance", label: "Predictive Maintenance", desc: "Health history, RUL & work orders", icon: <Wrench className="w-4 h-4 text-[#00E5B0]" /> },
      { to: "/studio/assistant", label: "AI Assistant", desc: "VERTEX Intelligence grounded Q&A", icon: <Bot className="w-4 h-4 text-[#00E5B0]" /> },
      { to: "/studio/models", label: "Model Management", desc: "Registry, metrics & background training", icon: <Cpu className="w-4 h-4 text-[#00E5B0]" /> },
      { to: "/studio/alerts", label: "Alerts", desc: "Deduplicated incident queue & ack", icon: <AlertTriangle className="w-4 h-4 text-[#FFB547]" /> },
    ],
  },
  {
    label: "Simulate",
    items: [
      { to: "/studio/simulation", label: "Simulation Lab", desc: "Physical fault synthesis & live ML", icon: <FlaskConical className="w-4 h-4 text-[#00E5B0]" /> },
      { to: "/studio/digital-twin", label:"Machine view",desc:"Inspect the motor template",icon:<Boxes size={16}/> },
      { to: "/studio/replay", label: "Dataset & Replay", desc: "CSV upload, mapping & playback", icon: <Database className="w-4 h-4 text-[#00E5B0]" /> },
      { to: "/studio/reports", label: "Reports", desc: "Export CSV & PDF diagnostics", icon: <FileBarChart2 className="w-4 h-4 text-[#00E5B0]" /> },
      { to: "/studio/docs", label: "Documentation", desc: "Architecture, DSP, ML & API reference", icon: <BookOpen className="w-4 h-4 text-[#00E5B0]" /> },
    ],
  },
];

export function TopNav({
  isOnline,
  isChecking,
  onRetryBackend,
  onOpenPalette,
  assets,
  openAlerts,
}: {
  isOnline: boolean;
  isChecking: boolean;
  onRetryBackend: () => void;
  onOpenPalette: () => void;
  assets: Asset[];
  openAlerts: AlertItem[];
}) {
  const { selectedAssetId, setSelectedAssetId, operatingMode, setOperatingMode } = useAppStore();
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  const [notifOpen, setNotifOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const navRef = useRef<HTMLDivElement | null>(null);
  const location = useLocation();

  useEffect(() => {
    setOpenDropdown(null);
    setMobileOpen(false);
    setNotifOpen(false);
  }, [location.pathname, location.hash]);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpenDropdown(null);
        setNotifOpen(false);
      }
    };
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, []);

  const activeAssetId = selectedAssetId ?? assets[0]?.id ?? "";

  return (
    <header ref={navRef} className="studioNav glass sticky top-2 z-40 border-b border-[#242424] bg-black/85 backdrop-blur-md">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        {/* Left: Logo */}
        <div className="flex items-center gap-4">
          <Link to="/" aria-label="VERTEX Home" className="focus:outline-none">
            <VertexLogo />
          </Link>
        </div>

        {/* Center: Primary Navigation */}
        <nav className="hidden xl:flex items-center gap-1" aria-label="Primary Navigation">
          <NavLink
            to="/studio"
            end
            className={({ isActive }) =>
              `px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                isActive ? "text-[#F5F5F5] bg-[#161616]" : "text-[#888888] hover:text-[#F5F5F5]"
              }`
            }
          >
            Overview
          </NavLink>

          {NAV_GROUPS.map((group) => {
            const isOpen = openDropdown === group.label;
            const isGroupActive = group.items.some((it) => location.pathname === it.to.split("#")[0]);
            return (
              <div key={group.label} className="relative">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenDropdown(isOpen ? null : group.label)}
                  className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                    isGroupActive || isOpen ? "text-[#F5F5F5] bg-[#161616]" : "text-[#888888] hover:text-[#F5F5F5]"
                  }`}
                >
                  <span>{group.label}</span>
                  <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isOpen ? "rotate-180" : ""}`} />
                </button>

                {isOpen && (
                  <div className="absolute left-0 mt-2 w-72 bg-[#111111] border border-[#242424] rounded-xl p-2 shadow-2xl">
                    {group.items.map((it) => (
                      <Link
                        key={it.to}
                        to={it.to}
                        className="flex items-start gap-3 p-2.5 rounded-lg hover:bg-[#161616] transition-colors"
                      >
                        <div className="mt-0.5 shrink-0">{it.icon}</div>
                        <div>
                          <div className="text-xs font-medium text-[#F5F5F5]">{it.label}</div>
                          <div className="text-[11px] text-[#737373] mt-0.5">{it.desc}</div>
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        {/* Right: Controls, Status, Command Palette, Notifications, Settings */}
        <div className="flex items-center gap-2">
          {/* Compact Asset & Mode context selectors on desktop */}
          <select
            aria-label="Select Asset"
            value={activeAssetId}
            onChange={(e) => setSelectedAssetId(e.target.value ? Number(e.target.value) : null)}
            className="hidden xl:block max-w-[130px] truncate bg-[#111111] border border-[#242424] rounded-lg px-2.5 py-1.5 text-xs text-[#F5F5F5] focus:outline-none focus:border-[#00E5B0]"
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

          <select
            aria-label="Operating Mode"
            value={operatingMode}
            onChange={(e) => setOperatingMode(e.target.value as OperatingMode)}
            className="hidden sm:block bg-[#111111] border border-[#242424] rounded-lg px-2.5 py-1.5 text-xs text-[#F5F5F5] focus:outline-none focus:border-[#00E5B0]"
          >
            <option value="live">Live</option>
            <option value="simulation">Simulation</option>
            <option value="replay">Replay</option>
          </select>

          {/* Backend Status */}
          <button
            type="button"
            onClick={onRetryBackend}
            title={isOnline ? "Backend online (click to re-check)" : "Backend offline (click to retry)"}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
              isOnline
                ? "bg-[#111111] border-[#242424] text-[#F5F5F5] hover:border-[#363636]"
                : "bg-[#FF4545]/10 border-[#FF4545]/40 text-[#FF4545] hover:bg-[#FF4545]/20"
            }`}
          >
            <Radio className={`w-3.5 h-3.5 ${isOnline ? "text-[#22C55E]" : "text-[#FF4545]"} ${isChecking ? "animate-pulse" : ""}`} />
            <span className="hidden md:inline">{isOnline ? "API Online" : "API Offline"}</span>
          </button>

          {/* Ctrl+K Command Palette */}
          <button
            type="button"
            onClick={onOpenPalette}
            aria-label="Open Command Palette"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#111111] border border-[#242424] hover:border-[#363636] text-xs text-[#A3A3A3] hover:text-[#F5F5F5]"
          >
            <Command className="w-3.5 h-3.5" />
            <kbd className="hidden md:inline font-mono text-[10px] text-[#737373]">Ctrl K</kbd>
          </button>

          {/* Notifications */}
          <div className="relative">
            <button
              type="button"
              aria-label="Notifications"
              onClick={() => setNotifOpen(!notifOpen)}
              className="relative p-2 rounded-lg bg-[#111111] border border-[#242424] hover:border-[#363636] text-[#A3A3A3] hover:text-[#F5F5F5]"
            >
              <Bell className="w-4 h-4" />
              {openAlerts.length > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#FF4545] text-[10px] font-bold text-white flex items-center justify-center">
                  {openAlerts.length}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 mt-2 w-80 bg-[#111111] border border-[#242424] rounded-xl p-3 shadow-2xl">
                <div className="flex items-center justify-between pb-2 border-b border-[#242424]">
                  <span className="text-xs font-semibold text-[#F5F5F5]">Open Alerts ({openAlerts.length})</span>
                  <Link to="/studio/alerts" className="text-xs text-[#00E5B0] hover:underline">
                    View all
                  </Link>
                </div>
                <div className="mt-2 max-h-64 overflow-y-auto space-y-2">
                  {openAlerts.length === 0 ? (
                    <div className="text-xs text-[#737373] py-4 text-center">No active open alerts.</div>
                  ) : (
                    openAlerts.map((al) => (
                      <div key={al.id} className="p-2.5 rounded-lg bg-[#080808] border border-[#242424] text-xs">
                        <div className="flex justify-between font-medium">
                          <span className={al.severity === "critical" ? "text-[#FF4545]" : "text-[#FFB547]"}>{al.title}</span>
                          <span className="font-mono text-[#666666]">x{al.occurrence_count}</span>
                        </div>
                        <div className="text-[#888888] mt-0.5">{al.message}</div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Settings */}
          <Link
            to="/studio/settings"
            aria-label="Settings"
            className="p-2 rounded-lg bg-[#111111] border border-[#242424] hover:border-[#363636] text-[#A3A3A3] hover:text-[#F5F5F5]"
          >
            <Settings className="w-4 h-4" />
          </Link>

          {/* Mobile Menu Button */}
          <button
            type="button"
            aria-label="Open menu"
            onClick={() => setMobileOpen(!mobileOpen)}
            className="xl:hidden p-2 rounded-lg bg-[#111111] border border-[#242424] text-[#F5F5F5]"
          >
            {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="xl:hidden border-t border-[#242424] bg-[#080808] px-4 py-4 space-y-4 max-h-[80vh] overflow-y-auto">
          <div className="grid grid-cols-2 gap-2">
            <select
              aria-label="Mobile Select Asset"
              value={activeAssetId}
              onChange={(e) => setSelectedAssetId(e.target.value ? Number(e.target.value) : null)}
              className="bg-[#111111] border border-[#242424] rounded-lg px-2.5 py-2 text-xs text-[#F5F5F5]"
            >
              {assets.length === 0 ? (
                <option value="">No Assets</option>
              ) : (
                assets.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.asset_code}
                  </option>
                ))
              )}
            </select>
            <select
              aria-label="Mobile Operating Mode"
              value={operatingMode}
              onChange={(e) => setOperatingMode(e.target.value as OperatingMode)}
              className="bg-[#111111] border border-[#242424] rounded-lg px-2.5 py-2 text-xs text-[#F5F5F5]"
            >
              <option value="live">Live Mode</option>
              <option value="simulation">Simulation</option>
              <option value="replay">Replay</option>
            </select>
          </div>

          <Link to="/studio" className="block px-3 py-2 rounded-lg bg-[#111111] border border-[#242424] text-xs font-medium text-[#F5F5F5]">
            Overview
          </Link>

          {NAV_GROUPS.map((g) => (
            <div key={g.label} className="space-y-1.5">
              <div className="font-mono text-[10px] uppercase tracking-widest text-[#737373] px-1">{g.label}</div>
              <div className="grid grid-cols-1 gap-1">
                {g.items.map((it) => (
                  <Link
                    key={it.to}
                    to={it.to}
                    className="flex items-center gap-2.5 px-3 py-2 rounded-lg bg-[#111111] border border-[#242424] text-xs text-[#F5F5F5]"
                  >
                    {it.icon}
                    <span>{it.label}</span>
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </header>
  );
}
