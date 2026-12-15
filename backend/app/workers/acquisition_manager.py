"""
Acquisition & WebSocket Streaming Manager.

Coordinates active Live, Simulation, and Replay sessions per asset, enforces
strict mode isolation, runs real DSP + ML inference on buffered windows,
handles backpressure and WebSocket heartbeats, and persists readings/assessments.
"""

from __future__ import annotations

import asyncio
import math
import uuid
from collections import defaultdict, deque
from datetime import datetime, timedelta, timezone
from typing import Any, Optional

from fastapi import WebSocket

from app.alerts.engine import reset_alert_persistence, trigger_or_update_alert
from app.core.config import get_settings
from app.core.logging import get_logger
from app.database.models import (
    AcquisitionSession,
    Asset,
    ExtractedFeature,
    HealthAssessment,
    Prediction,
    Sensor,
    SensorReading,
    SignalWindow,
    SimulationSession,
)
from app.database.session import db_session
from app.ml.anomaly.engine import detect_anomaly
from app.ml.fusion.engine import fuse_modalities
from app.ml.thermal.engine import analyze_thermal
from app.ml.vibration.engine import features_from_signal_analysis, predict_vibration_condition
from app.sensors.adapters import (
    CsvReplayAdapter,
    MqttSensorAdapter,
    SerialSensorAdapter,
    SimulationSensorAdapter,
)
from app.sensors.base import SensorAdapter, SensorMeasurement
from app.signal_processing.engine import analyze_signal_window

logger = get_logger(__name__)


class WebSocketHub:
    """Manages per-asset WebSocket subscribers with bounded outbound queues."""

    def __init__(self) -> None:
        self._clients: dict[int, dict[str, asyncio.Queue[dict[str, Any]]]] = defaultdict(dict)
        self._lock = asyncio.Lock()

    async def register(self, asset_id: int, client_id: str) -> asyncio.Queue[dict[str, Any]]:
        async with self._lock:
            # Replace any stale queue for the same client_id to prevent duplicate streams
            q: asyncio.Queue[dict[str, Any]] = asyncio.Queue(maxsize=32)
            self._clients[asset_id][client_id] = q
            return q

    async def unregister(self, asset_id: int, client_id: str) -> None:
        async with self._lock:
            if asset_id in self._clients:
                self._clients[asset_id].pop(client_id, None)

    async def broadcast(self, asset_id: int, message: dict[str, Any]) -> None:
        async with self._lock:
            queues = list(self._clients.get(asset_id, {}).values())
        for q in queues:
            if q.full():
                try:
                    q.get_nowait()  # Drop oldest frame under backpressure
                except asyncio.QueueEmpty:
                    pass
            try:
                q.put_nowait(message)
            except asyncio.QueueFull:
                pass


ws_hub = WebSocketHub()


class ActiveSessionRuntime:
    def __init__(
        self,
        session_db_id: int,
        session_uid: str,
        asset_id: int,
        sensor_id: Optional[int],
        data_source: str,
        adapter: SensorAdapter,
        rpm: float = 1800.0,
        speed_multiplier: float = 1.0,
        sim_db_id: Optional[int] = None,
    ) -> None:
        self.session_db_id = session_db_id
        self.session_uid = session_uid
        self.asset_id = asset_id
        self.sensor_id = sensor_id
        self.data_source = data_source
        self.adapter = adapter
        self.rpm = rpm
        self.speed_multiplier = speed_multiplier
        self.sim_db_id = sim_db_id
        self.paused = False
        self.stop_requested = False
        self.task: Optional[asyncio.Task] = None
        self.seq_counter = 0
        self.window_x: deque[float] = deque(maxlen=2048)
        self.window_y: deque[float] = deque(maxlen=2048)
        self.window_z: deque[float] = deque(maxlen=2048)
        self.temp_history: deque[float] = deque(maxlen=120)
        self.temp_ts_s: deque[float] = deque(maxlen=120)
        self.elapsed_s = 0.0
        self.latest_snapshot: dict[str, Any] = {}


class AcquisitionManager:
    def __init__(self) -> None:
        # One active acquisition runtime per asset_id (enforces clean mode switching)
        self._sessions: dict[int, ActiveSessionRuntime] = {}
        self._lock = asyncio.Lock()

    def get_runtime(self, asset_id: int) -> Optional[ActiveSessionRuntime]:
        return self._sessions.get(asset_id)

    def list_active(self) -> list[dict[str, Any]]:
        return [
            {
                "asset_id": rt.asset_id,
                "session_id": rt.session_db_id,
                "session_uid": rt.session_uid,
                "data_source": rt.data_source,
                "paused": rt.paused,
                "config": {**vars(rt.adapter.sim_cfg), "speed_multiplier": rt.speed_multiplier}
                if isinstance(rt.adapter, SimulationSensorAdapter) else None,
                "elapsed_s": round(rt.elapsed_s, 2),
                "status": rt.adapter.get_status().connection_status,
            }
            for rt in self._sessions.values()
        ]

    async def stop_asset_session(self, asset_id: int) -> bool:
        async with self._lock:
            rt = self._sessions.pop(asset_id, None)
        if rt is None:
            return False
        rt.stop_requested = True
        if rt.task and not rt.task.done():
            rt.task.cancel()
            try:
                await rt.task
            except asyncio.CancelledError:
                pass
        rt.adapter.release()
        with db_session() as db:
            sess = db.query(AcquisitionSession).filter(AcquisitionSession.id == rt.session_db_id).first()
            if sess and sess.status not in ("stopped", "error"):
                sess.status = "stopped"
                sess.ended_at = datetime.now(timezone.utc)
            if rt.sim_db_id:
                sim = db.query(SimulationSession).filter(SimulationSession.id == rt.sim_db_id).first()
                if sim:
                    sim.status = "stopped"
                    sim.elapsed_s = rt.elapsed_s
            if rt.sensor_id:
                sensor = db.query(Sensor).filter(Sensor.id == rt.sensor_id).first()
                if sensor:
                    sensor.connection_status = "disconnected"
                    sensor.data_quality = "unavailable"
            db.commit()
        return True

    async def shutdown_all(self) -> None:
        for asset_id in list(self._sessions.keys()):
            await self.stop_asset_session(asset_id)

    async def start_simulation(
        self,
        asset_id: int,
        sensor_id: Optional[int],
        params: dict[str, Any],
    ) -> dict[str, Any]:
        await self.stop_asset_session(asset_id)
        session_uid = f"SIM-{uuid.uuid4().hex[:10].upper()}"

        adapter = SimulationSensorAdapter(
            asset_id=asset_id,
            sensor_id=sensor_id or 0,
            config=params,
            sampling_rate_hz=float(params.get("sampling_rate_hz", 1000.0)),
            unit="g",
        )
        if not adapter.connect():
            raise ValueError(adapter.get_status().last_error or "Invalid simulation config")

        with db_session() as db:
            acq = AcquisitionSession(
                session_uid=session_uid,
                asset_id=asset_id,
                sensor_id=sensor_id,
                data_source="simulation",
                status="running",
                config_json=params,
            )
            db.add(acq)
            db.flush()

            sim = SimulationSession(
                acquisition_session_id=acq.id,
                asset_id=asset_id,
                scenario=params["scenario"],
                rpm=params["rpm"],
                sampling_rate_hz=params["sampling_rate_hz"],
                duration_s=params["duration_s"],
                load_pct=params["load_pct"],
                fault_severity=params["fault_severity"],
                noise_level=params["noise_level"],
                ambient_temp_c=params["ambient_temp_c"],
                sensor_drift=params["sensor_drift"],
                seed=params["seed"],
                speed_multiplier=params.get("speed_multiplier", 1.0),
                status="running",
            )
            db.add(sim)
            if sensor_id:
                sensor = db.query(Sensor).filter(Sensor.id == sensor_id).first()
                if sensor:
                    sensor.connection_status = "simulated"
                    sensor.data_quality = "ok"
            db.commit()
            acq_id = acq.id
            sim_id = sim.id

        rt = ActiveSessionRuntime(
            session_db_id=acq_id,
            session_uid=session_uid,
            asset_id=asset_id,
            sensor_id=sensor_id,
            data_source="simulation",
            adapter=adapter,
            rpm=float(params["rpm"]),
            speed_multiplier=float(params.get("speed_multiplier", 1.0)),
            sim_db_id=sim_id,
        )
        async with self._lock:
            self._sessions[asset_id] = rt
        rt.task = asyncio.create_task(self._run_loop(rt, duration_s=float(params["duration_s"])))
        return {"session_id": acq_id, "simulation_id": sim_id, "session_uid": session_uid, "status": "running"}

    async def start_live(self, asset_id: int, sensor_id: int) -> dict[str, Any]:
        await self.stop_asset_session(asset_id)
        with db_session() as db:
            sensor = db.query(Sensor).filter(Sensor.id == sensor_id, Sensor.asset_id == asset_id).first()
            asset = db.query(Asset).filter(Asset.id == asset_id).first()
            if not sensor or not asset:
                raise ValueError("Asset or sensor not found")
            protocol = sensor.protocol
            cfg = dict(sensor.config_json)
            fs = float(sensor.sampling_rate_hz)
            unit = sensor.unit
            offset = sensor.calibration_offset
            scale = sensor.calibration_scale
            rpm = asset.nominal_rpm

        if protocol == "serial":
            adapter: SensorAdapter = SerialSensorAdapter(
                asset_id, sensor_id, cfg, sampling_rate_hz=fs, unit=unit, calibration_offset=offset, calibration_scale=scale
            )
        elif protocol == "mqtt":
            adapter = MqttSensorAdapter(
                asset_id, sensor_id, cfg, sampling_rate_hz=fs, unit=unit, calibration_offset=offset, calibration_scale=scale
            )
        else:
            raise ValueError(f"Protocol '{protocol}' cannot be started in Live Mode; configure serial or mqtt sensor.")

        connected = adapter.connect()
        st = adapter.get_status()

        with db_session() as db:
            sensor = db.query(Sensor).filter(Sensor.id == sensor_id).first()
            if sensor:
                sensor.connection_status = st.connection_status
                sensor.data_quality = st.data_quality
                sensor.last_error = st.last_error
            if not connected:
                db.commit()
                return {
                    "connected": False,
                    "connection_status": "disconnected",
                    "data_quality": "unavailable",
                    "error": st.last_error or "Hardware unavailable",
                }
            session_uid = f"LIVE-{uuid.uuid4().hex[:10].upper()}"
            acq = AcquisitionSession(
                session_uid=session_uid,
                asset_id=asset_id,
                sensor_id=sensor_id,
                data_source="live",
                status="running",
                config_json={"protocol": protocol, **cfg},
            )
            db.add(acq)
            db.commit()
            acq_id = acq.id

        rt = ActiveSessionRuntime(
            session_db_id=acq_id,
            session_uid=session_uid,
            asset_id=asset_id,
            sensor_id=sensor_id,
            data_source="live",
            adapter=adapter,
            rpm=rpm,
        )
        async with self._lock:
            self._sessions[asset_id] = rt
        rt.task = asyncio.create_task(self._run_loop(rt))
        return {"connected": True, "session_id": acq_id, "session_uid": session_uid, "connection_status": "connected"}

    async def start_replay(
        self,
        asset_id: int,
        dataframe: Any,
        column_mapping: dict[str, str],
        sampling_rate_hz: float,
        playback_speed: float,
        unit: str,
        dataset_name: str,
    ) -> dict[str, Any]:
        await self.stop_asset_session(asset_id)
        session_uid = f"RPL-{uuid.uuid4().hex[:10].upper()}"
        adapter = CsvReplayAdapter(
            asset_id=asset_id,
            sensor_id=0,
            config={"dataset_name": dataset_name},
            dataframe=dataframe,
            column_mapping=column_mapping,
            sampling_rate_hz=sampling_rate_hz,
            unit=unit,
        )
        if not adapter.connect():
            raise ValueError(adapter.get_status().last_error or "Invalid replay configuration")

        with db_session() as db:
            asset = db.query(Asset).filter(Asset.id == asset_id).first()
            rpm = asset.nominal_rpm if asset else 1800.0
            acq = AcquisitionSession(
                session_uid=session_uid,
                asset_id=asset_id,
                sensor_id=None,
                data_source="replay",
                status="running",
                config_json={"dataset_name": dataset_name, "column_mapping": column_mapping},
            )
            db.add(acq)
            db.commit()
            acq_id = acq.id

        rt = ActiveSessionRuntime(
            session_db_id=acq_id,
            session_uid=session_uid,
            asset_id=asset_id,
            sensor_id=None,
            data_source="replay",
            adapter=adapter,
            rpm=rpm,
            speed_multiplier=playback_speed,
        )
        async with self._lock:
            self._sessions[asset_id] = rt
        rt.task = asyncio.create_task(self._run_loop(rt))
        return {"session_id": acq_id, "session_uid": session_uid, "status": "running", "total_rows": len(dataframe)}

    def pause(self, asset_id: int) -> bool:
        rt = self._sessions.get(asset_id)
        if not rt:
            return False
        rt.paused = True
        with db_session() as db:
            sess = db.query(AcquisitionSession).filter(AcquisitionSession.id == rt.session_db_id).first()
            if sess:
                sess.status = "paused"
            if rt.sim_db_id:
                sim = db.query(SimulationSession).filter(SimulationSession.id == rt.sim_db_id).first()
                if sim:
                    sim.status = "paused"
            db.commit()
        return True

    def resume(self, asset_id: int) -> bool:
        rt = self._sessions.get(asset_id)
        if not rt:
            return False
        rt.paused = False
        with db_session() as db:
            sess = db.query(AcquisitionSession).filter(AcquisitionSession.id == rt.session_db_id).first()
            if sess:
                sess.status = "running"
            if rt.sim_db_id:
                sim = db.query(SimulationSession).filter(SimulationSession.id == rt.sim_db_id).first()
                if sim:
                    sim.status = "running"
            db.commit()
        return True

    def update_simulation_params(self, asset_id: int, updates: dict[str, Any]) -> bool:
        rt = self._sessions.get(asset_id)
        if not rt or not isinstance(rt.adapter, SimulationSensorAdapter):
            return False
        cfg = rt.adapter.sim_cfg
        for k, v in updates.items():
            if v is None:
                continue
            if k == "speed_multiplier":
                rt.speed_multiplier = float(v)
            elif hasattr(cfg, k):
                setattr(cfg, k, v)
                if k == "rpm":
                    rt.rpm = float(v)
        if rt.sim_db_id:
            with db_session() as db:
                sim = db.query(SimulationSession).filter(SimulationSession.id == rt.sim_db_id).first()
                if sim:
                    for k, v in updates.items():
                        if v is not None and hasattr(sim, k):
                            setattr(sim, k, v)
                    db.commit()
        return True

    async def _run_loop(self, rt: ActiveSessionRuntime, duration_s: Optional[float] = None) -> None:
        tick_interval = 0.4
        try:
            while not rt.stop_requested:
                if rt.paused:
                    await asyncio.sleep(0.2)
                    continue

                if duration_s is not None and rt.elapsed_s >= duration_s:
                    break

                batch_size = 250 if rt.data_source == "simulation" else 64
                if rt.data_source == "simulation":
                    remaining = (duration_s - rt.elapsed_s) * rt.adapter.sampling_rate_hz
                    if remaining < 0.5:
                        break
                    batch_size = min(batch_size, round(remaining))
                    tick_interval = batch_size / rt.adapter.sampling_rate_hz
                measurements = rt.adapter.read(max_samples=batch_size)
                if not measurements:
                    if isinstance(rt.adapter, CsvReplayAdapter):
                        break
                    await asyncio.sleep(tick_interval / max(rt.speed_multiplier, 0.25))
                    continue

                self._process_batch(rt, measurements)
                await ws_hub.broadcast(
                    rt.asset_id,
                    {
                        "event_type": "telemetry_frame",
                        "schema_version": "2.0",
                        "asset_id": rt.asset_id,
                        "session_id": rt.session_db_id,
                        "timestamp": datetime.now(timezone.utc).isoformat(),
                        "sequence_number": rt.seq_counter,
                        "data_source": rt.data_source,
                        "payload": rt.latest_snapshot,
                    },
                )
                rt.seq_counter += 1
                rt.elapsed_s += len(measurements) / max(rt.adapter.sampling_rate_hz, 1.0)
                await asyncio.sleep(max(0.005, tick_interval / max(rt.speed_multiplier, 0.25)))
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            logger.exception("Acquisition loop failed for asset %s", rt.asset_id)
            with db_session() as db:
                sess = db.query(AcquisitionSession).filter(AcquisitionSession.id == rt.session_db_id).first()
                if sess:
                    sess.status = "error"
                    sess.ended_at = datetime.now(timezone.utc)
                    db.commit()
        finally:
            await ws_hub.broadcast(rt.asset_id, {
                "event_type": "session_ended", "session_id": rt.session_db_id,
                "asset_id": rt.asset_id, "data_source": rt.data_source,
                "timestamp": datetime.now(timezone.utc).isoformat(),
            })
            if not rt.stop_requested:
                # Natural completion (e.g. simulation duration reached or CSV replay finished)
                rt.adapter.release()
                async with self._lock:
                    if self._sessions.get(rt.asset_id) is rt:
                        self._sessions.pop(rt.asset_id, None)
                with db_session() as db:
                    sess = db.query(AcquisitionSession).filter(AcquisitionSession.id == rt.session_db_id).first()
                    if sess and sess.status == "running":
                        sess.status = "stopped"
                        sess.ended_at = datetime.now(timezone.utc)
                    if rt.sim_db_id:
                        sim = db.query(SimulationSession).filter(SimulationSession.id == rt.sim_db_id).first()
                        if sim and sim.status == "running":
                            sim.status = "stopped"
                            sim.elapsed_s = rt.elapsed_s
                    db.commit()

    def _process_batch(self, rt: ActiveSessionRuntime, batch: list[SensorMeasurement]) -> None:
        settings = get_settings()
        disconnected = all(m.quality_flag == "disconnected" or (m.x is None and m.temperature_c is None) for m in batch)
        valid_vib = [m for m in batch if m.x is not None and math.isfinite(m.x) and m.quality_flag not in ("disconnected", "missing")]
        valid_temps = [m.temperature_c for m in batch if m.temperature_c is not None and math.isfinite(m.temperature_c)]

        if disconnected:
            # A new FFT window must never bridge a disconnected interval.
            rt.window_x.clear()
            rt.window_y.clear()
            rt.window_z.clear()
            rt.temp_history.clear()
            rt.temp_ts_s.clear()
        for m in valid_vib:
            rt.window_x.append(float(m.x))
            rt.window_y.append(float(m.y if m.y is not None else 0.0))
            rt.window_z.append(float(m.z if m.z is not None else 0.0))

        for t_val in valid_temps:
            rt.temp_history.append(float(t_val))
            rt.temp_ts_s.append(rt.elapsed_s)

        # Downsample persisted readings (keep up to 25 representative points per batch to bound SQLite size)
        stride = max(1, len(batch) // 25)
        sampled_rows = batch[::stride]

        with db_session() as db:
            asset = db.query(Asset).filter(Asset.id == rt.asset_id).first()
            if not asset:
                return

            sess = db.query(AcquisitionSession).filter(AcquisitionSession.id == rt.session_db_id).first()
            if sess:
                sess.sample_count += len(batch)

            if rt.sensor_id:
                sensor = db.query(Sensor).filter(Sensor.id == rt.sensor_id).first()
                if sensor:
                    sensor.connection_status = "disconnected" if disconnected else ("simulated" if rt.data_source == "simulation" else "connected")
                    sensor.data_quality = "unavailable" if disconnected else batch[-1].quality_flag
                    sensor.last_seen_at = datetime.now(timezone.utc)

            for m in sampled_rows:
                db.add(
                    SensorReading(
                        session_id=rt.session_db_id,
                        asset_id=rt.asset_id,
                        sensor_id=rt.sensor_id,
                        sequence_number=m.sequence_number,
                        timestamp=m.timestamp,
                        data_source=m.data_source,
                        unit=m.unit,
                        sampling_rate_hz=m.sampling_rate_hz,
                        x=m.x,
                        y=m.y,
                        z=m.z,
                        magnitude=m.magnitude,
                        temperature_c=m.temperature_c,
                        quality_flag=m.quality_flag,
                        calibration_applied=True,
                    )
                )

            # Enforce rolling raw retention policy on old readings
            cutoff = datetime.now(timezone.utc) - timedelta(hours=settings.raw_retention_hours)
            db.query(SensorReading).filter(SensorReading.created_at < cutoff).delete()

            if disconnected:
                fusion = fuse_modalities(sensor_available=False)
                db.add(
                    HealthAssessment(
                        asset_id=rt.asset_id,
                        session_id=rt.session_db_id,
                        data_source=rt.data_source,
                        overall_score=None,
                        condition_category="unknown",
                        available_modalities_json=[],
                        missing_modalities_json=["vibration", "vision", "thermal", "anomaly"],
                        data_coverage=0.0,
                        confidence=None,
                        contributing_factors_json={},
                        critical_warnings_json=fusion["critical_warnings"],
                        override_triggered=False,
                        model_versions_json={},
                    )
                )
                trigger_or_update_alert(
                    db,
                    asset_id=rt.asset_id,
                    sensor_id=rt.sensor_id,
                    session_id=rt.session_db_id,
                    category="sensor_disconnection",
                    severity="critical",
                    title="Sensor Disconnected / Unavailable",
                    message="No valid sensor measurements received; stale data withheld.",
                    data_source=rt.data_source,
                )
                db.commit()
                rt.latest_snapshot = {
                    "connection_status": "disconnected",
                    "data_quality": "unavailable",
                    "waveform": [],
                    "health": fusion,
                }
                return

            reset_alert_persistence(rt.asset_id, rt.data_source, "sensor_disconnection")

            analysis = None
            vib_pred = None
            anom_res = None
            therm_res = None

            if len(rt.window_x) >= 128:
                analysis = analyze_signal_window(
                    x=list(rt.window_x)[-512:],
                    y=list(rt.window_y)[-512:],
                    z=list(rt.window_z)[-512:],
                    sampling_rate_hz=rt.adapter.sampling_rate_hz,
                    rpm=rt.rpm,
                    window_function="hann",
                )
                tf = analysis["time_features"]
                ff = analysis["frequency_features"]

                win_row = SignalWindow(
                    session_id=rt.session_db_id,
                    asset_id=rt.asset_id,
                    sensor_id=rt.sensor_id,
                    data_source=rt.data_source,
                    window_start=batch[0].timestamp,
                    window_end=batch[-1].timestamp,
                    sampling_rate_hz=rt.adapter.sampling_rate_hz,
                    sample_count=analysis["sample_count"],
                    window_function="hann",
                    summary_json={"rms": tf["rms"], "dominant_freq_hz": ff["dominant_freq_hz"]},
                )
                db.add(win_row)
                db.flush()

                db.add(
                    ExtractedFeature(
                        window_id=win_row.id,
                        asset_id=rt.asset_id,
                        data_source=rt.data_source,
                        rms_g=tf["rms"],
                        peak_g=tf["peak_amplitude"],
                        velocity_rms_mms=tf["velocity_rms_mms"],
                        kurtosis=tf["kurtosis"],
                        crest_factor=tf["crest_factor"],
                        dominant_freq_hz=ff["dominant_freq_hz"],
                        time_features_json=tf,
                        freq_features_json=ff,
                    )
                )

                ml_feats = features_from_signal_analysis(analysis, rpm=rt.rpm)
                vib_pred = predict_vibration_condition(db, ml_feats)
                anom_res = detect_anomaly(db, ml_feats)

                if vib_pred.get("available"):
                    db.add(
                        Prediction(
                            asset_id=rt.asset_id,
                            session_id=rt.session_db_id,
                            model_version_id=vib_pred.get("model_version_id"),
                            data_source=rt.data_source,
                            modality="vibration",
                            predicted_class=vib_pred["predicted_class"],
                            confidence=vib_pred.get("confidence"),
                            probabilities_json=vib_pred.get("probabilities", {}),
                            ood_detected=vib_pred.get("ood_detected", False),
                            abstained=vib_pred.get("abstained", False),
                            input_summary_json=ml_feats,
                            explanation_json={"top_deviating_features": vib_pred.get("top_deviating_features", [])},
                        )
                    )

                if tf["rms"] >= asset.max_vib_rms_g:
                    trigger_or_update_alert(
                        db,
                        asset_id=rt.asset_id,
                        sensor_id=rt.sensor_id,
                        session_id=rt.session_db_id,
                        category="excessive_vibration",
                        severity="critical",
                        title="Critical Vibration Level Exceeded",
                        message=f"Acceleration RMS {tf['rms']:.3f} g >= max limit {asset.max_vib_rms_g:.2f} g.",
                        data_source=rt.data_source,
                    )
                elif tf["rms"] >= asset.warn_vib_rms_g:
                    trigger_or_update_alert(
                        db,
                        asset_id=rt.asset_id,
                        sensor_id=rt.sensor_id,
                        session_id=rt.session_db_id,
                        category="excessive_vibration",
                        severity="warning",
                        title="Elevated Vibration Level",
                        message=f"Acceleration RMS {tf['rms']:.3f} g >= warning limit {asset.warn_vib_rms_g:.2f} g.",
                        data_source=rt.data_source,
                    )
                else:
                    reset_alert_persistence(rt.asset_id, rt.data_source, "excessive_vibration")

            if rt.temp_history:
                therm_res = analyze_thermal(
                    db,
                    asset=asset,
                    current_temp_c=rt.temp_history[-1],
                    history_temps_c=list(rt.temp_history),
                    history_timestamps_s=list(rt.temp_ts_s),
                    rpm=rt.rpm,
                )
                if therm_res["rule_status"] == "overheating":
                    trigger_or_update_alert(
                        db,
                        asset_id=rt.asset_id,
                        sensor_id=rt.sensor_id,
                        session_id=rt.session_db_id,
                        category="overheating",
                        severity="critical",
                        title="Asset Overheating Detected",
                        message=f"Temperature {therm_res['current_temp_c']} °C >= limit {asset.max_temp_c} °C.",
                        data_source=rt.data_source,
                    )
                elif therm_res["rule_status"] == "elevated":
                    trigger_or_update_alert(
                        db,
                        asset_id=rt.asset_id,
                        sensor_id=rt.sensor_id,
                        session_id=rt.session_db_id,
                        category="overheating",
                        severity="warning",
                        title="Elevated Asset Temperature",
                        message=f"Temperature {therm_res['current_temp_c']} °C >= warning {asset.warn_temp_c} °C.",
                        data_source=rt.data_source,
                    )
                else:
                    reset_alert_persistence(rt.asset_id, rt.data_source, "overheating")

            fusion = fuse_modalities(
                vibration_result=vib_pred,
                thermal_result=therm_res,
                anomaly_result=anom_res,
                sensor_available=True,
                stale_data=False,
            )

            if fusion["overall_score"] is not None:
                db.add(
                    HealthAssessment(
                        asset_id=rt.asset_id,
                        session_id=rt.session_db_id,
                        data_source=rt.data_source,
                        overall_score=fusion["overall_score"],
                        condition_category=fusion["condition_category"],
                        available_modalities_json=fusion["available_modalities"],
                        missing_modalities_json=fusion["missing_modalities"],
                        data_coverage=fusion["data_coverage"],
                        confidence=fusion["confidence"],
                        contributing_factors_json=fusion["contributing_factors"],
                        critical_warnings_json=fusion["critical_warnings"],
                        override_triggered=fusion["override_triggered"],
                        model_versions_json=fusion["model_versions"],
                    )
                )
                if fusion["condition_category"] in ("Critical", "High risk"):
                    trigger_or_update_alert(
                        db,
                        asset_id=rt.asset_id,
                        sensor_id=rt.sensor_id,
                        session_id=rt.session_db_id,
                        category="low_health_score",
                        severity="critical" if fusion["condition_category"] == "Critical" else "warning",
                        title=f"Asset Health {fusion['condition_category']}",
                        message=f"Health index dropped to {fusion['overall_score']} ({fusion['condition_category']}).",
                        data_source=rt.data_source,
                    )

            db.commit()

            # Build compact browser-safe telemetry payload (<= 100 waveform points per frame)
            wf_stride = max(1, len(sampled_rows) // 60)
            waveform = [
                {
                    "seq": m.sequence_number,
                    "t": m.timestamp.isoformat(),
                    "x": m.x,
                    "y": m.y,
                    "z": m.z,
                    "mag": m.magnitude,
                    "temp_c": m.temperature_c,
                    "q": m.quality_flag,
                }
                for m in sampled_rows[::wf_stride]
            ]

            rt.latest_snapshot = {
                "connection_status": "simulated" if rt.data_source == "simulation" else rt.adapter.get_status().connection_status,
                "data_quality": batch[-1].quality_flag,
                "sampling_rate_hz": rt.adapter.sampling_rate_hz,
                "waveform": waveform,
                "time_features": analysis["time_features"] if analysis else None,
                "frequency_features": {
                    k: v
                    for k, v in analysis["frequency_features"].items()
                    if k in ("dominant_freq_hz", "spectral_centroid_hz", "spectral_entropy", "top_peaks", "harmonics", "nyquist_hz")
                }
                if analysis
                else None,
                "fft": analysis["fft"] if analysis else None,
                "vibration_prediction": vib_pred,
                "anomaly": anom_res,
                "thermal": therm_res,
                "health": fusion,
            }


acquisition_manager = AcquisitionManager()
