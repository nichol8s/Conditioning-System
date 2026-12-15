import React from "react";
import { AlertTriangle, CheckCircle2, Info, Loader2, RefreshCw, ServerCrash, ShieldAlert, WifiOff, XCircle } from "lucide-react";
import type { ApiErrorKind } from "../api/client";

export function StatusPill({ status, label }: { status: string; label?: string }) {
  const s = (status || "unknown").toLowerCase();
  let cls = "bg-[#161616] text-[#A3A3A3] border-[#242424]";
  let Icon = Info;

  if (["healthy", "ok", "connected", "active", "completed", "normal", "resolved", "online"].includes(s)) {
    cls = "bg-[#22C55E]/10 text-[#22C55E] border-[#22C55E]/30";
    Icon = CheckCircle2;
  } else if (["accent", "running", "monitoring_active"].includes(s)) {
    cls = "bg-[#00E5B0]/10 text-[#00E5B0] border-[#00E5B0]/30";
    Icon = CheckCircle2;
  } else if (
    ["moderate", "moderate wear", "warning", "elevated", "simulated", "acknowledged", "scheduled", "experimental", "paused"].includes(s)
  ) {
    cls = "bg-[#FFB547]/10 text-[#FFB547] border-[#FFB547]/30";
    Icon = AlertTriangle;
  } else if (["critical", "severe", "worn", "overheating", "high risk", "error", "failed", "critical_alert", "offline"].includes(s)) {
    cls = "bg-[#FF4545]/10 text-[#FF4545] border-[#FF4545]/30";
    Icon = ShieldAlert;
  } else if (["disconnected", "unavailable", "unknown", "archived"].includes(s)) {
    cls = "bg-[#111111] text-[#888888] border-[#242424]";
    Icon = XCircle;
  }

  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border ${cls}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span>{label || status}</span>
    </span>
  );
}

export function DataReadout({
  title,
  value,
  unit,
  subtitle,
  icon,
  tone = "default",
}: {
  title: string;
  value: string | number;
  unit?: string;
  subtitle?: string;
  icon?: React.ReactNode;
  tone?: "default" | "accent" | "ok" | "warn" | "crit";
}) {
  const borderCls =
    tone === "accent"
      ? "border-[#00E5B0]/30"
      : tone === "ok"
      ? "border-[#22C55E]/30"
      : tone === "warn"
      ? "border-[#FFB547]/30"
      : tone === "crit"
      ? "border-[#FF4545]/40"
      : "border-[#242424]";

  return (
    <div className={`bg-[#111111] border ${borderCls} hover:border-[#363636] transition-colors rounded-xl p-4`}>
      <div className="flex items-center justify-between text-[11px] font-medium uppercase tracking-wider text-[#888888]">
        <span>{title}</span>
        {icon}
      </div>
      <div className="mt-2 flex items-baseline gap-1.5">
        <span className="font-mono text-2xl font-bold tabular-nums text-[#F5F5F5]">{value}</span>
        {unit && <span className="font-mono text-xs text-[#888888]">{unit}</span>}
      </div>
      {subtitle && <div className="mt-1.5 text-xs text-[#888888]">{subtitle}</div>}
    </div>
  );
}

export function SectionCard({
  title,
  subtitle,
  right,
  children,
  className = "",
}: {
  title?: string;
  subtitle?: string;
  right?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`bg-[#111111] border border-[#242424] rounded-xl p-5 ${className}`}>
      {(title || right) && (
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            {title && <h2 className="font-display text-sm font-semibold text-[#F5F5F5]">{title}</h2>}
            {subtitle && <p className="text-xs text-[#888888] mt-0.5">{subtitle}</p>}
          </div>
          {right}
        </div>
      )}
      {children}
    </section>
  );
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 pb-5 border-b border-[#242424]">
      <div>
        {eyebrow && (
          <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#00E5B0] mb-1.5">{eyebrow}</div>
        )}
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F5F5F5]">{title}</h1>
        {description && <p className="text-sm text-[#888888] mt-1 max-w-2xl">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
    </div>
  );
}

export function LoadingState({ label = "Loading..." }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2.5 py-10 text-xs text-[#888888]">
      <Loader2 className="w-4 h-4 animate-spin text-[#00E5B0]" />
      <span>{label}</span>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="border border-dashed border-[#242424] rounded-xl p-8 text-center bg-[#080808]">
      <h3 className="font-display text-sm font-semibold text-[#F5F5F5]">{title}</h3>
      <p className="text-xs text-[#888888] mt-1.5 max-w-md mx-auto leading-relaxed">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorBanner({
  message,
  kind,
  onRetry,
}: {
  message: string;
  kind?: ApiErrorKind | string | null;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="bg-[#FF4545]/10 border border-[#FF4545]/35 text-[#F5F5F5] rounded-xl px-4 py-3 text-xs flex flex-wrap items-center justify-between gap-3"
    >
      <div className="flex items-center gap-2.5">
        <ShieldAlert className="w-4 h-4 shrink-0 text-[#FF4545]" />
        <div>
          {kind && <span className="font-mono uppercase text-[10px] text-[#FF4545] mr-2">[{kind}]</span>}
          <span>{message}</span>
        </div>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#161616] border border-[#242424] hover:border-[#363636] text-xs font-medium"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Retry
        </button>
      )}
    </div>
  );
}

export function OfflineRecoveryPanel({
  configuredAddress,
  errorKind,
  isRetrying,
  onRetry,
}: {
  configuredAddress: string;
  errorKind: ApiErrorKind | string | null;
  isRetrying: boolean;
  onRetry: () => void;
}) {
  return (
    <div className="bg-[#111111] border border-[#FF4545]/40 rounded-2xl p-6 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-[#FF4545]/10 border border-[#FF4545]/30 text-[#FF4545]">
            {errorKind === "timeout" ? <ServerCrash className="w-5 h-5" /> : <WifiOff className="w-5 h-5" />}
          </div>
          <div>
            <div className="font-mono text-[11px] uppercase tracking-wider text-[#FF4545]">
              {errorKind === "timeout" ? "Backend Request Timeout" : "Backend Service Offline"}
            </div>
            <h2 className="font-display text-lg font-semibold text-[#F5F5F5] mt-0.5">
              Unable to reach the VERTEX 2.0 API server
            </h2>
            <p className="text-xs text-[#888888] mt-1">
              Configured backend address: <code className="font-mono text-[#F5F5F5]">{configuredAddress}</code>. Navigation
              remains active, and queries will automatically recover when the backend restarts.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onRetry}
          disabled={isRetrying}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#00E5B0] hover:bg-[#00cca0] text-black text-xs font-semibold transition-colors disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isRetrying ? "animate-spin" : ""}`} />
          {isRetrying ? "Checking..." : "Retry Connection"}
        </button>
      </div>

      <div className="bg-[#080808] border border-[#242424] rounded-xl p-4 text-xs text-[#A3A3A3] space-y-1.5">
        <div className="font-semibold text-[#F5F5F5]">Troubleshooting Steps (Windows):</div>
        <div>
          1. Start both services from the project root: <code className="font-mono text-[#00E5B0]">.\scripts\start.ps1</code>
        </div>
        <div>
          2. Check service status &amp; logs: <code className="font-mono text-[#00E5B0]">.\scripts\status.ps1</code> or{" "}
          <code className="font-mono text-[#F5F5F5]">logs\backend.err.log</code>
        </div>
        <div>
          3. Verify port 8000 directly: <code className="font-mono text-[#F5F5F5]">http://127.0.0.1:8000/api/v1/health</code>
        </div>
      </div>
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
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <div className="bg-[#111111] border border-[#242424] rounded-2xl max-w-md w-full p-6 shadow-2xl">
        <h3 className="font-display text-base font-semibold text-[#F5F5F5]">{title}</h3>
        <p className="text-xs text-[#888888] mt-2 leading-relaxed">{message}</p>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-3.5 py-2 text-xs rounded-lg border border-[#242424] text-[#A3A3A3] hover:text-[#F5F5F5] hover:bg-[#161616]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="px-3.5 py-2 text-xs rounded-lg bg-[#FF4545] hover:bg-[#e63c3c] text-white font-semibold"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
