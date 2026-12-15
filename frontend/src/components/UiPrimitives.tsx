import React from "react";
import { AlertTriangle, CheckCircle2, Info, Loader2, ShieldAlert, XCircle } from "lucide-react";

export function StatusBadge({ status, label }: { status: string; label?: string }) {
  const s = (status || "unknown").toLowerCase();
  let cls = "bg-slate-700/60 text-slate-300 border-slate-600";
  let Icon = Info;

  if (["healthy", "ok", "connected", "active", "completed", "normal", "resolved"].includes(s)) {
    cls = "bg-emerald-500/15 text-emerald-400 border-emerald-500/40";
    Icon = CheckCircle2;
  } else if (["moderate", "moderate wear", "warning", "elevated", "simulated", "acknowledged", "scheduled", "experimental", "paused"].includes(s)) {
    cls = "bg-amber-500/15 text-amber-400 border-amber-500/40";
    Icon = AlertTriangle;
  } else if (["critical", "severe", "worn", "overheating", "high risk", "error", "failed", "critical_alert"].includes(s)) {
    cls = "bg-red-500/15 text-red-400 border-red-500/40";
    Icon = ShieldAlert;
  } else if (["disconnected", "unavailable", "unknown", "archived"].includes(s)) {
    cls = "bg-slate-700/50 text-slate-400 border-slate-600";
    Icon = XCircle;
  }

  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border ${cls}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span>{label || status}</span>
    </span>
  );
}

export function MetricCard({
  title,
  value,
  subtitle,
  icon,
  tone = "default",
}: {
  title: string;
  value: string | number;
  subtitle?: string;
  icon?: React.ReactNode;
  tone?: "default" | "ok" | "warn" | "crit";
}) {
  const borderCls =
    tone === "ok"
      ? "border-emerald-500/30"
      : tone === "warn"
      ? "border-amber-500/30"
      : tone === "crit"
      ? "border-red-500/40"
      : "border-vertex-border";

  return (
    <div className={`bg-vertex-panel border ${borderCls} rounded-xl p-4 shadow-sm`}>
      <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-400">
        <span>{title}</span>
        {icon}
      </div>
      <div className="mt-2 text-2xl font-bold tabular-nums text-slate-100">{value}</div>
      {subtitle && <div className="mt-1 text-xs text-slate-400">{subtitle}</div>}
    </div>
  );
}

export function LoadingSpinner({ label = "Loading..." }: { label?: string }) {
  return (
    <div className="flex items-center gap-2 text-sm text-slate-400 py-6 justify-center">
      <Loader2 className="w-4 h-4 animate-spin text-cyan-400" />
      <span>{label}</span>
    </div>
  );
}

export function EmptyState({ title, description, action }: { title: string; description: string; action?: React.ReactNode }) {
  return (
    <div className="border border-dashed border-vertex-border rounded-xl p-8 text-center bg-vertex-surface/40">
      <h3 className="text-sm font-semibold text-slate-200">{title}</h3>
      <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorBanner({ message }: { message: string }) {
  return (
    <div className="bg-red-500/10 border border-red-500/40 text-red-300 rounded-lg px-4 py-3 text-sm flex items-center gap-2">
      <ShieldAlert className="w-4 h-4 shrink-0 text-red-400" />
      <span>{message}</span>
    </div>
  );
}

export function ConfirmModal({
  open,
  title,
  message,
  confirmLabel = "Confirm",
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <div className="bg-vertex-panel border border-vertex-border rounded-xl max-w-md w-full p-5 shadow-2xl">
        <h3 className="text-base font-semibold text-slate-100">{title}</h3>
        <p className="text-sm text-slate-300 mt-2">{message}</p>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-3.5 py-1.5 text-sm rounded-lg border border-vertex-border text-slate-300 hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="px-3.5 py-1.5 text-sm rounded-lg bg-red-600 hover:bg-red-500 text-white font-medium"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
