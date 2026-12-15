import { useEffect, useRef, useState } from "react";
import { getWsUrl } from "../api/client";
import type { TelemetrySnapshot } from "../types";

export interface TelemetryStreamState {
  sessionId: number | null;
  connected: boolean;
  pausedDisplay: boolean;
  setPausedDisplay: (v: boolean) => void;
  lastEventAt: string | null;
  dataSource: string;
  snapshot: TelemetrySnapshot | null;
}

export function useAssetTelemetry(
  assetId: number | null,
): TelemetryStreamState {
  const [sessionId, setSessionId] = useState<number | null>(null);
  const [connected, setConnected] = useState(false);
  const [pausedDisplay, setPausedDisplay] = useState(false);
  const [lastEventAt, setLastEventAt] = useState<string | null>(null);
  const [dataSource, setDataSource] = useState<string>("none");
  const [snapshot, setSnapshot] = useState<TelemetrySnapshot | null>(null);

  const pausedRef = useRef(pausedDisplay);
  pausedRef.current = pausedDisplay;

  useEffect(() => {
    setSessionId(null);
    setSnapshot(null);
    setLastEventAt(null);
    setDataSource("none");
    setConnected(false);
    if (!assetId) {
      setConnected(false);
      setSnapshot(null);
      return;
    }

    let cancelled = false;
    let ws: WebSocket | null = null;
    let retryTimer: number | undefined;
    const clientId = `ui-${assetId}-${Math.random().toString(36).slice(2, 8)}`;

    const connect = () => {
      if (cancelled) return;
      ws = new WebSocket(getWsUrl(assetId, clientId));
      ws.onopen = () => {
        if (!cancelled) setConnected(true);
      };
      ws.onmessage = (ev) => {
        if (cancelled) return;
        try {
          const msg = JSON.parse(ev.data);
          if (
            msg.event_type === "session_ended" ||
            (msg.event_type === "heartbeat" && !msg.session_id)
          ) {
            setSnapshot(null);
            setSessionId(null);
            setLastEventAt(null);
            setDataSource("none");
          }
          if (
            (msg.event_type === "telemetry_frame" ||
              msg.event_type === "initial_snapshot") &&
            msg.payload &&
            !pausedRef.current
          ) {
            setDataSource(msg.data_source || "none");
            setLastEventAt(msg.timestamp || null);
            setSessionId(msg.session_id ?? null);
            setSnapshot(msg.payload as TelemetrySnapshot);
          }
        } catch {
          // ignore malformed frame
        }
      };
      ws.onclose = () => {
        if (!cancelled) {
          setConnected(false);
          setSnapshot(null);
          setSessionId(null);
          retryTimer = window.setTimeout(connect, 2500);
        }
      };
      ws.onerror = () => {
        ws?.close();
      };
    };

    connect();
    return () => {
      cancelled = true;
      if (retryTimer) window.clearTimeout(retryTimer);
      ws?.close();
    };
  }, [assetId]);

  return {
    sessionId,
    connected,
    pausedDisplay,
    setPausedDisplay,
    lastEventAt,
    dataSource,
    snapshot,
  };
}
