import React, { Component, useEffect, useState } from "react";
import { Link, Outlet, useLocation } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { MotionConfig, motion } from "framer-motion";
import { apiFetch } from "../api/client";
import { useBackendStatus } from "../hooks/useBackendStatus";
import { useAppStore } from "../stores/useAppStore";
import type { AlertItem, Asset } from "../types";
import { TopNav } from "../components/TopNav";
import { CommandPalette } from "../components/CommandPalette";
import { OfflineRecoveryPanel } from "../components/DesignSystem";
import { VertexLogo } from "../components/VertexLogo";

class PageErrorBoundary extends Component<
  { children: React.ReactNode; resetKey: string },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode; resetKey: string }) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message };
  }

  componentDidUpdate(prevProps: { resetKey: string }) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false, message: "" });
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="bg-[#111111] border border-[#FF4545]/40 rounded-2xl p-6 text-xs space-y-2">
          <div className="font-mono uppercase text-[#FF4545]">Workspace Render Error</div>
          <div className="text-[#F5F5F5]">{this.state.message}</div>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false, message: "" })}
            className="px-3 py-1.5 rounded-lg bg-[#161616] border border-[#242424] text-[#F5F5F5]"
          >
            Reset View
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export function StudioLayout() {
  const { selectedAssetId, setSelectedAssetId, operatingMode } = useAppStore();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const location = useLocation();
  useEffect(()=>{document.documentElement.scrollTop=0},[location.pathname]);
  const backend = useBackendStatus();

  const { data: assets = [] } = useQuery({
    queryKey: ["assets"],
    queryFn: () => apiFetch<Asset[]>("/assets"),
    enabled: backend.isOnline,
    refetchInterval: 15000,
  });

  useEffect(() => {
    if (assets.length > 0 && !assets.some(a=>a.id===selectedAssetId)) {
      setSelectedAssetId(assets[0].id);
    }
  }, [assets, selectedAssetId, setSelectedAssetId]);

  const { data: openAlerts = [] } = useQuery({
    queryKey: ["open-alerts-topbar"],
    queryFn: () => apiFetch<AlertItem[]>("/alerts?status=open&limit=10"),
    enabled: backend.isOnline,
    refetchInterval: 8000,
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      <div className="studio min-h-screen flex flex-col bg-black text-[#F5F5F5]">
        <TopNav
          isOnline={backend.isOnline}
          isChecking={backend.isChecking}
          onRetryBackend={() => backend.retryNow()}
          onOpenPalette={() => setPaletteOpen(true)}
          assets={assets}
          openAlerts={openAlerts}
        />

        {/* Provenance Strip */}
        {operatingMode === "simulation" && (
          <div className="border-b border-[#FFB547]/25 bg-[#FFB547]/[0.06] px-4 py-1.5 text-[11px] text-[#FFB547]">
            <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-2">
              <span>
                <strong className="font-mono tracking-wide">SIMULATION MODE</strong> &mdash; Synthetic waveforms &amp; simulated alerts are isolated from live hardware records.
              </span>
              <Link to="/studio/simulation" className="underline underline-offset-2 hover:text-white">
                Open Simulation Lab
              </Link>
            </div>
          </div>
        )}
        {operatingMode === "replay" && (
          <div className="border-b border-[#00E5B0]/25 bg-[#00E5B0]/[0.06] px-4 py-1.5 text-[11px] text-[#00E5B0]">
            <div className="max-w-[1440px] mx-auto">
              <strong className="font-mono tracking-wide">DATASET REPLAY MODE</strong> &mdash; Historical CSV playback with preserved provenance.
            </div>
          </div>
        )}

        <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
          {backend.hasError && (
            <OfflineRecoveryPanel
              configuredAddress={backend.configuredAddress}
              errorKind={backend.errorKind}
              isRetrying={backend.isChecking}
              onRetry={() => backend.retryNow()}
            />
          )}

          <PageErrorBoundary resetKey={location.pathname}>
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.18, ease: "easeOut" }}
            >
              <Outlet />
            </motion.div>
          </PageErrorBoundary>
        </main>

        {/* Minimal Technical Footer */}
        <footer className="border-t border-[#242424] bg-[#080808] mt-12">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6 flex flex-wrap items-center justify-between gap-4 text-xs text-[#737373]">
            <div className="flex items-center gap-3">
              <Link to="/">← VERTEX website</Link>
              <span>VERTEX 2.0 &bull; Industrial Intelligence Platform</span>
            </div>
            <div className="flex flex-wrap items-center gap-5">
              <span className="inline-flex items-center gap-1.5">
                <span className={`w-2 h-2 rounded-full ${backend.isOnline ? "bg-[#22C55E]" : "bg-[#FF4545]"}`} />
                {backend.isOnline ? "Backend Connected" : "Backend Offline"}
              </span>
              <Link to="/studio/monitoring" className="hover:text-[#F5F5F5]">Monitor</Link>
              <Link to="/studio/simulation" className="hover:text-[#F5F5F5]">Simulation</Link>
              <Link to="/studio/docs" className="hover:text-[#F5F5F5]">Documentation</Link>
              <Link to="/studio/settings" className="hover:text-[#F5F5F5]">Settings</Link>
            </div>
          </div>
        </footer>

        <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} assets={assets} />
      </div>
    </MotionConfig>
  );
}
