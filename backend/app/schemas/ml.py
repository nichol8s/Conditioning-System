from datetime import datetime
from typing import Any, Literal, Optional
from pydantic import BaseModel, ConfigDict, Field


class VibrationPredictRequest(BaseModel):
    asset_id: int
    data_source: Literal["live", "simulation", "replay", "upload"] = "simulation"
    session_id: Optional[int] = None
    features: dict[str, float]


class ThermalAnalyzeRequest(BaseModel):
    asset_id: int
    data_source: Literal["live", "simulation", "replay", "upload"] = "simulation"
    session_id: Optional[int] = None
    current_temp_c: float = Field(..., ge=-100.0, le=500.0)
    history_temps_c: list[float] = Field(default_factory=list)
    history_timestamps_s: list[float] = Field(default_factory=list)
    ambient_temp_c: Optional[float] = Field(default=25.0, ge=-50.0, le=100.0)
    rpm: Optional[float] = Field(default=None, gt=0)
    load_pct: Optional[float] = Field(default=None, ge=0, le=150)


class FusionEvaluateRequest(BaseModel):
    asset_id: int
    data_source: Literal["live", "simulation", "replay", "upload"] = "simulation"
    session_id: Optional[int] = None
    vibration_result: Optional[dict[str, Any]] = None
    vision_result: Optional[dict[str, Any]] = None
    thermal_result: Optional[dict[str, Any]] = None
    anomaly_result: Optional[dict[str, Any]] = None
    weights: Optional[dict[str, float]] = None
    sensor_available: bool = True
    stale_data: bool = False


class TrainingStartRequest(BaseModel):
    modality: Literal["vibration", "anomaly", "thermal"] = "vibration"
    algorithm: Literal["random_forest", "gradient_boosting", "logistic_regression", "isolation_forest"] = "random_forest"
    dataset_name: str = "vertex_physical_vibration_v1"
    test_size: float = Field(default=0.2, ge=0.1, le=0.4)
    val_size: float = Field(default=0.2, ge=0.1, le=0.4)
    random_state: int = 42
    hyperparams: dict[str, Any] = Field(default_factory=dict)


class ModelVersionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    model_id: str
    name: str
    modality: str
    version: str
    algorithm: str
    training_date: datetime
    dataset_version: str
    feature_schema_json: list[str]
    preprocessing_json: dict[str, Any]
    metrics_json: dict[str, Any]
    artifact_path: str
    artifact_checksum: str
    runtime_requirements_json: dict[str, Any]
    status: str
    is_active: bool
    known_limitations: str


class TrainingJobOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    job_code: str
    modality: str
    dataset_name: str
    algorithm: str
    hyperparams_json: dict[str, Any]
    status: str
    progress_pct: float
    current_stage: str
    metrics_json: dict[str, Any]
    resulting_model_id: Optional[int]
    error_message: Optional[str]
    cancel_requested: bool
    started_at: Optional[datetime]
    finished_at: Optional[datetime]
    created_at: datetime
