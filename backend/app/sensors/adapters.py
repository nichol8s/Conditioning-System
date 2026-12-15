"""
Concrete sensor adapter implementations:
- SimulationSensorAdapter (deterministic synthetic generator)
- CsvReplayAdapter (historical CSV replay)
- SerialSensorAdapter (PySerial + optional ADXL345 frame parser)
- MqttSensorAdapter (Paho-MQTT subscriber with bounded queue)
- CameraSensorAdapter (OpenCV VideoCapture status & frame capture)

Live adapters NEVER fabricate readings when hardware is disconnected or unavailable.
"""

from __future__ import annotations

import json
import math
from datetime import datetime, timedelta, timezone
from typing import Any, Optional

import pandas as pd

from app.sensors.base import AdapterStatus, SensorAdapter, SensorMeasurement
from app.simulation.engine import SimulationConfig, generate_signal_chunk


class SimulationSensorAdapter(SensorAdapter):
    def __init__(self, asset_id: int, sensor_id: int, config: dict[str, Any], **kwargs: Any) -> None:
        super().__init__(asset_id, sensor_id, config, **kwargs)
        self.sim_cfg = SimulationConfig(
            scenario=config.get("scenario", "healthy"),
            rpm=float(config.get("rpm", 1800.0)),
            sampling_rate_hz=float(self.sampling_rate_hz),
            duration_s=float(config.get("duration_s", 60.0)),
            load_pct=float(config.get("load_pct", 50.0)),
            fault_severity=float(config.get("fault_severity", 0.0)),
            noise_level=float(config.get("noise_level", 0.05)),
            ambient_temp_c=float(config.get("ambient_temp_c", 25.0)),
            sensor_drift=float(config.get("sensor_drift", 0.0)),
            seed=int(config.get("seed", 42)),
        )
        self._elapsed_s = 0.0
        self._seq = 0
        self._start_wall = datetime.now(timezone.utc)

    def connect(self) -> bool:
        ok, err = self.validate_config()
        if not ok:
            self._last_error = err
            self._connected = False
            return False
        self._connected = True
        self._last_error = None
        return True

    def disconnect(self) -> None:
        self._connected = False

    def read(self, max_samples: int = 250) -> list[SensorMeasurement]:
        if not self._connected:
            return []
        chunk_s = max_samples / self.sim_cfg.sampling_rate_hz
        chunk = generate_signal_chunk(
            self.sim_cfg,
            start_time_s=self._elapsed_s,
            chunk_duration_s=chunk_s,
            start_sequence=self._seq,
        )
        out: list[SensorMeasurement] = []
        n = len(chunk["sequence_numbers"])
        for i in range(n):
            ts = self._start_wall + timedelta(seconds=chunk["timestamps_s"][i])
            m = SensorMeasurement(
                asset_id=self.asset_id,
                sensor_id=self.sensor_id,
                timestamp=ts,
                sequence_number=chunk["sequence_numbers"][i],
                data_source="simulation",
                unit=self.unit,
                sampling_rate_hz=self.sim_cfg.sampling_rate_hz,
                x=chunk["x"][i],
                y=chunk["y"][i],
                z=chunk["z"][i],
                magnitude=chunk["magnitude"][i],
                temperature_c=chunk["temperature_c"][i],
                quality_flag=chunk["quality_flags"][i],
                connection_status=chunk["connection_status"],
            )
            out.append(self.apply_calibration_and_validate(m))
        self._elapsed_s += chunk_s
        self._seq += n
        if chunk["connection_status"] == "disconnected":
            self._last_error = "Simulated sensor disconnection active"
        return out

    def get_status(self) -> AdapterStatus:
        st = super().get_status()
        st.connection_status = "simulated" if self._connected else "disconnected"
        return st


class CsvReplayAdapter(SensorAdapter):
    def __init__(
        self,
        asset_id: int,
        sensor_id: int,
        config: dict[str, Any],
        dataframe: pd.DataFrame,
        column_mapping: dict[str, str],
        **kwargs: Any,
    ) -> None:
        super().__init__(asset_id, sensor_id, config, **kwargs)
        self.df = dataframe.reset_index(drop=True)
        self.mapping = column_mapping
        self._cursor = 0

    def validate_config(self) -> tuple[bool, Optional[str]]:
        ok, err = super().validate_config()
        if not ok:
            return False, err
        if self.df.empty:
            return False, "Dataset is empty"
        mapped_cols = [c for c in self.mapping.values() if c]
        missing = [c for c in mapped_cols if c not in self.df.columns]
        if missing:
            return False, f"Mapped columns missing from dataset: {missing}"
        return True, None

    def connect(self) -> bool:
        ok, err = self.validate_config()
        if not ok:
            self._last_error = err
            return False
        self._connected = True
        self._last_error = None
        return True

    def disconnect(self) -> None:
        self._connected = False

    def reset(self) -> None:
        self._cursor = 0

    def read(self, max_samples: int = 100) -> list[SensorMeasurement]:
        if not self._connected or self._cursor >= len(self.df):
            return []
        end = min(len(self.df), self._cursor + max_samples)
        batch = self.df.iloc[self._cursor:end]
        out: list[SensorMeasurement] = []
        base_ts = datetime.now(timezone.utc)

        for idx, row in batch.iterrows():
            ts = base_ts + timedelta(seconds=float(idx) / self.sampling_rate_hz)
            ts_col = self.mapping.get("timestamp")
            if ts_col and ts_col in row and pd.notna(row[ts_col]):
                try:
                    parsed = pd.to_datetime(row[ts_col], utc=True)
                    ts = parsed.to_pydatetime()
                except Exception:
                    pass

            def _num(key: str) -> Optional[float]:
                col = self.mapping.get(key)
                if not col or col not in row or pd.isna(row[col]):
                    return None
                val = float(row[col])
                return val if math.isfinite(val) else None

            x, y, z = _num("x"), _num("y"), _num("z")
            temp = _num("temperature_c")
            mag = None
            if x is not None or y is not None or z is not None:
                mag = math.sqrt((x or 0.0) ** 2 + (y or 0.0) ** 2 + (z or 0.0) ** 2)

            m = SensorMeasurement(
                asset_id=self.asset_id,
                sensor_id=self.sensor_id,
                timestamp=ts,
                sequence_number=int(idx),
                data_source="replay",
                unit=self.unit,
                sampling_rate_hz=self.sampling_rate_hz,
                x=x,
                y=y,
                z=z,
                magnitude=mag,
                temperature_c=temp,
                quality_flag="ok",
                connection_status="replay",
            )
            out.append(self.apply_calibration_and_validate(m))

        self._cursor = end
        return out


def parse_adxl345_or_serial_line(line: str, sensitivity_g_per_lsb: float = 0.0039) -> dict[str, Optional[float]]:
    """
    Parse either JSON telemetry (`{"x":0.1,"y":0.0,"z":1.0,"temp":35.2}`)
    or CSV (`x,y,z[,temp]`) or ADXL345 raw integer counts (`RAW:x,y,z`).
    """
    stripped = line.strip()
    if not stripped:
        raise ValueError("Empty serial frame")

    if stripped.startswith("{"):
        payload = json.loads(stripped)
        return {
            "x": float(payload["x"]) if "x" in payload and payload["x"] is not None else None,
            "y": float(payload["y"]) if "y" in payload and payload["y"] is not None else None,
            "z": float(payload["z"]) if "z" in payload and payload["z"] is not None else None,
            "temperature_c": float(payload["temp"]) if "temp" in payload and payload["temp"] is not None else None,
        }

    is_raw = False
    if stripped.upper().startswith("RAW:"):
        is_raw = True
        stripped = stripped[4:]

    parts = [p.strip() for p in stripped.split(",")]
    if len(parts) < 3:
        raise ValueError(f"Invalid serial CSV frame: {line!r}")

    scale = sensitivity_g_per_lsb if is_raw else 1.0
    return {
        "x": float(parts[0]) * scale,
        "y": float(parts[1]) * scale,
        "z": float(parts[2]) * scale,
        "temperature_c": float(parts[3]) if len(parts) >= 4 and parts[3] else None,
    }


class SerialSensorAdapter(SensorAdapter):
    """Live PySerial adapter for ESP32 / Arduino / Raspberry Pi / ADXL345 serial streams."""

    def __init__(self, asset_id: int, sensor_id: int, config: dict[str, Any], **kwargs: Any) -> None:
        super().__init__(asset_id, sensor_id, config, **kwargs)
        self._serial: Any = None
        self._seq = 0

    def validate_config(self) -> tuple[bool, Optional[str]]:
        ok, err = super().validate_config()
        if not ok:
            return False, err
        if not self.config.get("port"):
            return False, "Serial 'port' is required (e.g., COM3 or /dev/ttyUSB0)"
        return True, None

    def connect(self) -> bool:
        ok, err = self.validate_config()
        if not ok:
            self._last_error = err
            self._connected = False
            return False
        try:
            import serial  # type: ignore

            self._serial = serial.Serial(
                port=self.config["port"],
                baudrate=int(self.config.get("baudrate", 115200)),
                timeout=float(self.config.get("timeout_s", 1.0)),
            )
            self._connected = True
            self._last_error = None
            return True
        except Exception as exc:
            self._connected = False
            self._last_error = f"Serial connection unavailable: {exc}"
            self._serial = None
            return False

    def disconnect(self) -> None:
        if self._serial is not None:
            try:
                self._serial.close()
            except Exception:
                pass
            self._serial = None
        self._connected = False

    def read(self, max_samples: int = 64) -> list[SensorMeasurement]:
        if not self._connected or self._serial is None:
            return []
        out: list[SensorMeasurement] = []
        try:
            for _ in range(max_samples):
                if getattr(self._serial, "in_waiting", 0) <= 0 and out:
                    break
                raw = self._serial.readline()
                if not raw:
                    break
                line = raw.decode("utf-8", errors="replace")
                parsed = parse_adxl345_or_serial_line(
                    line, sensitivity_g_per_lsb=float(self.config.get("adxl345_g_per_lsb", 0.0039))
                )
                x, y, z = parsed["x"], parsed["y"], parsed["z"]
                mag = math.sqrt((x or 0.0) ** 2 + (y or 0.0) ** 2 + (z or 0.0) ** 2) if any(v is not None for v in (x, y, z)) else None
                m = SensorMeasurement(
                    asset_id=self.asset_id,
                    sensor_id=self.sensor_id,
                    timestamp=datetime.now(timezone.utc),
                    sequence_number=self._seq,
                    data_source="live",
                    unit=self.unit,
                    sampling_rate_hz=self.sampling_rate_hz,
                    x=x,
                    y=y,
                    z=z,
                    magnitude=mag,
                    temperature_c=parsed["temperature_c"],
                    quality_flag="ok",
                    connection_status="connected",
                )
                self._seq += 1
                out.append(self.apply_calibration_and_validate(m))
        except Exception as exc:
            self._last_error = f"Serial read error: {exc}"
            self.disconnect()
        return out


class MqttSensorAdapter(SensorAdapter):
    """Live MQTT subscriber adapter with bounded queue for industrial IoT gateways."""

    def __init__(self, asset_id: int, sensor_id: int, config: dict[str, Any], **kwargs: Any) -> None:
        super().__init__(asset_id, sensor_id, config, **kwargs)
        self._client: Any = None
        self._seq = 0

    def validate_config(self) -> tuple[bool, Optional[str]]:
        ok, err = super().validate_config()
        if not ok:
            return False, err
        if not self.config.get("broker_host") or not self.config.get("topic"):
            return False, "MQTT 'broker_host' and 'topic' are required"
        return True, None

    def connect(self) -> bool:
        ok, err = self.validate_config()
        if not ok:
            self._last_error = err
            return False
        try:
            import paho.mqtt.client as mqtt

            client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2)
            if self.config.get("username"):
                client.username_pw_set(self.config["username"], self.config.get("password"))

            def _on_message(_client, _userdata, msg):
                try:
                    payload = json.loads(msg.payload.decode("utf-8"))
                    x = float(payload["x"]) if payload.get("x") is not None else None
                    y = float(payload["y"]) if payload.get("y") is not None else None
                    z = float(payload["z"]) if payload.get("z") is not None else None
                    temp = float(payload["temperature_c"]) if payload.get("temperature_c") is not None else None
                    mag = math.sqrt((x or 0.0) ** 2 + (y or 0.0) ** 2 + (z or 0.0) ** 2) if any(v is not None for v in (x, y, z)) else None
                    seq = int(payload.get("seq", self._seq))
                    self._seq = seq + 1
                    m = SensorMeasurement(
                        asset_id=self.asset_id,
                        sensor_id=self.sensor_id,
                        timestamp=datetime.now(timezone.utc),
                        sequence_number=seq,
                        data_source="live",
                        unit=self.unit,
                        sampling_rate_hz=self.sampling_rate_hz,
                        x=x,
                        y=y,
                        z=z,
                        magnitude=mag,
                        temperature_c=temp,
                        quality_flag="ok",
                        connection_status="connected",
                    )
                    self.enqueue(self.apply_calibration_and_validate(m))
                except Exception as exc:
                    self._last_error = f"Malformed MQTT payload: {exc}"

            client.on_message = _on_message
            client.connect(self.config["broker_host"], int(self.config.get("broker_port", 1883)), keepalive=30)
            client.subscribe(self.config["topic"])
            client.loop_start()
            self._client = client
            self._connected = True
            self._last_error = None
            return True
        except Exception as exc:
            self._connected = False
            self._last_error = f"MQTT broker unavailable: {exc}"
            self._client = None
            return False

    def disconnect(self) -> None:
        if self._client is not None:
            try:
                self._client.loop_stop()
                self._client.disconnect()
            except Exception:
                pass
            self._client = None
        self._connected = False

    def read(self, max_samples: int = 128) -> list[SensorMeasurement]:
        if not self._connected:
            return []
        out: list[SensorMeasurement] = []
        while self._buffer and len(out) < max_samples:
            out.append(self._buffer.popleft())
        return out


class CameraSensorAdapter(SensorAdapter):
    """Optional USB/local camera capture adapter via OpenCV."""

    def __init__(self, asset_id: int, sensor_id: int, config: dict[str, Any], **kwargs: Any) -> None:
        super().__init__(asset_id, sensor_id, config, **kwargs)
        self._cap: Any = None

    def connect(self) -> bool:
        try:
            import cv2

            index = int(self.config.get("device_index", 0))
            cap = cv2.VideoCapture(index)
            if not cap.isOpened():
                cap.release()
                self._connected = False
                self._last_error = f"Camera device {index} unavailable"
                return False
            self._cap = cap
            self._connected = True
            self._last_error = None
            return True
        except Exception as exc:
            self._connected = False
            self._last_error = f"Camera unavailable: {exc}"
            return False

    def disconnect(self) -> None:
        if self._cap is not None:
            try:
                self._cap.release()
            except Exception:
                pass
            self._cap = None
        self._connected = False

    def capture_frame_jpeg(self) -> Optional[bytes]:
        if not self._connected or self._cap is None:
            return None
        import cv2

        ok, frame = self._cap.read()
        if not ok or frame is None:
            self._last_error = "Failed to capture camera frame"
            return None
        ok_enc, buf = cv2.imencode(".jpg", frame)
        return buf.tobytes() if ok_enc else None

    def read(self, max_samples: int = 1) -> list[SensorMeasurement]:
        return []
