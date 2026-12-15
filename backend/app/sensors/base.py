"""
Common sensor adapter contract and standardized measurement envelope for VERTEX 2.0.
"""

from __future__ import annotations

from abc import ABC, abstractmethod
from collections import deque
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any, Iterator, Optional


@dataclass
class SensorMeasurement:
    asset_id: int
    sensor_id: int
    timestamp: datetime
    sequence_number: int
    data_source: str  # live, simulation, replay
    unit: str
    sampling_rate_hz: float
    x: Optional[float] = None
    y: Optional[float] = None
    z: Optional[float] = None
    magnitude: Optional[float] = None
    temperature_c: Optional[float] = None
    quality_flag: str = "ok"  # ok, disconnected, saturated, missing, duplicate, out_of_order, stale, calibration_error, buffer_overflow
    connection_status: str = "connected"
    calibration_metadata: dict[str, Any] = field(default_factory=dict)


@dataclass
class AdapterStatus:
    connected: bool
    connection_status: str  # connected, disconnected, error, reconnecting, simulated
    data_quality: str
    last_received_at: Optional[datetime] = None
    last_sequence: Optional[int] = None
    dropped_frames: int = 0
    buffer_size: int = 0
    last_error: Optional[str] = None


class SensorAdapter(ABC):
    """Abstract base class for all hardware, replay, and simulated sensor adapters."""

    def __init__(
        self,
        asset_id: int,
        sensor_id: int,
        config: dict[str, Any],
        sampling_rate_hz: float = 1000.0,
        unit: str = "g",
        calibration_offset: float = 0.0,
        calibration_scale: float = 1.0,
        max_buffer_size: int = 4096,
    ) -> None:
        self.asset_id = asset_id
        self.sensor_id = sensor_id
        self.config = config
        self.sampling_rate_hz = sampling_rate_hz
        self.unit = unit
        self.calibration_offset = calibration_offset
        self.calibration_scale = calibration_scale
        self._buffer: deque[SensorMeasurement] = deque(maxlen=max_buffer_size)
        self._max_buffer_size = max_buffer_size
        self._last_seq: Optional[int] = None
        self._last_ts: Optional[datetime] = None
        self._dropped: int = 0
        self._last_error: Optional[str] = None
        self._connected: bool = False

    def validate_config(self) -> tuple[bool, Optional[str]]:
        if self.sampling_rate_hz <= 0:
            return False, "sampling_rate_hz must be positive"
        if self.calibration_scale <= 0:
            return False, "calibration_scale must be positive (calibration error)"
        return True, None

    def apply_calibration_and_validate(self, m: SensorMeasurement) -> SensorMeasurement:
        """Apply calibration scale/offset and detect duplicate, out-of-order, or saturated values."""
        if self.calibration_scale <= 0:
            m.quality_flag = "calibration_error"
            return m

        if self._last_seq is not None and m.sequence_number == self._last_seq:
            m.quality_flag = "duplicate"
        elif self._last_ts is not None and m.timestamp < self._last_ts:
            m.quality_flag = "out_of_order"

        self._last_seq = m.sequence_number
        self._last_ts = m.timestamp

        sat_limit = float(self.config.get("saturation_limit_g", 16.0))
        if m.x is not None:
            m.x = (m.x * self.calibration_scale) + self.calibration_offset
            if abs(m.x) >= sat_limit:
                m.quality_flag = "saturated"
        if m.y is not None:
            m.y = (m.y * self.calibration_scale) + self.calibration_offset
            if abs(m.y) >= sat_limit:
                m.quality_flag = "saturated"
        if m.z is not None:
            m.z = (m.z * self.calibration_scale) + self.calibration_offset
            if abs(m.z) >= sat_limit:
                m.quality_flag = "saturated"

        if m.x is None and m.y is None and m.z is None and m.temperature_c is None and m.quality_flag == "ok":
            m.quality_flag = "missing"

        m.calibration_metadata = {
            "offset": self.calibration_offset,
            "scale": self.calibration_scale,
        }
        return m

    def enqueue(self, m: SensorMeasurement) -> None:
        if len(self._buffer) >= self._max_buffer_size:
            self._dropped += 1
            m.quality_flag = "buffer_overflow"
        self._buffer.append(m)

    @abstractmethod
    def connect(self) -> bool:
        ...

    @abstractmethod
    def disconnect(self) -> None:
        ...

    @abstractmethod
    def read(self, max_samples: int = 128) -> list[SensorMeasurement]:
        ...

    def stream(self, max_batches: int = 10) -> Iterator[list[SensorMeasurement]]:
        for _ in range(max_batches):
            if not self._connected:
                break
            batch = self.read()
            if batch:
                yield batch

    def reconnect(self) -> bool:
        self.disconnect()
        return self.connect()

    def get_status(self) -> AdapterStatus:
        stale = False
        if self._connected and self._last_ts is not None:
            age_s = (datetime.now(timezone.utc) - self._last_ts).total_seconds()
            if age_s > float(self.config.get("stale_timeout_s", 10.0)):
                stale = True
        return AdapterStatus(
            connected=self._connected,
            connection_status="connected" if self._connected else "disconnected",
            data_quality="stale" if stale else ("error" if self._last_error else ("ok" if self._connected else "unavailable")),
            last_received_at=self._last_ts,
            last_sequence=self._last_seq,
            dropped_frames=self._dropped,
            buffer_size=len(self._buffer),
            last_error=self._last_error,
        )

    def release(self) -> None:
        self.disconnect()
        self._buffer.clear()
