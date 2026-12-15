# VERTEX 2.0 — Security & Privacy Review

## 1. Controls Implemented
- **Environment-Based Secrets:** SMTP credentials, JWT signing key, and optional external LLM keys are loaded exclusively via `.env` / environment variables (`pydantic-settings`). `PUT /api/v1/config` explicitly blocks writing `smtp_password`, `secret_key`, or `external_llm_api_key` into the database, and `GET /api/v1/config` never returns secret values.
- **Deserialization Integrity:** Model artifacts in `models/artifacts/` are verified by SHA-256 checksum (`load_verified_bundle`) prior to `joblib.load()`. Legacy unverified pickles were archived under `legacy/models/`.
- **Upload & Path Traversal Protection:** CSV and image uploads validate extensions/PIL image formats, enforce `VERTEX_MAX_UPLOAD_MB` (`25 MB`), sanitize filenames via strict allowlist regex, and resolve paths with `safe_resolve_child()`.
- **Localhost Binding & Restricted CORS:** Default bind host is `127.0.0.1` and CORS allows only explicit Vite dev/preview origins (`127.0.0.1:5173`, `localhost:5173`, etc.).
- **Authentication & Hashing:** Optional JWT Bearer authentication (`VERTEX_AUTH_ENABLED=true` for non-local deployments) with `bcrypt` password hashing (`backend/app/core/security.py`).
- **AI Assistant Safety:** VERTEX Intelligence is strictly read-only, executes zero shell/SQL commands, treats retrieved/uploaded text as untrusted data, and keeps external LLM disabled by default (`VERTEX_EXTERNAL_LLM_ENABLED=false`).
- **Git History Check:** Initialized fresh baseline commit `314b7a4` after verifying zero credentials existed in the downloaded repository files.

## 2. Known Security Considerations for Production Deployment
- For multi-user or networked deployments, set `VERTEX_AUTH_ENABLED=true`, configure a strong 32+ byte `VERTEX_SECRET_KEY`, place FastAPI behind HTTPS/TLS reverse proxy, and restrict `VERTEX_CORS_ORIGINS` to the deployed origin.
