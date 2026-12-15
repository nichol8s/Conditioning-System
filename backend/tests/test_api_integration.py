import io
import time
from PIL import Image
import numpy as np

from app.database.models import ModelVersion
from app.database.session import db_session
from app.ml.registry import clear_model_cache


def test_end_to_end_api_workflows(client):
    # 1. Health & Readiness
    assert client.get("/api/v1/health").status_code == 200
    ready = client.get("/api/v1/ready").json()
    assert ready["ready"] is True
    assert ready["models_loaded"] >= 2

    # 2. Asset & Sensor registration
    asset_resp = client.post(
        "/api/v1/assets",
        json={
            "asset_code": "CNC-001",
            "name": "Haas VF-2 Spindle",
            "asset_type": "CNC Vertical Mill",
            "manufacturer": "Haas",
            "nominal_rpm": 1800.0,
            "warn_temp_c": 60.0,
            "max_temp_c": 78.0,
            "warn_vib_rms_g": 1.1,
            "max_vib_rms_g": 2.2,
        },
    )
    assert asset_resp.status_code == 201
    asset_id = asset_resp.json()["id"]

    sensor_resp = client.post(
        "/api/v1/sensors",
        json={
            "asset_id": asset_id,
            "sensor_code": "SIM-VIB-001",
            "name": "Triaxial Spindle Accelerometer",
            "sensor_type": "multimodal",
            "protocol": "simulation",
            "sampling_rate_hz": 1000.0,
            "unit": "g",
        },
    )
    assert sensor_resp.status_code == 201
    sensor_id = sensor_resp.json()["id"]

    # Live mode on unavailable serial sensor must report disconnected, NOT fabricate readings
    live_sensor = client.post(
        "/api/v1/sensors",
        json={
            "asset_id": asset_id,
            "sensor_code": "COM99-LIVE",
            "name": "Disconnected Serial Sensor",
            "sensor_type": "accelerometer",
            "protocol": "serial",
            "config_json": {"port": "COM_DOES_NOT_EXIST_99"},
        },
    ).json()
    live_start = client.post("/api/v1/live/start", json={"asset_id": asset_id, "sensor_id": live_sensor["id"]}).json()
    assert live_start["connected"] is False
    assert live_start["connection_status"] == "disconnected"

    # 3. Simulation lifecycle + WebSocket streaming + fault alert generation
    sim_start = client.post(
        "/api/v1/simulation/start",
        json={
            "asset_id": asset_id,
            "sensor_id": sensor_id,
            "scenario": "healthy",
            "rpm": 1800.0,
            "sampling_rate_hz": 1000.0,
            "duration_s": 30.0,
            "fault_severity": 0.0,
            "seed": 42,
            "speed_multiplier": 2.0,
        },
    )
    assert sim_start.status_code == 200
    sid = sim_start.json()["session_id"]
    active = next(s for s in client.get("/api/v1/simulation/active").json() if s["asset_id"] == asset_id)
    assert active["session_id"] == sid
    assert active["config"]["rpm"] == 1800
    assert client.post(f"/api/v1/simulation/{asset_id}/stop?session_id={sid+1}").status_code == 409
    assert client.post("/api/v1/simulation/start", json={"asset_id": asset_id}).status_code == 409

    with client.websocket_connect(f"/api/v1/ws/assets/{asset_id}?client_id=pytest-ws") as ws:
        msg = ws.receive_json()
        assert msg["event_type"] in ("initial_snapshot", "telemetry_frame", "heartbeat")
        assert msg["asset_id"] == asset_id

    # Escalate fault severity to trigger severe vibration & alert
    assert client.patch(f"/api/v1/simulation/{asset_id}", json={"scenario": "bearing_fault", "fault_severity": 0.95}).status_code == 200
    time.sleep(1.3)
    snap = client.get(f"/api/v1/monitoring/{asset_id}/snapshot").json()
    assert snap["active"] is True
    assert snap["data_source"] == "simulation"

    assert client.post(f"/api/v1/simulation/{asset_id}/stop").status_code == 200

    # 4. CSV Upload & Replay
    csv_content = "timestamp,ax,ay,az,temp_c\n2026-01-01T00:00:00Z,0.1,0.0,1.0,32.0\n2026-01-01T00:00:01Z,0.15,0.05,1.01,32.2\n"
    up = client.post("/api/v1/datasets/upload", files={"file": ("sample_replay.csv", csv_content.encode(), "text/csv")})
    assert up.status_code == 200
    assert up.json()["validation"]["valid"] is True

    rpl = client.post(
        "/api/v1/replay/start",
        json={
            "asset_id": asset_id,
            "dataset_name": "sample_replay",
            "column_mapping": {"timestamp": "timestamp", "x": "ax", "y": "ay", "z": "az", "temperature_c": "temp_c"},
            "sampling_rate_hz": 10.0,
            "playback_speed": 2.0,
        },
    )
    assert rpl.status_code == 200
    time.sleep(0.5)
    client.post(f"/api/v1/replay/{asset_id}/stop")

    # 5. Vision inspection
    img_arr = np.full((64, 64, 3), 180, dtype=np.uint8)
    img_arr[::4, :, :] = 140
    img_buf = io.BytesIO()
    Image.fromarray(img_arr).save(img_buf, format="PNG")
    vis = client.post(
        "/api/v1/vision/inspect",
        data={"asset_id": str(asset_id), "data_source": "upload"},
        files={"file": ("surface.png", img_buf.getvalue(), "image/png")},
    )
    assert vis.status_code == 200
    assert vis.json()["model_status"] == "experimental"

    # 6. RUL conservative unavailability check
    rul = client.get(f"/api/v1/rul/{asset_id}?data_source=live").json()
    assert rul["available"] is False
    assert "unavailable" in rul["message"].lower()

    # 7. Maintenance & Reports (CSV & PDF)
    wo = client.post(
        "/api/v1/maintenance",
        json={"asset_id": asset_id, "title": "Inspect spindle bearings", "maintenance_type": "inspection", "priority": "high"},
    )
    assert wo.status_code == 201

    csv_rep = client.get(f"/api/v1/reports/generate?report_type=machine_health&format=csv&asset_id={asset_id}")
    assert csv_rep.status_code == 200
    assert "VERTEX 2.0 Engineering Report" in csv_rep.text

    pdf_rep = client.get(f"/api/v1/reports/generate?report_type=machine_health&format=pdf&asset_id={asset_id}")
    assert pdf_rep.status_code == 200
    assert pdf_rep.content.startswith(b"%PDF")

    # 8. AI Assistant deterministic fallback
    ai = client.post("/api/v1/assistant/query", json={"question": "What is the current condition of CNC-001?", "asset_id": asset_id, "use_llm": False})
    assert ai.status_code == 200
    assert ai.json()["provider"] == "deterministic_fallback"
    assert "CNC-001" in ai.json()["answer"]

    # 9. Model failure graceful handling (simulate corrupted checksum -> never fake prediction)
    with db_session() as db:
        mv = db.query(ModelVersion).filter(ModelVersion.modality == "vibration", ModelVersion.is_active.is_(True)).first()
        orig_sum = mv.artifact_checksum
        mv.artifact_checksum = "0" * 64
        db.commit()
    clear_model_cache()
    try:
        bad_pred = client.post(
            "/api/v1/predictions/vibration",
            json={
                "asset_id": asset_id,
                "data_source": "simulation",
                "features": {k: 0.1 for k in [
                    "rms_g", "peak_g", "crest_factor", "kurtosis", "skewness",
                    "dominant_freq_hz", "spectral_centroid_hz", "spectral_entropy",
                    "low_band_energy", "high_band_energy", "velocity_rms_mms", "rpm_norm",
                ]},
            },
        )
        assert bad_pred.status_code == 422
    finally:
        with db_session() as db:
            mv = db.query(ModelVersion).filter(ModelVersion.modality == "vibration", ModelVersion.is_active.is_(True)).first()
            mv.artifact_checksum = orig_sum
            db.commit()
        clear_model_cache()
