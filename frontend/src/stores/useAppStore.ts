import { create } from "zustand";
import type { OperatingMode } from "../types";

interface AppState {
  selectedAssetId: number | null;
  operatingMode: OperatingMode;
  theme: "dark" | "light";
  sidebarCollapsed: boolean;
  tempUnit: "C" | "F";
  setSelectedAssetId: (id: number | null) => void;
  setOperatingMode: (mode: OperatingMode) => void;
  toggleTheme: () => void;
  setSidebarCollapsed: (v: boolean) => void;
  setTempUnit: (u: "C" | "F") => void;
}

const savedAsset = typeof window !== "undefined" ? window.localStorage.getItem("vertex_selected_asset") : null;

export const useAppStore = create<AppState>((set) => ({
  selectedAssetId: savedAsset ? Number(savedAsset) : null,
  operatingMode: "simulation",
  theme: "dark",
  sidebarCollapsed: false,
  tempUnit: "C",
  setSelectedAssetId: (id) => {
    if (typeof window !== "undefined") {
      if (id === null) window.localStorage.removeItem("vertex_selected_asset");
      else window.localStorage.setItem("vertex_selected_asset", String(id));
    }
    set({ selectedAssetId: id });
  },
  setOperatingMode: (mode) => set({ operatingMode: mode }),
  toggleTheme: () =>
    set((state) => {
      const next = state.theme === "dark" ? "light" : "dark";
      document.documentElement.classList.toggle("dark", next === "dark");
      document.documentElement.classList.toggle("light", next === "light");
      return { theme: next };
    }),
  setSidebarCollapsed: (v) => set({ sidebarCollapsed: v }),
  setTempUnit: (u) => set({ tempUnit: u }),
}));
