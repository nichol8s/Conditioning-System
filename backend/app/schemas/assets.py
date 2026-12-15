from datetime import datetime
from typing import Any, Literal, Optional
from pydantic import BaseModel, ConfigDict, Field


class AssetCreate(BaseModel):
    asset_code: str = Field(..., min_length=2, max_length=64, pattern=r"^[A-Za-z0-9_-]+$")
    name: str = Field(..., min_length=2, max_length=128)
    asset_type: str = Field(..., min_length=2, max_length=64)
    manufacturer: Optional[str] = Field(default=None, max_length=128)
    model_number: Optional[str] = Field(default=None, max_length=128)
    serial_number: Optional[str] = Field(default=None, max_length=128)
    location: Optional[str] = Field(default=None, max_length=128)
    nominal_rpm: float = Field(default=1800.0, gt=0, le=100000)
    warn_temp_c: float = Field(default=65.0, ge=-50, le=500)
    max_temp_c: float = Field(default=80.0, ge=-50, le=500)
    warn_vib_rms_g: float = Field(default=1.2, gt=0, le=100)
    max_vib_rms_g: float = Field(default=2.5, gt=0, le=100)
    baseline_temp_c: float = Field(default=35.0, ge=-50, le=300)
    notes: Optional[str] = None


class AssetUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=128)
    asset_type: Optional[str] = Field(default=None, min_length=2, max_length=64)
    manufacturer: Optional[str] = Field(default=None, max_length=128)
    model_number: Optional[str] = Field(default=None, max_length=128)
    serial_number: Optional[str] = Field(default=None, max_length=128)
    location: Optional[str] = Field(default=None, max_length=128)
    nominal_rpm: Optional[float] = Field(default=None, gt=0, le=100000)
    warn_temp_c: Optional[float] = Field(default=None, ge=-50, le=500)
    max_temp_c: Optional[float] = Field(default=None, ge=-50, le=500)
    warn_vib_rms_g: Optional[float] = Field(default=None, gt=0, le=100)
    max_vib_rms_g: Optional[float] = Field(default=None, gt=0, le=100)
    baseline_temp_c: Optional[float] = Field(default=None, ge=-50, le=300)
    status: Optional[str] = Field(default=None, max_length=32)
    notes: Optional[str] = None


class AssetOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    asset_code: str
    name: str
    asset_type: str
    manufacturer: Optional[str]
    model_number: Optional[str]
    serial_number: Optional[str]
    location: Optional[str]
    nominal_rpm: float
    warn_temp_c: float
    max_temp_c: float
    warn_vib_rms_g: float
    max_vib_rms_g: float
    baseline_temp_c: float
    status: str
    is_archived: bool
    notes: Optional[str]
    created_at: datetime
    updated_at: datetime


SensorProtocol = Literal["simulation", "serial", "mqtt", "csv_replay", "camera"]
SensorType = Literal["accelerometer", "temperature", "multimodal", "camera"]


class SensorCreate(BaseModel):
    asset_id: int
    sensor_code: str = Field(..., min_length=2, max_length=64, pattern=r"^[A-Za-z0-9_-]+$")
    name: str = Field(..., min_length=2, max_length=128)
    sensor_type: SensorType = "multimodal"
    protocol: SensorProtocol = "simulation"
    config_json: dict[str, Any] = Field(default_factory=dict)
    sampling_rate_hz: float = Field(default=1000.0, gt=0, le=50000)
    unit: str = Field(default="g", max_length=32)
    calibration_offset: float = 0.0
    calibration_scale: float = Field(default=1.0, gt=0)


class SensorUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=128)
    config_json: Optional[dict[str, Any]] = None
    sampling_rate_hz: Optional[float] = Field(default=None, gt=0, le=50000)
    unit: Optional[str] = Field(default=None, max_length=32)
    calibration_offset: Optional[float] = None
    calibration_scale: Optional[float] = Field(default=None, gt=0)


class SensorOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    asset_id: int
    sensor_code: str
    name: str
    sensor_type: str
    protocol: str
    config_json: dict[str, Any]
    sampling_rate_hz: float
    unit: str
    calibration_offset: float
    calibration_scale: float
    connection_status: str
    data_quality: str
    last_error: Optional[str]
    last_seen_at: Optional[datetime]
    created_at: datetime
