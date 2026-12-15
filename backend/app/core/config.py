from functools import lru_cache
from pathlib import Path
from typing import List
from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT_DIR = Path(__file__).resolve().parents[3]
BACKEND_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_prefix="VERTEX_",
        env_file=str(ROOT_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "VERTEX 2.0"
    app_version: str = "2.0.0"
    env: str = "development"
    host: str = "127.0.0.1"
    port: int = 8000
    log_level: str = "INFO"
    cors_origins: List[str] = Field(
        default_factory=lambda: [
            "http://127.0.0.1:5173",
            "http://localhost:5173",
            "http://127.0.0.1:4173",
            "http://localhost:4173",
        ]
    )

    # Security
    auth_enabled: bool = False
    secret_key: str = "dev-only-insecure-secret-change-for-non-local-deployments"
    token_expire_minutes: int = 480

    # Database
    database_url: str = f"sqlite:///{(BACKEND_DIR / 'vertex.db').as_posix()}"
    raw_retention_hours: int = 24
    max_upload_mb: int = 25

    @field_validator("database_url")
    @classmethod
    def resolve_relative_sqlite_url(cls, v: str) -> str:
        if v.startswith("sqlite:///./") or v.startswith("sqlite:///../"):
            rel = v[len("sqlite:///"):]
            # Anchor relative paths like ./backend/vertex.db against ROOT_DIR so working directory doesn't break startup
            candidate = (ROOT_DIR / rel).resolve()
            if not candidate.parent.exists() and rel.startswith("./"):
                candidate = (BACKEND_DIR / rel[2:]).resolve()
            candidate.parent.mkdir(parents=True, exist_ok=True)
            return f"sqlite:///{candidate.as_posix()}"
        return v

    # Paths
    datasets_dir: Path = ROOT_DIR / "datasets"
    models_dir: Path = ROOT_DIR / "models"
    uploads_dir: Path = BACKEND_DIR / "data" / "uploads"
    reports_dir: Path = BACKEND_DIR / "data" / "reports"

    # Notifications (SMTP)
    smtp_enabled: bool = False
    smtp_host: str = "smtp.gmail.com"
    smtp_port: int = 587
    smtp_username: str = ""
    smtp_password: str = ""
    smtp_from: str = ""
    smtp_to: str = ""
    smtp_use_mock: bool = True

    # AI Assistant (VERTEX Intelligence)
    ollama_enabled: bool = True
    ollama_base_url: str = "http://127.0.0.1:11434"
    ollama_model: str = "qwen3:4b"
    external_llm_enabled: bool = False
    external_llm_api_key: str = ""


@lru_cache
def get_settings() -> Settings:
    settings = Settings()
    settings.uploads_dir.mkdir(parents=True, exist_ok=True)
    settings.reports_dir.mkdir(parents=True, exist_ok=True)
    (settings.models_dir / "registry").mkdir(parents=True, exist_ok=True)
    (settings.models_dir / "artifacts").mkdir(parents=True, exist_ok=True)
    return settings
