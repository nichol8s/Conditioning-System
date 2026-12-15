from datetime import datetime
from typing import Any, Literal, Optional
from pydantic import BaseModel, ConfigDict, Field


class AlertAckRequest(BaseModel):
    actor: str = "operator"


class AlertResolveRequest(BaseModel):
    actor: str = "operator"
    note: str = Field(..., min_length=2, max_length=1000)


class AlertOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    asset_id: int
    sensor_id: Optional[int]
    session_id: Optional[int]
    data_source: str
    category: str
    severity: str
    title: str
    message: str
    dedup_key: str
    occurrence_count: int
    status: str
    acknowledged_by: Optional[str]
    acknowledged_at: Optional[datetime]
    resolved_by: Optional[str]
    resolved_at: Optional[datetime]
    resolution_note: Optional[str]
    escalated: bool
    metadata_json: dict[str, Any]
    first_seen_at: datetime
    last_seen_at: datetime


class MaintenanceCreate(BaseModel):
    asset_id: int
    title: str = Field(..., min_length=3, max_length=200)
    maintenance_type: Literal["preventive", "corrective", "inspection", "calibration"] = "preventive"
    priority: Literal["low", "medium", "high", "critical"] = "medium"
    scheduled_for: Optional[datetime] = None
    assigned_to: Optional[str] = Field(default=None, max_length=128)
    notes: Optional[str] = None
    cost_usd: Optional[float] = Field(default=None, ge=0)


class MaintenanceUpdate(BaseModel):
    status: Optional[Literal["scheduled", "in_progress", "completed", "cancelled"]] = None
    priority: Optional[Literal["low", "medium", "high", "critical"]] = None
    scheduled_for: Optional[datetime] = None
    assigned_to: Optional[str] = Field(default=None, max_length=128)
    notes: Optional[str] = None
    cost_usd: Optional[float] = Field(default=None, ge=0)


class MaintenanceOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    asset_id: int
    work_order_code: str
    title: str
    maintenance_type: str
    priority: str
    status: str
    scheduled_for: Optional[datetime]
    completed_at: Optional[datetime]
    assigned_to: Optional[str]
    notes: Optional[str]
    cost_usd: Optional[float]
    created_at: datetime


class AssistantQueryRequest(BaseModel):
    question: str = Field(..., min_length=2, max_length=2000)
    asset_id: Optional[int] = None
    data_source: Optional[Literal["live", "simulation", "replay"]] = None
    use_llm: bool = True


class SystemConfigUpdate(BaseModel):
    configs: dict[str, Any]
