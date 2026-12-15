import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  BookOpen,
  Bot,
  Boxes,
  Cpu,
  Database,
  Eye,
  FileBarChart2,
  FlaskConical,
  Home,
  Search,
  Settings,
  Thermometer,
  Waves,
  Wrench,
} from "lucide-react";
import { useAppStore } from "../stores/useAppStore";
import type { Asset } from "../types";

interface CommandItem {
  id: string;
  group: string;
  label: string;
  subtitle: string;
  icon: React.ReactNode;
  action: () => void;
}

export function CommandPalette({
  open,
  onClose,
  assets,
}: {
  open: boolean;
  onClose: () => void;
  assets: Asset[];
}) {
  const navigate = useNavigate();
  const { setSelectedAssetId, setOperatingMode } = useAppStore();
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  const items = useMemo<CommandItem[]>(() => {
    const go = (path: string) => {
      navigate(path);
      onClose();
    };

    const navCommands: CommandItem[] = [
      { id: "nav-home", group: "Navigation", label: "Overview", subtitle: "VERTEX 2.0 platform homepage", icon: <Home className="w-4 h-4" />, action: () => go("/studio") },
      { id: "nav-mon", group: "Monitor", label: "Live Monitoring", subtitle: "Real-time triaxial waveforms & telemetry", icon: <Activity className="w-4 h-4" />, action: () => go("/studio/monitoring") },
      { id: "nav-ana", group: "Monitor", label: "Signal Analytics", subtitle: "FFT spectrum, Welch PSD & harmonics", icon: <Waves className="w-4 h-4" />, action: () => go("/studio/analytics") },
      { id: "nav-thm", group: "Monitor", label: "Thermal Analysis", subtitle: "Temperature limits, rate-of-change & anomalies", icon: <Thermometer className="w-4 h-4" />, action: () => go("/studio/thermal") },
      { id: "nav-ast", group: "Monitor", label: "Asset Management", subtitle: "Register, configure & inspect machines", icon: <Boxes className="w-4 h-4" />, action: () => go("/studio/assets") },
      { id: "nav-vis", group: "Inspect", label: "Vision Inspection", subtitle: "Surface image quality & corrosion screening", icon: <Eye className="w-4 h-4" />, action: () => go("/studio/vision") },
      { id: "nav-mnt", group: "Intelligence", label: "Predictive Maintenance", subtitle: "Health trends, work orders & RUL", icon: <Wrench className="w-4 h-4" />, action: () => go("/studio/maintenance") },
      { id: "nav-ai", group: "Intelligence", label: "VERTEX Intelligence", subtitle: "Grounded read-only AI maintenance assistant", icon: <Bot className="w-4 h-4" />, action: () => go("/studio/assistant") },
      { id: "nav-mdl", group: "Intelligence", label: "Model Management", subtitle: "Registry, confusion matrices & training", icon: <Cpu className="w-4 h-4" />, action: () => go("/studio/models") },
      { id: "nav-alt", group: "Intelligence", label: "Alerts", subtitle: "Incident queue, acknowledgement & resolution", icon: <AlertTriangle className="w-4 h-4" />, action: () => go("/studio/alerts") },
      { id: "nav-sim", group: "Resources", label: "Simulation Lab", subtitle: "Interactive fault synthesis & ML testing", icon: <FlaskConical className="w-4 h-4" />, action: () => go("/studio/simulation") },
      { id: "nav-rpl", group: "Resources", label: "Dataset & Replay", subtitle: "CSV upload, validation & historical playback", icon: <Database className="w-4 h-4" />, action: () => go("/studio/replay") },
      { id: "nav-rep", group: "Resources", label: "Reports", subtitle: "Export PDF and CSV engineering reports", icon: <FileBarChart2 className="w-4 h-4" />, action: () => go("/studio/reports") },
      { id: "nav-doc", group: "Resources", label: "Documentation", subtitle: "Architecture, DSP, ML & API docs", icon: <BookOpen className="w-4 h-4" />, action: () => go("/studio/docs") },
      { id: "nav-set", group: "System", label: "Settings", subtitle: "Units, retention, diagnostics & theme", icon: <Settings className="w-4 h-4" />, action: () => go("/studio/settings") },
    ];

    const quickActions: CommandItem[] = [
      {
        id: "act-sim",
        group: "Actions",
        label: "Open Simulation Lab",
        subtitle: "Switch to Simulation mode and configure scenario",
        icon: <FlaskConical className="w-4 h-4 text-[#00E5B0]" />,
        action: () => {
          setOperatingMode("simulation");
          go("/studio/simulation");
        },
      },
      {
        id: "act-live",
        group: "Actions",
        label: "Switch to Live Hardware Mode",
        subtitle: "Open Live Monitoring workspace",
        icon: <Activity className="w-4 h-4 text-[#00E5B0]" />,
        action: () => {
          setOperatingMode("live");
          go("/studio/monitoring");
        },
      },
    ];

    const assetItems: CommandItem[] = assets.map((a) => ({
      id: `asset-${a.id}`,
      group: "Registered Assets",
      label: `${a.asset_code} — ${a.name}`,
      subtitle: `${a.asset_type} • ${a.nominal_rpm} RPM`,
      icon: <Boxes className="w-4 h-4 text-[#A3A3A3]" />,
      action: () => {
        setSelectedAssetId(a.id);
        go(`/studio/assets/${a.id}`);
      },
    }));

    return [...quickActions, ...assetItems, ...navCommands];
  }, [assets, navigate, onClose, setOperatingMode, setSelectedAssetId]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((it) => it.label.toLowerCase().includes(q) || it.subtitle.toLowerCase().includes(q) || it.group.toLowerCase().includes(q));
  }, [items, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, open]);

  useEffect(() => {
    if (!open) {
      setQuery("");
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveIndex((i) => Math.min(i + 1, Math.max(0, filtered.length - 1)));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveIndex((i) => Math.max(i - 1, 0));
      } else if (e.key === "Enter" && filtered[activeIndex]) {
        e.preventDefault();
        filtered[activeIndex].action();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, filtered, activeIndex, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-start justify-center pt-[12vh] px-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Command Palette"
    >
      <div
        className="w-full max-w-xl bg-[#111111] border border-[#242424] rounded-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-[#242424]">
          <Search className="w-4 h-4 text-[#888888]" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search pages, machines, simulations, alerts..."
            className="flex-1 bg-transparent text-sm text-[#F5F5F5] placeholder-[#666666] focus:outline-none"
          />
          <kbd className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[#161616] border border-[#242424] text-[#888888]">ESC</kbd>
        </div>

        <div className="max-h-[56vh] overflow-y-auto p-2 space-y-1">
          {filtered.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#888888]">No matching commands or assets.</div>
          ) : (
            filtered.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onClick={item.action}
                onMouseEnter={() => setActiveIndex(idx)}
                className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-left transition-colors ${
                  idx === activeIndex ? "bg-[#161616] border border-[#242424]" : "border border-transparent"
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="text-[#A3A3A3] shrink-0">{item.icon}</span>
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-[#F5F5F5] truncate">{item.label}</div>
                    <div className="text-[11px] text-[#737373] truncate">{item.subtitle}</div>
                  </div>
                </div>
                <span className="font-mono text-[10px] uppercase tracking-wider text-[#666666] shrink-0">{item.group}</span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
