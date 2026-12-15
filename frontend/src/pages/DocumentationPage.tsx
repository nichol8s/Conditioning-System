import React from "react";
import { BookOpen, ExternalLink } from "lucide-react";
import { getConfiguredBackendAddress } from "../api/client";
import { PageHeader, SectionCard } from "../components/DesignSystem";

export function DocumentationPage() {
  const apiOrigin = getConfiguredBackendAddress();

  return (
    <div className="space-y-6 max-w-5xl">
      <PageHeader
        eyebrow="RESOURCES // DOCUMENTATION"
        title="VERTEX 2.0 Technical Reference"
        description="System architecture, signal processing conventions, ML validation methodology, hardware protocols, and OpenAPI docs."
        actions={
          <a
            href={`${apiOrigin}/docs`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#00E5B0] hover:bg-[#00cca0] text-black text-xs font-semibold"
          >
            <span>Open FastAPI Swagger (/docs)</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs leading-relaxed text-[#A3A3A3]">
        <SectionCard title="Signal Processing Engine" subtitle="backend/app/signal_processing/engine.py">
          <ul className="space-y-1.5">
            <li>&bull; Removes DC offset and linear trend prior to windowing.</li>
            <li>&bull; Supports Hann, Hamming, and Rectangular windows with coherent-gain amplitude normalization.</li>
            <li>&bull; Enforces Nyquist limit (fs/2) on all dominant frequency and 1X–5X harmonic queries.</li>
            <li>&bull; Velocity RMS (mm/s) integrates acceleration (1 g = 9806.65 mm/s²) with 4th-order Butterworth high-pass drift suppression.</li>
          </ul>
        </SectionCard>

        <SectionCard title="Machine Learning &amp; Guardrails" subtitle="training/train_models.py &amp; backend/app/ml/">
          <ul className="space-y-1.5">
            <li>&bull; Group-split by machine_id into independent train/val/test partitions; StandardScaler fit strictly on train.</li>
            <li>&bull; Vibration inference performs OOD z-score checks and abstains (`unknown`) when confidence &lt; 0.55.</li>
            <li>&bull; IsolationForest anomaly detector fit strictly on healthy operating regimes across RPM &amp; load.</li>
            <li>&bull; Vision supervised CNN &amp; unverified RUL horizons return explicit unavailable/experimental states.</li>
          </ul>
        </SectionCard>

        <SectionCard title="Operating Modes &amp; Provenance" subtitle="Strict isolation across Live, Simulation, and Replay">
          <ul className="space-y-1.5">
            <li>&bull; Live Hardware mode connects Serial (ESP32/Arduino/ADXL345) or MQTT sensors and never fabricates missing data.</li>
            <li>&bull; Simulation Lab synthesizes deterministic seeded waveforms and isolates simulated alerts from real SMTP email.</li>
            <li>&bull; Dataset Replay validates uploaded CSV schemas before streaming historical rows.</li>
          </ul>
        </SectionCard>

        <SectionCard title="Repository Markdown Documentation" subtitle="Available under docs/">
          <div className="flex items-start gap-2">
            <BookOpen className="w-4 h-4 text-[#00E5B0] shrink-0 mt-0.5" />
            <div>
              Full engineering reports exist in <code className="font-mono text-[#F5F5F5]">docs/</code> including{" "}
              <code className="font-mono text-[#F5F5F5]">ARCHITECTURE.md</code>,{" "}
              <code className="font-mono text-[#F5F5F5]">SIGNAL_PROCESSING.md</code>,{" "}
              <code className="font-mono text-[#F5F5F5]">ML_METHODOLOGY.md</code>,{" "}
              <code className="font-mono text-[#F5F5F5]">HARDWARE_INTEGRATION.md</code>, and{" "}
              <code className="font-mono text-[#F5F5F5]">SECURITY_REVIEW.md</code>.
            </div>
          </div>
        </SectionCard>
      </div>
    </div>
  );
}
