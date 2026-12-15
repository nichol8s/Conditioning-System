# Browser performance sample

At 1440 by 900, headless Chrome on the local machine averaged 120.3 animation intervals containing WebGL drawElements calls per second over three seconds on the homepage. A separate two-second requestAnimationFrame sample averaged 120.6 callbacks per second. These are short browser measurements with the test runner allowing software WebGL. They do not identify the GPU, establish presented frame rate or measure extended lab load.

The lazy motor chunk was 858.22 kB minified and 232.39 kB gzip. Vite issued a chunk size warning. The model uses merged geometry, capped device pixel ratio, static environment lighting and offscreen rendering suspension. Sustained memory use and context loss under load remain unmeasured.

---

## Earlier release notes

# VERTEX 2.0 — Performance & Resource Report

**Hardware Environment:** Windows 11, Intel Core i5, 16 GB RAM, NVIDIA GeForce RTX 3050 Laptop GPU (4096 MiB VRAM, Driver 596.49), Python 3.12.10, Node v22.14.0.

## 1. Measured API & Inference Latencies (10-Request Trials)

| Endpoint / Operation | Min (ms) | Mean (ms) | Max (ms) | Notes |
|---|---:|---:|---:|---|
| `GET /api/v1/health` | 0.85 | 3.90 | 30.02 | Liveness probe |
| `GET /api/v1/assets` | 1.55 | 2.23 | 6.19 | SQLite WAL read |
| `GET /api/v1/dashboard/summary` | 3.37 | 3.82 | 5.80 | Multi-table summary |
| `GET /api/v1/models` | 1.59 | 1.81 | 2.38 | Registry list |
| `GET /api/v1/ready` | 177.80 | 189.33 | 201.46 | Includes live Ollama `/api/tags` check |
| `POST /api/v1/predictions/vibration` | — | 19.91 | — | Internal RF model inference: `16.19 ms` (`0.236 ms/sample` batch) |
| `POST /api/v1/assistant/query` (`qwen3:4b`) | — | 23,439.3 | — | Includes cold-loading `qwen3:4b` (2.5 GB) into 4 GB GPU |

## 2. Measured Process Memory Footprint (Windows Working Set)
- **Backend (`uvicorn` + FastAPI + cached ML models):** ~110.7 MB (`python` 106.5 MB + `uvicorn` 4.2 MB)
- **Frontend (Vite dev server):** ~50.4 MB (`node`)
- **Frontend Production Bundle (`vite build`):** built in `4.79s` (`212.76 kB` gzip JS, `4.27 kB` gzip CSS).

## 3. Resource & Backpressure Safeguards
- Bounded sensor buffers (`deque(maxlen=4096)`), bounded WebSocket per-client queues (`maxsize=32`, oldest-frame drop on backpressure), downsampled telemetry frames (`<= 60` points/frame), and rolling raw reading retention (`VERTEX_RAW_RETENTION_HOURS=24`).
- SQLite configured with `journal_mode=WAL`, `foreign_keys=ON`, `synchronous=NORMAL`.
