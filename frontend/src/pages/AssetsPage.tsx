import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, Plus, Radio, Wrench } from "lucide-react";
import { apiFetch } from "../api/client";
import { useAppStore } from "../stores/useAppStore";
import type { Asset, Sensor } from "../types";
import { ConfirmModal, EmptyState, ErrorBanner, LoadingSpinner, StatusBadge } from "../components/UiPrimitives";

export function AssetsPage() {
  const qc = useQueryClient();
  const { selectedAssetId, setSelectedAssetId } = useAppStore();
  const [formOpen, setFormOpen] = useState(false);
  const [sensorFormOpen, setSensorFormOpen] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState<Asset | null>(null);
  const [probeMsg, setProbeMsg] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const [assetForm, setAssetForm] = useState({
    asset_code: "",
    name: "",
    asset_type: "CNC Lathe",
    manufacturer: "",
    model_number: "",
    serial_number: "",
    location: "Bay 1",
    nominal_rpm: 1800,
    warn_temp_c: 65,
    max_temp_c: 80,
    warn_vib_rms_g: 1.2,
    max_vib_rms_g: 2.5,
    baseline_temp_c: 32,
  });

  const [sensorForm, setSensorForm] = useState({
    sensor_code: "",
    name: "",
    sensor_type: "multimodal",
    protocol: "simulation",
    sampling_rate_hz: 1000,
    port: "COM3",
    baudrate: 115200,
    broker_host: "localhost",
    topic: "vertex/telemetry",
  });

  const { data: assets = [], isLoading } = useQuery({
    queryKey: ["assets"],
    queryFn: () => apiFetch<Asset[]>("/assets"),
  });

  const activeAssetId = selectedAssetId ?? assets[0]?.id ?? null;

  const { data: detail } = useQuery({
    queryKey: ["asset-detail", activeAssetId],
    queryFn: () => apiFetch<{ asset: Asset; sensors: Sensor[]; maintenance_history: Array<Record<string, unknown>> }>(`/assets/${activeAssetId}`),
    enabled: Boolean(activeAssetId),
  });

  const createAssetMut = useMutation({
    mutationFn: () => apiFetch<Asset>("/assets", { method: "POST", body: JSON.stringify(assetForm) }),
    onSuccess: (created) => {
      setErrMsg(null);
      setFormOpen(false);
      qc.setQueryData<Asset[]>(["assets"], (old = []) => [...old, created]);
      setSelectedAssetId(created.id);
      qc.invalidateQueries({ queryKey: ["assets"] });
    },
    onError: (e: Error) => setErrMsg(e.message),
  });

  const archiveMut = useMutation({
    mutationFn: (id: number) => apiFetch(`/assets/${id}/archive`, { method: "POST" }),
    onSuccess: () => {
      setArchiveTarget(null);
      setSelectedAssetId(null);
      qc.invalidateQueries({ queryKey: ["assets"] });
    },
    onError: (e: Error) => setErrMsg(e.message),
  });

  const createSensorMut = useMutation({
    mutationFn: () => {
      if (!activeAssetId) throw new Error("Select an asset first");
      const cfg: Record<string, unknown> =
        sensorForm.protocol === "serial"
          ? { port: sensorForm.port, baudrate: sensorForm.baudrate }
          : sensorForm.protocol === "mqtt"
          ? { broker_host: sensorForm.broker_host, topic: sensorForm.topic }
          : {};
      return apiFetch<Sensor>("/sensors", {
        method: "POST",
        body: JSON.stringify({
          asset_id: activeAssetId,
          sensor_code: sensorForm.sensor_code,
          name: sensorForm.name,
          sensor_type: sensorForm.sensor_type,
          protocol: sensorForm.protocol,
          sampling_rate_hz: sensorForm.sampling_rate_hz,
          config_json: cfg,
        }),
      });
    },
    onSuccess: () => {
      setErrMsg(null);
      setSensorFormOpen(false);
      qc.invalidateQueries({ queryKey: ["asset-detail", activeAssetId] });
    },
    onError: (e: Error) => setErrMsg(e.message),
  });

  const handleProbe = async (sensorId: number) => {
    try {
      const res = await apiFetch<{ connected: boolean; connection_status: string; error?: string }>(`/sensors/${sensorId}/probe`, {
        method: "POST",
      });
      setProbeMsg(
        res.connected
          ? `Sensor #${sensorId} connected successfully (${res.connection_status}).`
          : `Sensor #${sensorId} ${res.connection_status}: ${res.error || "Hardware not connected"}`
      );
      qc.invalidateQueries({ queryKey: ["asset-detail", activeAssetId] });
    } catch (e) {
      setErrMsg((e as Error).message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Asset Management</h1>
          <p className="text-xs text-slate-400">Register industrial machines, operating limits, and sensor adapters</p>
        </div>
        <button
          type="button"
          onClick={() => setFormOpen(!formOpen)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-xs font-semibold text-white"
        >
          <Plus className="w-4 h-4" /> Register Asset
        </button>
      </div>

      {errMsg && <ErrorBanner message={errMsg} />}
      {probeMsg && <div className="bg-cyan-500/10 border border-cyan-500/40 text-cyan-200 rounded-lg px-4 py-2.5 text-xs">{probeMsg}</div>}

      {formOpen && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createAssetMut.mutate();
          }}
          className="bg-vertex-panel border border-vertex-border rounded-xl p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs"
        >
          <label className="space-y-1">
            <span className="text-slate-400">Asset Code *</span>
            <input required value={assetForm.asset_code} onChange={(e) => setAssetForm({ ...assetForm, asset_code: e.target.value })} placeholder="CNC-LATHE-01" className="w-full bg-vertex-surface border border-vertex-border rounded-lg px-2.5 py-1.5" />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Asset Name *</span>
            <input required value={assetForm.name} onChange={(e) => setAssetForm({ ...assetForm, name: e.target.value })} placeholder="Spindle Unit A" className="w-full bg-vertex-surface border border-vertex-border rounded-lg px-2.5 py-1.5" />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Type *</span>
            <input required value={assetForm.asset_type} onChange={(e) => setAssetForm({ ...assetForm, asset_type: e.target.value })} className="w-full bg-vertex-surface border border-vertex-border rounded-lg px-2.5 py-1.5" />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Manufacturer</span>
            <input value={assetForm.manufacturer} onChange={(e) => setAssetForm({ ...assetForm, manufacturer: e.target.value })} className="w-full bg-vertex-surface border border-vertex-border rounded-lg px-2.5 py-1.5" />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Model</span>
            <input value={assetForm.model_number} onChange={(e) => setAssetForm({ ...assetForm, model_number: e.target.value })} className="w-full bg-vertex-surface border border-vertex-border rounded-lg px-2.5 py-1.5" />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Serial Number</span>
            <input value={assetForm.serial_number} onChange={(e) => setAssetForm({ ...assetForm, serial_number: e.target.value })} className="w-full bg-vertex-surface border border-vertex-border rounded-lg px-2.5 py-1.5" />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Nominal RPM</span>
            <input type="number" value={assetForm.nominal_rpm} onChange={(e) => setAssetForm({ ...assetForm, nominal_rpm: Number(e.target.value) })} className="w-full bg-vertex-surface border border-vertex-border rounded-lg px-2.5 py-1.5" />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Warn / Max Temp (°C)</span>
            <div className="flex gap-2">
              <input type="number" value={assetForm.warn_temp_c} onChange={(e) => setAssetForm({ ...assetForm, warn_temp_c: Number(e.target.value) })} className="w-1/2 bg-vertex-surface border border-vertex-border rounded-lg px-2 py-1.5" />
              <input type="number" value={assetForm.max_temp_c} onChange={(e) => setAssetForm({ ...assetForm, max_temp_c: Number(e.target.value) })} className="w-1/2 bg-vertex-surface border border-vertex-border rounded-lg px-2 py-1.5" />
            </div>
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Warn / Max Vib RMS (g)</span>
            <div className="flex gap-2">
              <input type="number" step="0.1" value={assetForm.warn_vib_rms_g} onChange={(e) => setAssetForm({ ...assetForm, warn_vib_rms_g: Number(e.target.value) })} className="w-1/2 bg-vertex-surface border border-vertex-border rounded-lg px-2 py-1.5" />
              <input type="number" step="0.1" value={assetForm.max_vib_rms_g} onChange={(e) => setAssetForm({ ...assetForm, max_vib_rms_g: Number(e.target.value) })} className="w-1/2 bg-vertex-surface border border-vertex-border rounded-lg px-2 py-1.5" />
            </div>
          </label>
          <div className="sm:col-span-3 flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setFormOpen(false)} className="px-3 py-1.5 rounded-lg border border-vertex-border">Cancel</button>
            <button type="submit" disabled={createAssetMut.isPending} className="px-4 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-semibold">
              {createAssetMut.isPending ? "Saving..." : "Save Asset"}
            </button>
          </div>
        </form>
      )}

      {isLoading ? (
        <LoadingSpinner />
      ) : assets.length === 0 ? (
        <EmptyState title="No Assets Registered" description="Create your first industrial asset to configure sensors and start monitoring." />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="bg-vertex-panel border border-vertex-border rounded-xl p-4 space-y-2">
            <h2 className="text-sm font-semibold mb-2">Asset Registry ({assets.length})</h2>
            {assets.map((a) => (
              <div
                key={a.id}
                onClick={() => setSelectedAssetId(a.id)}
                className={`p-3 rounded-lg border cursor-pointer transition-colors ${
                  a.id === activeAssetId ? "bg-cyan-500/10 border-cyan-500/50" : "bg-vertex-surface border-vertex-border hover:border-slate-600"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-sm">{a.asset_code}</span>
                  <button
                    type="button"
                    aria-label={`Archive ${a.asset_code}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setArchiveTarget(a);
                    }}
                    className="p-1 text-slate-400 hover:text-red-400"
                  >
                    <Archive className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="text-xs text-slate-300 mt-0.5">{a.name}</div>
                <div className="text-[11px] text-slate-400 mt-1">{a.asset_type} &bull; {a.nominal_rpm} RPM</div>
              </div>
            ))}
          </div>

          <div className="lg:col-span-2 bg-vertex-panel border border-vertex-border rounded-xl p-4 space-y-4">
            {detail ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-vertex-border pb-3">
                  <div>
                    <h2 className="text-base font-bold">{detail.asset.asset_code} — {detail.asset.name}</h2>
                    <p className="text-xs text-slate-400">
                      {detail.asset.manufacturer || "Generic"} {detail.asset.model_number || ""} &bull; S/N: {detail.asset.serial_number || "N/A"} &bull; {detail.asset.location || "Unassigned"}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSensorFormOpen(!sensorFormOpen)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-vertex-border text-xs font-medium"
                  >
                    <Plus className="w-3.5 h-3.5" /> Assign Sensor
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className="bg-vertex-surface p-2.5 rounded-lg border border-vertex-border">
                    <div className="text-slate-400">Nominal Speed</div>
                    <div className="font-semibold mt-0.5">{detail.asset.nominal_rpm} RPM</div>
                  </div>
                  <div className="bg-vertex-surface p-2.5 rounded-lg border border-vertex-border">
                    <div className="text-slate-400">Temp Limits</div>
                    <div className="font-semibold mt-0.5">{detail.asset.warn_temp_c} / {detail.asset.max_temp_c} °C</div>
                  </div>
                  <div className="bg-vertex-surface p-2.5 rounded-lg border border-vertex-border">
                    <div className="text-slate-400">Vib RMS Limits</div>
                    <div className="font-semibold mt-0.5">{detail.asset.warn_vib_rms_g} / {detail.asset.max_vib_rms_g} g</div>
                  </div>
                  <div className="bg-vertex-surface p-2.5 rounded-lg border border-vertex-border">
                    <div className="text-slate-400">Baseline Temp</div>
                    <div className="font-semibold mt-0.5">{detail.asset.baseline_temp_c} °C</div>
                  </div>
                </div>

                {sensorFormOpen && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      createSensorMut.mutate();
                    }}
                    className="bg-vertex-surface border border-vertex-border rounded-lg p-3 grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs"
                  >
                    <input required placeholder="Sensor Code (SIM-01)" value={sensorForm.sensor_code} onChange={(e) => setSensorForm({ ...sensorForm, sensor_code: e.target.value })} className="bg-vertex-panel border border-vertex-border rounded px-2.5 py-1.5" />
                    <input required placeholder="Sensor Name" value={sensorForm.name} onChange={(e) => setSensorForm({ ...sensorForm, name: e.target.value })} className="bg-vertex-panel border border-vertex-border rounded px-2.5 py-1.5" />
                    <select value={sensorForm.protocol} onChange={(e) => setSensorForm({ ...sensorForm, protocol: e.target.value })} className="bg-vertex-panel border border-vertex-border rounded px-2.5 py-1.5">
                      <option value="simulation">Simulation</option>
                      <option value="serial">Serial (USB/ADXL345)</option>
                      <option value="mqtt">MQTT Gateway</option>
                      <option value="camera">USB Camera</option>
                    </select>
                    {sensorForm.protocol === "serial" && (
                      <>
                        <input placeholder="COM3" value={sensorForm.port} onChange={(e) => setSensorForm({ ...sensorForm, port: e.target.value })} className="bg-vertex-panel border border-vertex-border rounded px-2.5 py-1.5" />
                        <input type="number" placeholder="115200" value={sensorForm.baudrate} onChange={(e) => setSensorForm({ ...sensorForm, baudrate: Number(e.target.value) })} className="bg-vertex-panel border border-vertex-border rounded px-2.5 py-1.5" />
                      </>
                    )}
                    {sensorForm.protocol === "mqtt" && (
                      <>
                        <input placeholder="Broker Host" value={sensorForm.broker_host} onChange={(e) => setSensorForm({ ...sensorForm, broker_host: e.target.value })} className="bg-vertex-panel border border-vertex-border rounded px-2.5 py-1.5" />
                        <input placeholder="Topic" value={sensorForm.topic} onChange={(e) => setSensorForm({ ...sensorForm, topic: e.target.value })} className="bg-vertex-panel border border-vertex-border rounded px-2.5 py-1.5" />
                      </>
                    )}
                    <button type="submit" className="px-3 py-1.5 rounded bg-cyan-600 hover:bg-cyan-500 text-white font-semibold">Add Sensor</button>
                  </form>
                )}

                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2 flex items-center gap-1.5">
                    <Radio className="w-3.5 h-3.5" /> Assigned Sensors ({detail.sensors.length})
                  </h3>
                  {detail.sensors.length === 0 ? (
                    <div className="text-xs text-slate-400">No sensors assigned to this asset yet.</div>
                  ) : (
                    <div className="space-y-2">
                      {detail.sensors.map((s) => (
                        <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-vertex-surface border border-vertex-border text-xs">
                          <div>
                            <div className="font-semibold text-slate-200">{s.sensor_code} — {s.name}</div>
                            <div className="text-slate-400">{s.protocol} &bull; {s.sampling_rate_hz} Hz &bull; Unit: {s.unit}</div>
                          </div>
                          <div className="flex items-center gap-2">
                            <StatusBadge status={s.connection_status} />
                            <button type="button" onClick={() => handleProbe(s.id)} className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-vertex-border">
                              Probe
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2 flex items-center gap-1.5">
                    <Wrench className="w-3.5 h-3.5" /> Maintenance History ({detail.maintenance_history.length})
                  </h3>
                  {detail.maintenance_history.length === 0 ? (
                    <div className="text-xs text-slate-400">No maintenance work orders for this asset.</div>
                  ) : (
                    <div className="space-y-1.5 text-xs">
                      {detail.maintenance_history.map((m, idx) => (
                        <div key={idx} className="flex items-center justify-between p-2 rounded bg-vertex-surface border border-vertex-border">
                          <span>{String(m.work_order_code)} — {String(m.title)}</span>
                          <StatusBadge status={String(m.status)} />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            ) : (
              <LoadingSpinner />
            )}
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(archiveTarget)}
        title="Archive Asset"
        message={`Archive ${archiveTarget?.asset_code}? Active acquisition sessions for this asset will be stopped.`}
        confirmLabel="Archive"
        onCancel={() => setArchiveTarget(null)}
        onConfirm={() => archiveTarget && archiveMut.mutate(archiveTarget.id)}
      />
    </div>
  );
}
