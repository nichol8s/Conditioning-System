import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AppRoutes } from "../src/App";
import { useAppStore } from "../src/stores/useAppStore";

function renderAt(path: string) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe("VERTEX 2.0 Frontend Tests", () => {
  beforeEach(() => {
    useAppStore.setState({ selectedAssetId: 1, operatingMode: "simulation", theme: "dark" });
    vi.stubGlobal(
      "fetch",
      vi.fn((input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("/ready")) {
          return Promise.resolve(new Response(JSON.stringify({ ready: true, database: true, models_loaded: 2, ollama_available: false }), { status: 200 }));
        }
        if (url.includes("/assets/1")) {
          return Promise.resolve(new Response(JSON.stringify({ asset: { id: 1, asset_code: "CNC-01", name: "Lathe", asset_type: "CNC", nominal_rpm: 1800, warn_temp_c: 65, max_temp_c: 80, warn_vib_rms_g: 1.2, max_vib_rms_g: 2.5, baseline_temp_c: 32 }, sensors: [], maintenance_history: [] }), { status: 200 }));
        }
        if (url.includes("/assets")) {
          return Promise.resolve(new Response(JSON.stringify([{ id: 1, asset_code: "CNC-01", name: "Lathe", asset_type: "CNC", nominal_rpm: 1800, warn_temp_c: 65, max_temp_c: 80, warn_vib_rms_g: 1.2, max_vib_rms_g: 2.5, baseline_temp_c: 32, status: "idle", is_archived: false, created_at: "2026-01-01T00:00:00Z", updated_at: "2026-01-01T00:00:00Z" }]), { status: 200 }));
        }
        if (url.includes("/dashboard/summary")) {
          return Promise.resolve(new Response(JSON.stringify({
            timestamp: "2026-01-01T00:00:00Z",
            data_source_filter: "simulation",
            system_status: "standby",
            counts: { registered_assets: 1, total_sensors: 1, active_sensors: 0, disconnected_sensors: 1, open_alerts: 0, critical_alerts: 0, open_maintenance_orders: 0, active_acquisition_sessions: 0 },
            active_sessions: [],
            latest_health_assessments: [],
            recent_inspections: [],
            critical_alert_items: [],
          }), { status: 200 }));
        }
        if (url.includes("/rul/1")) {
          return Promise.resolve(new Response(JSON.stringify({ available: false, estimated_hours_remaining: null, uncertainty_hours: null, message: "Remaining useful life estimation is unavailable for this asset." }), { status: 200 }));
        }
        return Promise.resolve(new Response(JSON.stringify([]), { status: 200 }));
      })
    );
  });

  it("renders Command Centre with backend summary and simulation mode banner", async () => {
    renderAt("/");
    await waitFor(() => expect(screen.getByText("Command Centre")).toBeInTheDocument());
    expect(screen.getByText(/SIMULATION MODE ACTIVE/i)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText("API Connected")).toBeInTheDocument());
  });

  it("switches operating mode cleanly in top bar", async () => {
    renderAt("/");
    const modeSelect = await screen.findByLabelText("Operating Mode");
    fireEvent.change(modeSelect, { target: { value: "live" } });
    expect(useAppStore.getState().operatingMode).toBe("live");
  });

  it("displays explicit disconnected state on Live Monitoring when no telemetry streams", async () => {
    useAppStore.setState({ operatingMode: "live" });
    renderAt("/monitoring");
    await waitFor(() => expect(screen.getByText("Sensor Disconnected / No Telemetry Stream")).toBeInTheDocument());
  });

  it("renders honest RUL unavailable state on Predictive Maintenance", async () => {
    renderAt("/maintenance");
    await waitFor(() => expect(screen.getByText("Remaining useful life estimation is unavailable for this asset.")).toBeInTheDocument());
  });

  it("renders Simulation Lab controls and disclaimer", async () => {
    renderAt("/simulation");
    await waitFor(() => expect(screen.getByText(/SIMULATION LAB BANNER/i)).toBeInTheDocument());
    expect(screen.getByRole("button", { name: /Start/i })).toBeInTheDocument();
  });
});
