# VERTEX 2.0 — System Architecture

## 1. Overview

VERTEX 2.0 is a modular, full-stack industrial condition monitoring and predictive maintenance platform built with **FastAPI + Python 3.12** on the backend and **React + TypeScript + Vite + Tailwind CSS** on the frontend, persisted in **SQLite** (SQLAlchemy 2.0 + Alembic, PostgreSQL-compatible).

```mermaid
flowchart LR
    subgraph Sources["Data Acquisition Modes (Isolated)"]
        LIVE["Live Hardware\n(Serial / ADXL345 / MQTT / USB Cam)"]
        SIM["Physical Simulation Engine\n(Seeded Triaxial + Thermal)"]
        REPLAY["Dataset Replay\n(Validated CSV Streams)"]
    end

    subgraph Backend["FastAPI Backend (/api/v1)"]
        ADAPTERS["Sensor Adapters\n(Calibration, Quality, Saturation, Disconnect)"]
        DSP["NumPy / SciPy DSP Engine\n(Detrend, FFT, PSD, 13 Time + Spectral Features)"]
        ML["Audited ML & Modality Engines\n(Vibration, Anomaly, Thermal, Vision, RUL, Fusion)"]
        ALERTS["Alert Engine\n(Dedup, Cooldown, Persistence, Sim Isolation)"]
        DB[("SQLite / PostgreSQL\n18 Relational Tables")]
        WS["WebSocket Hub\n(Bounded Queues + Heartbeat)"]
        AI["VERTEX Intelligence\n(Read-Only Tools + Ollama / Fallback)"]
    end

    subgraph Frontend["React + TypeScript Command Centre"]
        UI["14 Operational Pages\n(Command Centre, Live, Analytics, Sim Lab, Models, Alerts...)"]
    end

    Sources --> ADAPTERS --> DSP --> ML
    ADAPTERS --> DB
    ML --> ALERTS --> DB
    ML --> DB
    DSP --> WS --> UI
    AI --> DB
    UI -->|REST / WebSocket| Backend
```

## 2. Mode & Provenance Isolation

Every acquisition session, reading, feature window, prediction, health assessment, and alert carries a mandatory `data_source` (`live` | `simulation` | `replay` | `upload`).
- Starting a new session on an asset terminates any prior session for that asset cleanly.
- Simulated alerts are blocked from triggering external email notifications.
- Live mode never generates synthetic fallback values when hardware is disconnected.

## 3. Database Schema (18 Tables)

Implemented in `backend/app/database/models.py` and managed via Alembic (`backend/migrations/`):
- Core fleet: `users`, `assets`, `sensors`
- Telemetry & DSP: `acquisition_sessions`, `sensor_readings`, `signal_windows`, `extracted_features`
- Intelligence & Registry: `model_versions`, `predictions`, `health_assessments`, `inspection_records`, `dataset_manifests`, `training_jobs`, `simulation_sessions`
- Operations & Governance: `alerts`, `maintenance_records`, `system_configs`, `audit_logs`
