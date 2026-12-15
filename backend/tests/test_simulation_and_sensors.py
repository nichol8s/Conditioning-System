import math
import pandas as pd

from app.sensors.adapters import (
    CsvReplayAdapter,
    SerialSensorAdapter,
    SimulationSensorAdapter,
    parse_adxl345_or_serial_line,
)
from app.sensors.base import SensorMeasurement
from app.simulation.engine import SimulationConfig, generate_signal_chunk, rotational_frequency_hz
from datetime import datetime, timezone


def test_simulation_reproducibility_and_rpm_frequency():
    assert rotational_frequency_hz(1800.0) == 30.0
    cfg = SimulationConfig(scenario="imbalance", rpm=1800.0, fault_severity=0.6, seed=123)
    c1 = generate_signal_chunk(cfg, 0.0, 1.0, 0)
    c2 = generate_signal_chunk(cfg, 0.0, 1.0, 0)
    assert c1["x"] == c2["x"]
    assert c1["temperature_c"] == c2["temperature_c"]
    assert c1["f_rot_hz"] == 30.0


def test_simulation_disconnect_and_saturation_states():
    cfg_disc = SimulationConfig(scenario="sensor_disconnect", seed=1)
    disc = generate_signal_chunk(cfg_disc, 0.0, 0.2, 0)
    assert disc["connection_status"] == "disconnected"
    assert all(v is None for v in disc["x"])
    assert all(q == "disconnected" for q in disc["quality_flags"])

    cfg_sat = SimulationConfig(scenario="sensor_saturation", fault_severity=1.0, seed=2)
    sat = generate_signal_chunk(cfg_sat, 0.0, 0.5, 0)
    assert all(abs(v) <= 2.0 for v in sat["x"])


def test_serial_unavailable_never_fabricates_readings():
    adapter = SerialSensorAdapter(asset_id=1, sensor_id=1, config={"port": "COM_NONEXISTENT_99"})
    assert adapter.connect() is False
    st = adapter.get_status()
    assert st.connected is False
    assert st.connection_status == "disconnected"
    assert adapter.read() == []


def test_adxl345_and_json_serial_frame_parsing():
    raw_parsed = parse_adxl345_or_serial_line("RAW:256,0,-256,34.5", sensitivity_g_per_lsb=0.0039)
    assert abs(raw_parsed["x"] - 0.9984) < 1e-4
    assert raw_parsed["temperature_c"] == 34.5

    json_parsed = parse_adxl345_or_serial_line('{"x": 0.25, "y": -0.1, "z": 1.0, "temp": 41.2}')
    assert json_parsed["x"] == 0.25
    assert json_parsed["temperature_c"] == 41.2


def test_sensor_duplicate_and_out_of_order_detection():
    adapter = SimulationSensorAdapter(asset_id=1, sensor_id=1, config={"scenario": "healthy"})
    t1 = datetime(2026, 1, 1, 0, 0, 10, tzinfo=timezone.utc)
    t0 = datetime(2026, 1, 1, 0, 0, 5, tzinfo=timezone.utc)

    m1 = adapter.apply_calibration_and_validate(
        SensorMeasurement(asset_id=1, sensor_id=1, timestamp=t1, sequence_number=1, data_source="live", unit="g", sampling_rate_hz=100.0, x=0.1)
    )
    assert m1.quality_flag == "ok"

    m_dup = adapter.apply_calibration_and_validate(
        SensorMeasurement(asset_id=1, sensor_id=1, timestamp=t1, sequence_number=1, data_source="live", unit="g", sampling_rate_hz=100.0, x=0.1)
    )
    assert m_dup.quality_flag == "duplicate"

    m_ooo = adapter.apply_calibration_and_validate(
        SensorMeasurement(asset_id=1, sensor_id=1, timestamp=t0, sequence_number=2, data_source="live", unit="g", sampling_rate_hz=100.0, x=0.1)
    )
    assert m_ooo.quality_flag == "out_of_order"


def test_csv_replay_validation_and_reading():
    df = pd.DataFrame({"vib_x": [0.1, 0.2, 0.3], "vib_y": [0.0, 0.1, 0.0], "temp": [30.0, 31.0, 32.0]})
    adapter = CsvReplayAdapter(
        asset_id=1,
        sensor_id=0,
        config={},
        dataframe=df,
        column_mapping={"x": "vib_x", "y": "vib_y", "temperature_c": "temp"},
    )
    assert adapter.connect() is True
    rows = adapter.read(max_samples=10)
    assert len(rows) == 3
    assert rows[0].data_source == "replay"
    assert math.isclose(rows[2].x, 0.3, rel_tol=1e-5)
