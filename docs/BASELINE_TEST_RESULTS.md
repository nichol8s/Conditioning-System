# VERTEX 2.0 — Baseline Test & Verification Results

**Test Date:** 2026-12-15  
**Baseline Commit:** `314b7a4` (`main`)

---

## 1. Environment Discovery

| Component | Detected Version / Path | Status |
|---|---|---|
| OS | Windows 11 | Available |
| GPU | NVIDIA GeForce RTX 3050 Laptop GPU (4096 MiB, Driver 596.49) | Available (`nvidia-smi` verified) |
| Python 3.12 | `Python 3.12.10` (`...\Python312\python.exe`) — `fastapi 0.109.2`, `uvicorn 0.27.1`, `SQLAlchemy 2.0.51`, `numpy 1.26.4`, `pandas 3.0.5`, `pydantic 2.6.1` | Available |
| Python 3.13 | `Python 3.13.14` (`...\Python313\python.exe`) — `scikit-learn 1.9.0`, `scipy 1.18.1`, `joblib 1.6.0` | Available |
| Python 3.10 | `Python 3.10.11` (`...\Python310\python.exe`) | Available |
| Node.js / npm | `Node v22.14.0`, `npm 10.9.2` | Available |
| Git | `git version 2.50.1.windows.1` | Available |
| Ollama | `ollama version 0.40.21`, local model `qwen3:4b` (2.5 GB) | Available |
| Streamlit | Not installed in Python 3.10, 3.12, or 3.13 | Missing (`No module named streamlit`) |

---

## 2. Baseline Execution Checks

### Check 1: Legacy Streamlit Application Launch
- **Command:** `python -m streamlit --version` across Python 3.10, 3.12, 3.13
- **Observed Result:** Failed (`No module named streamlit`).
- **Static Inspection Result (`app.py`):** Would fail immediately on L15 with `FileNotFoundError` because `tool_wear_model.joblib` and `scaler.joblib` are absent from the repository.

### Check 2: Joblib Artifact Provenance & Deserialization (`Python 3.13` / `scikit-learn 1.9.0`)
First inspected raw pickle header symbols prior to loading: only `sklearn`, `numpy`, `joblib` symbols present. Then tested deserialization:

| Artifact | Algorithm / Type | Load Result (`sklearn 1.9.0`) | Expected Features |
|---|---|---|---|
| `vibration_model_latest.joblib` | `LogisticRegression` | Loaded with `InconsistentVersionWarning` (`1.3.0` → `1.9.0`) | 5 (`Vib_Feature_1_RMS`..`5_CrestFactor`) |
| `multimodal_model_latest.joblib` | `LogisticRegression` | Loaded with `InconsistentVersionWarning` | 26 |
| `visual_model_latest.joblib` | `RandomForestClassifier` | Loaded with `InconsistentVersionWarning` | 10 |
| `thermal_model_latest.joblib` | `GradientBoostingClassifier` | **FAILED**: `ModuleNotFoundError: No module named 'sklearn.ensemble._gb_losses'` | 8 |

### Check 3: Reproduction of Repeated / Wrong Vibration Prediction Bug
Tested `vibration_model_latest.joblib` + `vibration_scaler_latest.joblib` + `vibration_encoder_latest.joblib` against test vectors documented in `ENHANCED_FIXES_README.md` and `app.py`:

| Input `[RMS, Peak, Kurtosis, Skewness, CrestFactor]` | Expected Physical Condition | Actual Model Prediction | Class Probabilities `[Healthy, Moderate, Worn]` |
|---|---|---|---|
| `[0.5, 1.2, -0.8, 0.1, 5.0]` (`app.py` default) | Healthy | `Healthy` | `[1.0000, 0.0000, 0.0000]` |
| `[2.5, 1.8, -1.2, 0.3, 8.0]` (`Healthy` test case) | Healthy | `Healthy` | `[1.0000, 0.0000, 0.0000]` |
| `[5.5, 4.2, 0.8, -0.2, 12.5]` (`Moderate` test case) | Moderate | **`Healthy` (WRONG)** | `[0.9893, 0.0107, 0.0000]` |
| `[8.8, 7.2, 2.5, -1.5, 18.0]` (`Worn` test case) | Worn | **`Moderate` (WRONG)** | `[0.0703, 0.9295, 0.0002]` |
| `[0.0, 0.0, 0.0, 0.0, 0.0]` | Zero signal | `Healthy` | `[1.0000, 0.0000, 0.0000]` |

**Root Cause Confirmed:** `VibraSense_Pro_MEGA_Dataset_40K.csv` generated `Healthy` with positive RMS/Peak (`+2.50`, `+1.92`) and `Worn` with negative RMS/Peak (`-1.77`, `-2.29`), inverting physical reality.

### Check 4: Dataset Integrity Audit
- `tool_wear_dataset.csv`: 2,000 rows, 17 columns; `Vib_Feature_1..5` are uniform random noise across all classes (`mean ~ 5.0, std ~ 2.89`).
- `VibraSense_Pro_MEGA_Dataset_40K.csv`: 40,000 rows, 50 columns; 0 missing, 0 duplicates; synthetic i.i.d. draws with non-monotonic tool states and physically invalid negative RMS/Peak values.

### Check 5: Existing Automated Tests
- **Count:** `0` test files in repository.
