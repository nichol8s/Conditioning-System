import React, { Suspense, lazy } from "react";
import {
  BrowserRouter,
  useLocation,
  Navigate,
  Route,
  Routes,
} from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { WebsiteLayout } from "./layouts/WebsiteLayout";
import { StudioLayout } from "./layouts/AppLayout";
import { LoadingState } from "./components/DesignSystem";

// Route-level code splitting for optimal laptop performance
const HomePage = lazy(() =>
  import("./pages/HomePage").then((m) => ({ default: m.HomePage })),
);
const AssetsPage = lazy(() =>
  import("./pages/AssetsPage").then((m) => ({ default: m.AssetsPage })),
);
const LiveMonitoringPage = lazy(() =>
  import("./pages/LiveMonitoringPage").then((m) => ({
    default: m.LiveMonitoringPage,
  })),
);
const SignalAnalyticsPage = lazy(() =>
  import("./pages/SignalAnalyticsPage").then((m) => ({
    default: m.SignalAnalyticsPage,
  })),
);
const VisionInspectionPage = lazy(() =>
  import("./pages/VisionInspectionPage").then((m) => ({
    default: m.VisionInspectionPage,
  })),
);
const ThermalAnalysisPage = lazy(() =>
  import("./pages/ThermalAnalysisPage").then((m) => ({
    default: m.ThermalAnalysisPage,
  })),
);
const PredictiveMaintenancePage = lazy(() =>
  import("./pages/PredictiveMaintenancePage").then((m) => ({
    default: m.PredictiveMaintenancePage,
  })),
);
const SimulationLabPage = lazy(() =>
  import("./pages/SimulationLabPage").then((m) => ({
    default: m.SimulationLabPage,
  })),
);
const DatasetReplayPage = lazy(() =>
  import("./pages/DatasetReplayPage").then((m) => ({
    default: m.DatasetReplayPage,
  })),
);
const ModelManagementPage = lazy(() =>
  import("./pages/ModelManagementPage").then((m) => ({
    default: m.ModelManagementPage,
  })),
);
const AlertsPage = lazy(() =>
  import("./pages/AlertsPage").then((m) => ({ default: m.AlertsPage })),
);
const ReportsPage = lazy(() =>
  import("./pages/ReportsPage").then((m) => ({ default: m.ReportsPage })),
);
const AssistantPage = lazy(() =>
  import("./pages/AssistantPage").then((m) => ({ default: m.AssistantPage })),
);
const SettingsPage = lazy(() =>
  import("./pages/SettingsPage").then((m) => ({ default: m.SettingsPage })),
);
const DocumentationPage = lazy(() =>
  import("./pages/DocumentationPage").then((m) => ({
    default: m.DocumentationPage,
  })),
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

const Twin = lazy(() => import("./pages/Twin"));
function Legacy() {
  const l = useLocation();
  return <Navigate replace to={"/studio" + l.pathname + l.search + l.hash} />;
}
export function AppRoutes() {
  return (
    <Suspense fallback={<LoadingState label="Loading workspace..." />}>
      <Routes>
        {[
          "/",
          "/platform",
          "/technology",
          "/solutions",
          "/about",
          "/simulation",
          "/docs",
        ].map((path) => (
          <Route key={path} path={path} element={<WebsiteLayout />} />
        ))}
        {[
          "monitoring",
          "analytics",
          "vision",
          "thermal",
          "maintenance",
          "assets/*",
          "replay",
          "models",
          "alerts",
          "reports",
          "assistant",
          "settings",
        ].map((path) => (
          <Route key={path} path={path} element={<Legacy />} />
        ))}
        <Route path="/studio" element={<StudioLayout />}>
          <Route path="monitor" element={<LiveMonitoringPage />} />
          <Route path="signals" element={<SignalAnalyticsPage />} />
          <Route path="intelligence" element={<AssistantPage />} />
          <Route path="datasets" element={<DatasetReplayPage />} />
          <Route path="digital-twin" element={<Twin />} />
          <Route index element={<HomePage />} />
          <Route path="assets" element={<AssetsPage />} />
          <Route path="assets/:assetId" element={<AssetsPage />} />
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
          <Route path="docs" element={<DocumentationPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </Suspense>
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
