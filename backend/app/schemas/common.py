from datetime import datetime
from typing import Any, Literal, Optional
from pydantic import BaseModel, Field

DataSource = Literal["live", "simulation", "replay", "upload"]
SeverityLevel = Literal["info", "warning", "critical"]


class ErrorResponse(BaseModel):
    error: str
    detail: Any = None
    request_id: Optional[str] = None


class HealthResponse(BaseModel):
    status: str
    app_name: str
    version: str
    timestamp: datetime


class ReadinessResponse(BaseModel):
    ready: bool
    database: bool
    models_loaded: int
    ollama_available: bool
    details: dict[str, Any] = Field(default_factory=dict)


class PaginatedResponse(BaseModel):
    total: int
    limit: int
    offset: int
    items: list[Any]
