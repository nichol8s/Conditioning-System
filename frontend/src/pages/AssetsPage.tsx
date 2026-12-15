import React, { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { Archive, Edit3, Plus, Radio, Search } from "lucide-react";
import { apiFetch } from "../api/client";
import { useAppStore } from "../stores/useAppStore";
import type { Asset, Sensor } from "../types";
import { ConfirmModal, EmptyState, ErrorBanner, LoadingState, PageHeader, SectionCard, StatusPill } from "../components/DesignSystem";

type DetailTab = "overview" | "monitoring" | "inspections" | "maintenance" | "history" | "configuration";

export function AssetsPage() {
  const { assetId: routeAssetId } = useParams();
  const qc = useQueryClient();
  const { selectedAssetId, setSelectedAssetId, operatingMode } = useAppStore();

  const [search, setSearch] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editingAsset, setEditingAsset] = useState<Asset | null>(null);
  const [sensorFormOpen, setSensorFormOpen] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState<Asset | null>(null);
  const [detailTab, setDetailTab] = useState<DetailTab>("overview");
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

  const filteredAssets = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return assets;
    return assets.filter(
      (a) =>
        a.asset_code.toLowerCase().includes(q) ||
        a.name.toLowerCase().includes(q) ||
        a.asset_type.toLowerCase().includes(q)
    );
  }, [assets, search]);

  const activeAssetId = routeAssetId ? Number(routeAssetId) : selectedAssetId ?? assets[0]?.id ?? null;

  const { data: detail } = useQuery({
    queryKey: ["asset-detail", activeAssetId],
    queryFn: () =>
      apiFetch<{ asset: Asset; sensors: Sensor[]; maintenance_history: Array<Record<string, unknown>> }>(`/assets/${activeAssetId}`),
    enabled: Boolean(activeAssetId),
  });

  const { data: healthHist = [] } = useQuery({
    queryKey: ["asset-health-hist", activeAssetId, operatingMode],
    queryFn: () => apiFetch<Array<Record<string, unknown>>>(`/health/history?asset_id=${activeAssetId}&data_source=${operatingMode}&limit=25`),
    enabled: Boolean(activeAssetId) && (detailTab === "monitoring" || detailTab === "history"),
  });

  const { data: inspections = [] } = useQuery({
    queryKey: ["asset-inspections", activeAssetId],
    queryFn: () => apiFetch<Array<Record<string, unknown>>>(`/vision/inspections?asset_id=${activeAssetId}&limit=15`),
    enabled: Boolean(activeAssetId) && detailTab === "inspections",
  });

  const saveAssetMut = useMutation({
    mutationFn: () => {
      if (editingAsset) {
        return apiFetch<Asset>(`/assets/${editingAsset.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            name: assetForm.name,
            asset_type: assetForm.asset_type,
            manufacturer: assetForm.manufacturer || null,
            model_number: assetForm.model_number || null,
            serial_number: assetForm.serial_number || null,
            location: assetForm.location || null,
            nominal_rpm: assetForm.nominal_rpm,
            warn_temp_c: assetForm.warn_temp_c,
            max_temp_c: assetForm.max_temp_c,
            warn_vib_rms_g: assetForm.warn_vib_rms_g,
            max_vib_rms_g: assetForm.max_vib_rms_g,
          }),
        });
      }
      return apiFetch<Asset>("/assets", { method: "POST", body: JSON.stringify(assetForm) });
    },
    onSuccess: (saved) => {
      setErrMsg(null);
      setFormOpen(false);
      setEditingAsset(null);
      qc.setQueryData<Asset[]>(["assets"], (old = []) =>
        editingAsset ? old.map((x) => (x.id === saved.id ? saved : x)) : [...old, saved]
      );
      setSelectedAssetId(saved.id);
      qc.invalidateQueries({ queryKey: ["assets"] });
      qc.invalidateQueries({ queryKey: ["asset-detail", saved.id] });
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
      const res = await apiFetch<{ connected: boolean; connection_status: string; error?: string }>(`/sensors/${sensorId}/probe`, { method: "POST" });
      setProbeMsg(
        res.connected
          ? `Sensor #${sensorId} connected (${res.connection_status}).`
          : `Sensor #${sensorId} ${res.connection_status}: ${res.error || "Hardware not connected"}`
      );
      qc.invalidateQueries({ queryKey: ["asset-detail", activeAssetId] });
    } catch (e) {
      setErrMsg((e as Error).message);
    }
  };

  const openEdit = (a: Asset) => {
    setEditingAsset(a);
    setAssetForm({
      asset_code: a.asset_code,
      name: a.name,
      asset_type: a.asset_type,
      manufacturer: a.manufacturer || "",
      model_number: a.model_number || "",
      serial_number: a.serial_number || "",
      location: a.location || "",
      nominal_rpm: a.nominal_rpm,
      warn_temp_c: a.warn_temp_c,
      max_temp_c: a.max_temp_c,
      warn_vib_rms_g: a.warn_vib_rms_g,
      max_vib_rms_g: a.max_vib_rms_g,
      baseline_temp_c: a.baseline_temp_c,
    });
    setFormOpen(true);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="MONITOR // FLEET REGISTRY"
        title="Asset Management"
        description="Search registered machines, configure operating thresholds, assign hardware sensors, and inspect asset-level history."
        actions={
          <button
            type="button"
            onClick={() => {
              setEditingAsset(null);
              setFormOpen(!formOpen);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#00E5B0] hover:bg-[#00cca0] text-black text-xs font-semibold"
          >
            <Plus className="w-4 h-4" /> Register Asset
          </button>
        }
      />

      {errMsg && <ErrorBanner message={errMsg} />}
      {probeMsg && <div className="bg-[#00E5B0]/10 border border-[#00E5B0]/30 text-[#00E5B0] rounded-xl px-4 py-2.5 text-xs">{probeMsg}</div>}

      {formOpen && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveAssetMut.mutate();
          }}
          className="bg-[#111111] border border-[#242424] rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs"
        >
          <div className="sm:col-span-3 font-display text-sm font-semibold text-[#F5F5F5]">
            {editingAsset ? `Edit ${editingAsset.asset_code}` : "Register New Machine"}
          </div>
          <label className="space-y-1">
            <span className="text-[#888888]">Asset Code *</span>
            <input required disabled={Boolean(editingAsset)} value={assetForm.asset_code} onChange={(e) => setAssetForm({ ...assetForm, asset_code: e.target.value })} placeholder="CNC-LATHE-01" className="w-full bg-[#080808] border border-[#242424] rounded-lg px-3 py-2 disabled:opacity-50" />
          </label>
          <label className="space-y-1">
            <span className="text-[#888888]">Asset Name *</span>
            <input required value={assetForm.name} onChange={(e) => setAssetForm({ ...assetForm, name: e.target.value })} placeholder="Spindle Unit A" className="w-full bg-[#080808] border border-[#242424] rounded-lg px-3 py-2" />
          </label>
          <label className="space-y-1">
            <span className="text-[#888888]">Type *</span>
            <input required value={assetForm.asset_type} onChange={(e) => setAssetForm({ ...assetForm, asset_type: e.target.value })} className="w-full bg-[#080808] border border-[#242424] rounded-lg px-3 py-2" />
          </label>
          <label className="space-y-1">
            <span className="text-[#888888]">Manufacturer</span>
            <input value={assetForm.manufacturer} onChange={(e) => setAssetForm({ ...assetForm, manufacturer: e.target.value })} className="w-full bg-[#080808] border border-[#242424] rounded-lg px-3 py-2" />
          </label>
          <label className="space-y-1">
            <span className="text-[#888888]">Model</span>
            <input value={assetForm.model_number} onChange={(e) => setAssetForm({ ...assetForm, model_number: e.target.value })} className="w-full bg-[#080808] border border-[#242424] rounded-lg px-3 py-2" />
          </label>
          <label className="space-y-1">
            <span className="text-[#888888]">Nominal RPM</span>
            <input type="number" value={assetForm.nominal_rpm} onChange={(e) => setAssetForm({ ...assetForm, nominal_rpm: Number(e.target.value) })} className="w-full bg-[#080808] border border-[#242424] rounded-lg px-3 py-2 font-mono" />
          </label>
          <label className="space-y-1">
            <span className="text-[#888888]">Warn / Max Temp (°C)</span>
            <div className="flex gap-2">
              <input type="number" value={assetForm.warn_temp_c} onChange={(e) => setAssetForm({ ...assetForm, warn_temp_c: Number(e.target.value) })} className="w-1/2 bg-[#080808] border border-[#242424] rounded-lg px-2 py-2 font-mono" />
              <input type="number" value={assetForm.max_temp_c} onChange={(e) => setAssetForm({ ...assetForm, max_temp_c: Number(e.target.value) })} className="w-1/2 bg-[#080808] border border-[#242424] rounded-lg px-2 py-2 font-mono" />
            </div>
          </label>
          <label className="space-y-1">
            <span className="text-[#888888]">Warn / Max Vib RMS (g)</span>
            <div className="flex gap-2">
              <input type="number" step="0.1" value={assetForm.warn_vib_rms_g} onChange={(e) => setAssetForm({ ...assetForm, warn_vib_rms_g: Number(e.target.value) })} className="w-1/2 bg-[#080808] border border-[#242424] rounded-lg px-2 py-2 font-mono" />
              <input type="number" step="0.1" value={assetForm.max_vib_rms_g} onChange={(e) => setAssetForm({ ...assetForm, max_vib_rms_g: Number(e.target.value) })} className="w-1/2 bg-[#080808] border border-[#242424] rounded-lg px-2 py-2 font-mono" />
            </div>
          </label>
          <div className="sm:col-span-3 flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setFormOpen(false)} className="px-3.5 py-2 rounded-lg border border-[#242424]">Cancel</button>
            <button type="submit" disabled={saveAssetMut.isPending} className="px-4 py-2 rounded-lg bg-[#00E5B0] hover:bg-[#00cca0] text-black font-semibold">
              {saveAssetMut.isPending ? "Saving..." : "Save Asset"}
            </button>
          </div>
        </form>
      )}

      {isLoading ? (
        <LoadingState />
      ) : assets.length === 0 ? (
        <EmptyState title="No Machines Registered" description="Register your first asset above to configure sensors, operating limits, and condition monitoring." />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left Fleet List + Search */}
          <div className="lg:col-span-4 space-y-3">
            <div className="flex items-center gap-2 bg-[#111111] border border-[#242424] rounded-xl px-3 py-2">
              <Search className="w-4 h-4 text-[#737373]" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search machines..."
                className="flex-1 bg-transparent text-xs text-[#F5F5F5] placeholder-[#666666] focus:outline-none"
              />
            </div>

            <div className="space-y-2">
              {filteredAssets.map((a) => (
                <div
                  key={a.id}
                  onClick={() => setSelectedAssetId(a.id)}
                  className={`p-3.5 rounded-xl border cursor-pointer transition-colors ${
                    a.id === activeAssetId ? "bg-[#111111] border-[#00E5B0]/50" : "bg-[#111111] border-[#242424] hover:border-[#363636]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-[#00E5B0]">{a.asset_code}</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-label={`Edit ${a.asset_code}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          openEdit(a);
                        }}
                        className="p-1 text-[#737373] hover:text-[#F5F5F5]"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Archive ${a.asset_code}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setArchiveTarget(a);
                        }}
                        className="p-1 text-[#737373] hover:text-[#FF4545]"
                      >
                        <Archive className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="font-display text-sm font-semibold text-[#F5F5F5] mt-1">{a.name}</div>
                  <div className="text-[11px] text-[#737373] mt-0.5">{a.asset_type} &bull; {a.nominal_rpm} RPM</div>
                </div>
              ))}
            </div>
          </div>

          {/* Right Asset Detail with Contextual Tabs */}
          <div className="lg:col-span-8">
            {detail ? (
              <SectionCard
                title={`${detail.asset.asset_code} — ${detail.asset.name}`}
                subtitle={`${detail.asset.manufacturer || "Generic"} ${detail.asset.model_number || ""} • Location: ${detail.asset.location || "Unassigned"}`}
                right={
                  <button
                    type="button"
                    onClick={() => setSensorFormOpen(!sensorFormOpen)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#161616] border border-[#242424] hover:border-[#363636] text-xs font-medium"
                  >
                    <Plus className="w-3.5 h-3.5 text-[#00E5B0]" /> Assign Sensor
                  </button>
                }
              >
                {/* Contextual Detail Tabs */}
                <div className="flex flex-wrap gap-1 border-b border-[#242424] pb-3 mb-4 text-xs">
                  {(["overview", "monitoring", "inspections", "maintenance", "history", "configuration"] as DetailTab[]).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setDetailTab(tab)}
                      className={`px-3 py-1.5 rounded-lg capitalize font-medium transition-colors ${
                        detailTab === tab ? "bg-[#00E5B0]/15 text-[#00E5B0]" : "text-[#888888] hover:text-[#F5F5F5]"
                      }`}
                    >
                      {tab}
                    </button>
                  ))}
                </div>

                {sensorFormOpen && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      createSensorMut.mutate();
                    }}
                    className="mb-4 bg-[#080808] border border-[#242424] rounded-xl p-3.5 grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs"
                  >
                    <input required placeholder="Sensor Code (SIM-01)" value={sensorForm.sensor_code} onChange={(e) => setSensorForm({ ...sensorForm, sensor_code: e.target.value })} className="bg-[#111111] border border-[#242424] rounded-lg px-2.5 py-1.5" />
                    <input required placeholder="Sensor Name" value={sensorForm.name} onChange={(e) => setSensorForm({ ...sensorForm, name: e.target.value })} className="bg-[#111111] border border-[#242424] rounded-lg px-2.5 py-1.5" />
                    <select value={sensorForm.protocol} onChange={(e) => setSensorForm({ ...sensorForm, protocol: e.target.value })} className="bg-[#111111] border border-[#242424] rounded-lg px-2.5 py-1.5">
                      <option value="simulation">Simulation</option>
                      <option value="serial">Serial (USB/ADXL345)</option>
                      <option value="mqtt">MQTT Gateway</option>
                      <option value="camera">USB Camera</option>
                    </select>
                    {sensorForm.protocol === "serial" && (
                      <>
                        <input placeholder="COM3" value={sensorForm.port} onChange={(e) => setSensorForm({ ...sensorForm, port: e.target.value })} className="bg-[#111111] border border-[#242424] rounded-lg px-2.5 py-1.5" />
                        <input type="number" placeholder="115200" value={sensorForm.baudrate} onChange={(e) => setSensorForm({ ...sensorForm, baudrate: Number(e.target.value) })} className="bg-[#111111] border border-[#242424] rounded-lg px-2.5 py-1.5" />
                      </>
                    )}
                    {sensorForm.protocol === "mqtt" && (
                      <>
                        <input placeholder="Broker Host" value={sensorForm.broker_host} onChange={(e) => setSensorForm({ ...sensorForm, broker_host: e.target.value })} className="bg-[#111111] border border-[#242424] rounded-lg px-2.5 py-1.5" />
                        <input placeholder="Topic" value={sensorForm.topic} onChange={(e) => setSensorForm({ ...sensorForm, topic: e.target.value })} className="bg-[#111111] border border-[#242424] rounded-lg px-2.5 py-1.5" />
                      </>
                    )}
                    <button type="submit" className="px-3 py-1.5 rounded-lg bg-[#00E5B0] hover:bg-[#00cca0] text-black font-semibold">Add Sensor</button>
                  </form>
                )}

                {detailTab === "overview" && (
                  <div className="space-y-4 text-xs">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div className="bg-[#080808] p-3 rounded-xl border border-[#242424]">
                        <div className="text-[#737373]">Nominal RPM</div>
                        <div className="font-mono text-base font-bold mt-0.5">{detail.asset.nominal_rpm}</div>
                      </div>
                      <div className="bg-[#080808] p-3 rounded-xl border border-[#242424]">
                        <div className="text-[#737373]">Temp Limits</div>
                        <div className="font-mono text-base font-bold mt-0.5">{detail.asset.warn_temp_c}/{detail.asset.max_temp_c} °C</div>
                      </div>
                      <div className="bg-[#080808] p-3 rounded-xl border border-[#242424]">
                        <div className="text-[#737373]">Vib RMS Limits</div>
                        <div className="font-mono text-base font-bold mt-0.5">{detail.asset.warn_vib_rms_g}/{detail.asset.max_vib_rms_g} g</div>
                      </div>
                      <div className="bg-[#080808] p-3 rounded-xl border border-[#242424]">
                        <div className="text-[#737373]">Assigned Sensors</div>
                        <div className="font-mono text-base font-bold mt-0.5">{detail.sensors.length}</div>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="font-mono text-[11px] uppercase tracking-wider text-[#888888] flex items-center gap-1.5">
                        <Radio className="w-3.5 h-3.5 text-[#00E5B0]" /> Sensor Endpoints
                      </div>
                      {detail.sensors.length === 0 ? (
                        <div className="text-[#737373]">No sensors assigned yet.</div>
                      ) : (
                        detail.sensors.map((s) => (
                          <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-[#080808] border border-[#242424]">
                            <div>
                              <div className="font-semibold text-[#F5F5F5]">{s.sensor_code} — {s.name}</div>
                              <div className="text-[#737373]">{s.protocol} &bull; {s.sampling_rate_hz} Hz &bull; {s.unit}</div>
                            </div>
                            <div className="flex items-center gap-2">
                              <StatusPill status={s.connection_status} />
                              <button type="button" onClick={() => handleProbe(s.id)} className="px-2.5 py-1 rounded-lg bg-[#161616] border border-[#242424] hover:border-[#363636]">
                                Probe
                              </button>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}

                {detailTab === "monitoring" && (
                  <div className="space-y-3 text-xs">
                    <div className="flex justify-between items-center">
                      <span className="text-[#888888]">Recent health assessments ({operatingMode})</span>
                      <Link to="/studio/monitoring" className="text-[#00E5B0] hover:underline">Open Full Workspace</Link>
                    </div>
                    {healthHist.length === 0 ? (
                      <div className="text-[#737373]">No monitoring assessments recorded for '{operatingMode}'.</div>
                    ) : (
                      healthHist.slice(-5).reverse().map((h) => (
                        <div key={String(h.id)} className="p-2.5 rounded-lg bg-[#080808] border border-[#242424] flex justify-between">
                          <span className="font-mono">{new Date(String(h.timestamp)).toLocaleString()}</span>
                          <span>Score: {String(h.overall_score ?? "—")} ({String(h.condition_category)})</span>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {detailTab === "inspections" && (
                  <div className="space-y-2 text-xs">
                    {inspections.length === 0 ? (
                      <div className="text-[#737373]">No vision inspections recorded for this machine.</div>
                    ) : (
                      inspections.map((i) => (
                        <div key={String(i.id)} className="p-2.5 rounded-lg bg-[#080808] border border-[#242424] flex justify-between">
                          <span>{String(i.image_filename)}</span>
                          <StatusPill status={String(i.predicted_class)} />
                        </div>
                      ))
                    )}
                  </div>
                )}

                {detailTab === "maintenance" && (
                  <div className="space-y-2 text-xs">
                    {detail.maintenance_history.length === 0 ? (
                      <div className="text-[#737373]">No maintenance records yet.</div>
                    ) : (
                      detail.maintenance_history.map((m, idx) => (
                        <div key={idx} className="p-2.5 rounded-lg bg-[#080808] border border-[#242424] flex justify-between">
                          <span>{String(m.work_order_code)} — {String(m.title)}</span>
                          <StatusPill status={String(m.status)} />
                        </div>
                      ))
                    )}
                  </div>
                )}

                {detailTab === "history" && (
                  <div className="space-y-2 text-xs">
                    {healthHist.length === 0 ? (
                      <div className="text-[#737373]">No historical records available.</div>
                    ) : (
                      healthHist.map((h) => (
                        <div key={String(h.id)} className="p-2 rounded bg-[#080808] border border-[#242424] flex justify-between font-mono">
                          <span>{String(h.timestamp)}</span>
                          <span>{String(h.condition_category)}</span>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {detailTab === "configuration" && (
                  <div className="space-y-3 text-xs">
                    <div className="grid grid-cols-2 gap-3 bg-[#080808] p-3 rounded-xl border border-[#242424]">
                      <div>Baseline Temp: <strong className="font-mono">{detail.asset.baseline_temp_c} °C</strong></div>
                      <div>Serial Number: <strong className="font-mono">{detail.asset.serial_number || "N/A"}</strong></div>
                    </div>
                    <button type="button" onClick={() => openEdit(detail.asset)} className="px-3.5 py-2 rounded-lg bg-[#161616] border border-[#242424] hover:border-[#363636]">
                      Edit Thresholds &amp; Metadata
                    </button>
                  </div>
                )}
              </SectionCard>
            ) : (
              <LoadingState />
            )}
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(archiveTarget)}
        title="Archive Machine"
        message={`Archive ${archiveTarget?.asset_code}? Active acquisition sessions for this asset will be stopped.`}
        confirmLabel="Archive"
        onCancel={() => setArchiveTarget(null)}
        onConfirm={() => archiveTarget && archiveMut.mutate(archiveTarget.id)}
      />
    </div>
  );
}
