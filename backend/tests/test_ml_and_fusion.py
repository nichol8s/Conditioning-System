import io
import numpy as np
from PIL import Image

from app.alerts.engine import clear_alert_runtime_state, get_mock_outbox, trigger_or_update_alert
from app.database.models import Asset
from app.database.session import db_session
from app.ml.anomaly.engine import detect_anomaly
from app.ml.fusion.engine import fuse_modalities
from app.ml.thermal.engine import analyze_thermal, c_to_f
from app.ml.vibration.engine import features_from_signal_analysis, predict_vibration_condition
from app.ml.vision.engine import inspect_image
from app.signal_processing.engine import analyze_signal_window
from app.simulation.engine import SimulationConfig, generate_signal_chunk


def test_vibration_model_separates_healthy_and_severe_not_stuck_on_moderate(client):
    """Regression test for BUG-001/002: model must predict Healthy for healthy signals and Severe for worn/faulty signals."""
    with db_session() as db:
        healthy_chunk = generate_signal_chunk(SimulationConfig(scenario="healthy", rpm=1800.0, fault_severity=0.0, seed=10), 0.5, 1.0, 0)
        h_analysis = analyze_signal_window(healthy_chunk["x"], 1000.0, y=healthy_chunk["y"], z=healthy_chunk["z"], rpm=1800.0)
        h_feats = features_from_signal_analysis(h_analysis, rpm=1800.0)
        h_pred = predict_vibration_condition(db, h_feats)
        assert h_pred["available"] is True
        assert h_pred["predicted_class"] == "Healthy"

        severe_chunk = generate_signal_chunk(SimulationConfig(scenario="bearing_fault", rpm=1800.0, fault_severity=0.95, seed=11), 0.5, 1.0, 0)
        s_analysis = analyze_signal_window(severe_chunk["x"], 1000.0, y=severe_chunk["y"], z=severe_chunk["z"], rpm=1800.0)
        s_feats = features_from_signal_analysis(s_analysis, rpm=1800.0)
        s_pred = predict_vibration_condition(db, s_feats)
        assert s_pred["available"] is True
        assert s_pred["predicted_class"] == "Severe"

        # Anomaly detector also flags severe fault vs healthy
        h_anom = detect_anomaly(db, h_feats)
        s_anom = detect_anomaly(db, s_feats)
        assert s_anom["anomaly_score"] > h_anom["anomaly_score"]


def test_ood_abstention_on_extreme_input(client):
    with db_session() as db:
        extreme = {
            "rms_g": 250.0,
            "peak_g": 900.0,
            "crest_factor": 30.0,
            "kurtosis": 80.0,
            "skewness": 12.0,
            "dominant_freq_hz": 450.0,
            "spectral_centroid_hz": 420.0,
            "spectral_entropy": 0.99,
            "low_band_energy": 100.0,
            "high_band_energy": 5000.0,
            "velocity_rms_mms": 1000.0,
            "rpm_norm": 1.0,
        }
        res = predict_vibration_condition(db, extreme)
        assert res["ood_detected"] is True


def test_fusion_missing_modality_and_critical_override():
    # Unavailable sensor returns unknown
    unavail = fuse_modalities(sensor_available=False)
    assert unavail["overall_score"] is None
    assert unavail["condition_category"] == "unknown"

    # Critical thermal overheating cannot be masked by healthy vibration
    override = fuse_modalities(
        vibration_result={"available": True, "predicted_class": "Healthy", "confidence": 0.95, "probabilities": {"Healthy": 0.95, "Moderate": 0.04, "Severe": 0.01}},
        thermal_result={"sensor_quality": "ok", "rule_status": "overheating", "current_temp_c": 95.0, "warn_limit_c": 65.0, "max_limit_c": 80.0},
    )
    assert override["override_triggered"] is True
    assert override["condition_category"] == "Critical"
    assert override["overall_score"] <= 35.0


def test_thermal_unit_conversion_and_thresholds(client):
    assert abs(c_to_f(100.0) - 212.0) < 1e-6
    with db_session() as db:
        asset = Asset(asset_code="THM-TEST", name="Test Lathe", asset_type="CNC Lathe", warn_temp_c=60.0, max_temp_c=75.0, baseline_temp_c=32.0)
        db.add(asset)
        db.flush()
        res = analyze_thermal(db, asset=asset, current_temp_c=78.0, history_temps_c=[40.0, 52.0, 65.0, 78.0], history_timestamps_s=[0.0, 60.0, 120.0, 180.0])
        assert res["rule_status"] == "overheating"
        assert res["rate_of_change_c_per_min"] > 5.0
        db.rollback()


def test_vision_quality_and_deterministic_experimental_baseline(client):
    # Create synthetic clean bright metallic gray image vs reddish-brown textured image
    clean_arr = np.full((128, 128, 3), 185, dtype=np.uint8)
    # Add fine grid so it isn't flagged as 0-contrast blank
    clean_arr[::8, :, :] = 150
    buf_clean = io.BytesIO()
    Image.fromarray(clean_arr).save(buf_clean, format="PNG")

    rust_arr = np.zeros((128, 128, 3), dtype=np.uint8)
    rust_arr[:, :, 0] = 155  # R
    rust_arr[:, :, 1] = 65   # G
    rust_arr[:, :, 2] = 30   # B
    rust_arr[::4, ::4, 0] = 110
    buf_rust = io.BytesIO()
    Image.fromarray(rust_arr).save(buf_rust, format="PNG")

    with db_session() as db:
        r1 = inspect_image(db, buf_clean.getvalue(), "clean.png")
        r2 = inspect_image(db, buf_clean.getvalue(), "clean.png")
        assert r1["predicted_class"] == r2["predicted_class"] == "no_obvious_corrosion"
        assert r1["model_status"] == "experimental"

        r_rust = inspect_image(db, buf_rust.getvalue(), "rust.png")
        assert "corrosion_suspected" in r_rust["predicted_class"]


def test_alert_deduplication_and_simulation_email_isolation(client):
    clear_alert_runtime_state()
    with db_session() as db:
        asset = db.query(Asset).first()
        if not asset:
            asset = Asset(asset_code="ALT-TEST", name="Alert Asset", asset_type="CNC")
            db.add(asset)
            db.commit()
            db.refresh(asset)

        a1 = trigger_or_update_alert(db, asset.id, "excessive_vibration", "warning", "High Vib", "RMS high", data_source="simulation")
        a2 = trigger_or_update_alert(db, asset.id, "excessive_vibration", "warning", "High Vib", "RMS high again", data_source="simulation")
        assert a1 is not None and a2 is not None
        assert a1.id == a2.id
        assert a2.occurrence_count >= 2
        # Simulated alert must NOT send email even with mock SMTP enabled
        assert len(get_mock_outbox()) == 0

        # Live alert DOES dispatch via mock SMTP in test mode
        trigger_or_update_alert(db, asset.id, "overheating", "critical", "Live Overheat", "Temp >= 85C", data_source="live")
        assert len(get_mock_outbox()) == 1
