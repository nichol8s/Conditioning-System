import { useEffect, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch, ApiError, getConfiguredBackendAddress } from "../api/client";

export interface ReadinessDetails {
  environment?: string;
  backend_available?: boolean;
  database_available?: boolean;
  simulation_available?: boolean;
  assistant_available?: boolean;
  assistant_fallback_available?: boolean;
  active_sessions?: number;
  connected_sensors?: number;
  total_sensors?: number;
  modalities?: Record<string, { status: string; model_id?: string; version?: string }>;
}

export interface ReadinessPayload {
  ready: boolean;
  database: boolean;
  models_loaded: number;
  ollama_available: boolean;
  details: ReadinessDetails;
}

export function useBackendStatus() {
  const qc = useQueryClient();
  const wasOfflineRef = useRef(false);

  const query = useQuery({
    queryKey: ["ready"],
    queryFn: () => apiFetch<ReadinessPayload>("/ready", { timeoutMs: 4000, retries: 1 }),
    refetchInterval: (q) => (q.state.error ? 5000 : 10000),
    retry: false,
  });

  const isOnline = !query.isError && Boolean(query.data);
  const errorKind = query.error instanceof ApiError ? query.error.kind : query.isError ? "offline" : null;

  useEffect(() => {
    if (query.isError) {
      wasOfflineRef.current = true;
    } else if (isOnline && wasOfflineRef.current) {
      wasOfflineRef.current = false;
      // Backend recovered: refresh all active application queries automatically
      qc.invalidateQueries({ predicate: (q) => q.queryKey[0] !== "ready" });
    }
  }, [isOnline, query.isError, qc]);

  return {
    isOnline,
    hasError: query.isError,
    isChecking: query.isLoading || query.isFetching,
    errorKind,
    errorMessage: query.error instanceof Error ? query.error.message : null,
    configuredAddress: getConfiguredBackendAddress(),
    readiness: query.data ?? null,
    retryNow: () => query.refetch(),
  };
}
