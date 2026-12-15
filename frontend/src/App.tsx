import React from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AppLayout } from "./layouts/AppLayout";
import { CommandCenterPage } from "./pages/CommandCenterPage";
import { AssetsPage } from "./pages/AssetsPage";
import { LiveMonitoringPage } from "./pages/LiveMonitoringPage";
import { SignalAnalyticsPage } from "./pages/SignalAnalyticsPage";
import { VisionInspectionPage } from "./pages/VisionInspectionPage";
import { ThermalAnalysisPage } from "./pages/ThermalAnalysisPage";
import { PredictiveMaintenancePage } from "./pages/PredictiveMaintenancePage";
import { SimulationLabPage } from "./pages/SimulationLabPage";
import { DatasetReplayPage } from "./pages/DatasetReplayPage";
import { ModelManagementPage } from "./pages/ModelManagementPage";
import { AlertsPage } from "./pages/AlertsPage";
import { ReportsPage } from "./pages/ReportsPage";
import { AssistantPage } from "./pages/AssistantPage";
import { SettingsPage } from "./pages/SettingsPage";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<AppLayout />}>
        <Route index element={<CommandCenterPage />} />
        <Route path="assets" element={<AssetsPage />} />
        <Route path="monitoring" element={<LiveMonitoringPage />} />
        <Route path="analytics" element={<SignalAnalyticsPage />} />
        <Route path="vision" element={<VisionInspectionPage />} />
        <Route path="thermal" element={<ThermalAnalysisPage />} />
        <Route path="maintenance" element={<PredictiveMaintenancePage />} />
        <Route path="simulation" element={<SimulationLabPage />} />
        <Route path="replay" element={<DatasetReplayPage />} />
        <Route path="models" element={<ModelManagementPage />} />
        <Route path="alerts" element={<AlertsPage />} />
        <Route path="reports" element={<ReportsPage />} />
        <Route path="assistant" element={<AssistantPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </QueryClientProvider>
  );
}
