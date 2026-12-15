import { useState } from "react";
import { Link } from "react-router-dom";
import Motor from "../Motor";
import { useAssetTelemetry } from "../hooks/useAssetTelemetry";
import { useAppStore } from "../stores/useAppStore";
export default function Twin() {
  const id = useAppStore((s) => s.selectedAssetId),
    stream = useAssetTelemetry(id);
  const key = "vertex.motor." + id;
  const [, refresh] = useState(0);
  const snap = stream.connected ? stream.snapshot : null;
  const w = snap?.waveform || [],
    temp = w[w.length - 1]?.temp_c;
  return (
    <section className="space-y-4">
      <h1>Machine view</h1>
      <p>
        Generic induction motor · illustrative geometry · assignment saved on
        this browser
      </p>
      {id ? (
        <button
          className="cta"
          onClick={() => {
            localStorage.getItem(key)
              ? localStorage.removeItem(key)
              : localStorage.setItem(key, "motor");
            refresh((v) => v + 1);
          }}
        >
          {localStorage.getItem(key) ? "Detach" : "Assign"} motor template ·
          asset {id}
        </button>
      ) : (
        <Link to="/studio/assets">Register a machine</Link>
      )}
      {id && localStorage.getItem(key) && (
        <>
          <p>
            Last frame · {stream.dataSource} ·{" "}
            {stream.lastEventAt || "No readings"} · {temp ?? "—"} °C · RMS{" "}
            {snap?.time_features?.rms ?? "—"} g ·{" "}
            {snap?.health?.condition_category || "Health unavailable"}
          </p>
          <Motor temp={temp} rms={snap?.time_features?.rms} />
          <Link to="/studio/maintenance">Maintenance history ↗</Link>
        </>
      )}
    </section>
  );
}
