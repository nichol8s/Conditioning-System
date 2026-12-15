from datetime import datetime
from typing import Any, Literal, Optional
from pydantic import BaseModel, ConfigDict, Field

SimulationScenario = Literal[
    "healthy",
    "tool_wear",
    "imbalance",
    "misalignment",
    "bearing_fault",
    "looseness",
    "cooling_failure",
    "overheating",
    "corrosion",
    "vibration_spike",
    "sensor_disconnect",
    "sensor_saturation",
    "sensor_noise",
    "missing_data",
    "combined_faults",
]


class SimulationStartRequest(BaseModel):
    asset_id: int
    sensor_id: Optional[int] = None
    scenario: SimulationScenario = "healthy"
    rpm: float = Field(default=1800.0, ge=60.0, le=30000.0)
    sampling_rate_hz: float = Field(default=1000.0, ge=50.0, le=10000.0)
    duration_s: float = Field(default=120.0, ge=1.0, le=3600.0)
    load_pct: float = Field(default=50.0, ge=0.0, le=150.0)
    fault_severity: float = Field(default=0.0, ge=0.0, le=1.0)
    noise_level: float = Field(default=0.05, ge=0.0, le=2.0)
    ambient_temp_c: float = Field(default=25.0, ge=-20.0, le=100.0)
    sensor_drift: float = Field(default=0.0, ge=-5.0, le=5.0)
    seed: int = Field(default=42, ge=0, le=2**31 - 1)
    speed_multiplier: float = Field(default=1.0, ge=0.25, le=10.0)


class SimulationUpdateRequest(BaseModel):
    scenario: Optional[SimulationScenario] = None
    rpm: Optional[float] = Field(default=None, ge=60.0, le=30000.0)
    load_pct: Optional[float] = Field(default=None, ge=0.0, le=150.0)
    fault_severity: Optional[float] = Field(default=None, ge=0.0, le=1.0)
    noise_level: Optional[float] = Field(default=None, ge=0.0, le=2.0)
    speed_multiplier: Optional[float] = Field(default=None, ge=0.25, le=10.0)


class SimulationSessionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    acquisition_session_id: int
    asset_id: int
    scenario: str
    rpm: float
    sampling_rate_hz: float
    duration_s: float
    load_pct: float
    fault_severity: float
    noise_level: float
    ambient_temp_c: float
    sensor_drift: float
    seed: int
    speed_multiplier: float
    status: str
    elapsed_s: float
    created_at: datetime


class SignalAnalyzeRequest(BaseModel):
    asset_id: Optional[int] = None
    x: list[float] = Field(..., min_length=16, max_length=100000)
    y: Optional[list[float]] = None
    z: Optional[list[float]] = None
    sampling_rate_hz: float = Field(default=1000.0, gt=0, le=50000.0)
    rpm: Optional[float] = Field(default=None, gt=0, le=100000.0)
    window_function: Literal["hann", "hamming", "rect"] = "hann"
    highpass_hz: Optional[float] = Field(default=None, ge=0.0)
    compute_velocity: bool = True


class SensorReadingOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    session_id: int
    asset_id: int
    sensor_id: Optional[int]
    sequence_number: int
    timestamp: datetime
    data_source: str
    unit: str
    sampling_rate_hz: float
    x: Optional[float]
    y: Optional[float]
    z: Optional[float]
    magnitude: Optional[float]
    temperature_c: Optional[float]
    quality_flag: str


class LiveSessionRequest(BaseModel):
    asset_id: int
    sensor_id: int


class ReplayStartRequest(BaseModel):
    asset_id: int
    dataset_name: str
    column_mapping: dict[str, str]
    sampling_rate_hz: float = Field(default=100.0, gt=0, le=20000.0)
    playback_speed: float = Field(default=1.0, ge=0.25, le=20.0)
    unit: str = "g"
