# VERTEX 2.0 — Hardware Integration Guide

## 1. Common Sensor Adapter Interface
All adapters inherit from `SensorAdapter` (`backend/app/sensors/base.py`) implementing:
`connect()`, `disconnect()`, `read()`, `stream()`, `get_status()`, `validate_config()`, `reconnect()`, and `release()`.

Every measurement carries:
`asset_id`, `sensor_id`, `timestamp` (UTC), `sequence_number`, `data_source`, `unit`, `sampling_rate_hz`, triaxial `x/y/z`, `magnitude`, `temperature_c`, `quality_flag`, `connection_status`, and `calibration_metadata`.

## 2. Supported Protocols

### Serial / USB Microcontrollers (`SerialSensorAdapter`)
Supports ESP32, Arduino, Raspberry Pi Pico, and optional **ADXL345** accelerometers over USB serial (`pyserial`).
Accepted line formats:
- **JSON**: `{"x": 0.12, "y": -0.04, "z": 1.01, "temp": 34.5}`
- **CSV (g)**: `0.12,-0.04,1.01,34.5`
- **ADXL345 Raw LSB**: `RAW:256,0,-256,34.5` (scaled by `adxl345_g_per_lsb`, default `0.0039 g/LSB`).

### MQTT Industrial Gateways (`MqttSensorAdapter`)
Subscribes to JSON telemetry topics via `paho-mqtt` with a bounded deque (`max_buffer_size=4096`) to prevent unbounded memory growth.

### USB Cameras (`CameraSensorAdapter`)
Uses OpenCV `VideoCapture` when a physical camera index is configured. Reports `unavailable` if no camera is detected.

## 3. Safety & Disconnection Guarantees
- **No Fabricated Readings**: When hardware is unplugged or unreachable, `connect()` returns `False`, status reports `disconnected` / `unavailable`, and no dummy or zero values are emitted.
- **No Autonomous Control**: VERTEX 2.0 is strictly read-only monitoring; it never actuates relays, spindles, or drives.
- **Hardware Verification Status**: Physical microcontroller/ADXL345 integration is **Implemented but unverified** on physical hardware because no hardware unit is attached to this environment.
