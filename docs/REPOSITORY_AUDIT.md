# VERTEX 2.0 — Phase Zero Repository Audit

**Audit Date:** 2026-12-15  
**Baseline Commit:** `314b7a4` (`main`)  
**Target Branch:** `feature/vertex-2.0`  
**Audited Path:** `c:\collegeproject\Conditioning-System-main`

---

## 1. Executive Summary

The repository contains multiple overlapping generations of a student/prototype industrial tool condition monitoring project branded across three names: **VibraSense** (`app.py`, `Minor1.py`), **VibraSense Pro 40K** (`VibraSense_Pro_40K_App.py`, `train_40K_models.py`), and **VERTEX** (`run_vertex.py`, `vertex_app.py`, `vertex_interactive_app.py`, `vertex_enhanced_final.py`).

None of the applications represent a production-ready, scientifically defensible, or internally consistent monitoring system:
- **Zero hardware acquisition, zero DSP/FFT, zero database persistence, zero automated tests, and zero REST/WebSocket APIs** exist in the baseline.
- **No Streamlit runtime** is installed in the local Python environments (`Python 3.10.11`, `3.12.10`, `3.13.14`), and `vertex_requirements.txt` omits `seaborn` (imported by `Minor1.py` and `train_40K_models.py`) and omits pinned versions for `scikit-learn` (models pickled under `1.3.0`, incompatible with `1.9.0` for `GradientBoostingClassifier`).
- Both datasets (`tool_wear_dataset.csv` and `VibraSense_Pro_MEGA_Dataset_40K.csv`) are **synthetic**, and `VibraSense_Pro_MEGA_Dataset_40K.csv` exhibits **inverted, physically impossible negative vibration RMS and peak values** for worn tools (`Healthy` RMS mean `+2.50`, `Worn` RMS mean `-1.77`).
- Multiple Streamlit apps actively **fabricate visual inspection results** (`np.random.choice`), **pad missing features with zeros**, **replace user inputs with hardcoded class vectors**, or **claim hardcoded accuracies (`94.2%`, `96.8%`) and fake telemetry**.

---

## 2. Complete Repository Inventory

| File | Size (B) | SHA-256 (prefix) | Purpose | Inputs | Outputs | Dependencies | Status | Disposition |
|---|---:|---|---|---|---|---|---|---|
| `app.py` | 5,683 | `f0333940621b4824` | Earliest VibraSense Streamlit prototype | `tool_wear_model.joblib`, `scaler.joblib`, 5 sliders | Prediction + `.png` plots | `streamlit`, `pandas`, `joblib`, `plotly` | **Broken** (`FileNotFoundError`: missing `.joblib` & `.png` files) | **Archive** (`legacy/`) |
| `Minor1.py` | 6,140 | `3d4a127e266360d0` | Training script for `app.py` | `tool_wear_dataset.csv` | `tool_wear_model.joblib`, `scaler.joblib`, 3 `.png` charts | `pandas`, `numpy`, `sklearn`, `matplotlib`, `seaborn`, `joblib` | **Scientifically invalid** (features are Uniform random noise; outputs missing from repo) | **Archive** (`legacy/`) |
| `VibraSense_Pro_40K_App.py` | 32,781 | `d3e7feb4c78fe866` | 5-tab Streamlit app training on 40K CSV at startup | `VibraSense_Pro_MEGA_Dataset_40K.csv`, sliders, image upload | On-the-fly RF predictions, Plotly 3D scatter, gauges | `streamlit`, `pandas`, `numpy`, `plotly`, `PIL`, `sklearn` | **Broken/Misleading** (visual & thermal tabs generate random feature vectors; retrains on every cold cache) | **Archive** (`legacy/`) |
| `train_40K_models.py` | 16,605 | `f8b97a5b56997bc2` | Training script for 40K dataset | `VibraSense_Pro_MEGA_Dataset_40K.csv` | `*_latest.joblib`, `models/*_20251014_235800.joblib`, `*.png`, `training_report.md` | `pandas`, `numpy`, `sklearn`, `matplotlib`, `seaborn`, `joblib` | **Flawed** (scaler fit before split = data leakage; `sklearn 1.3.0` pickle incompatibility) | **Replace** with audited pipeline in `training/` |
| `run_vertex.py` | 838 | `b631eff2ee99af0c` | Launcher running `pip install` then `vertex_app.py` | `vertex_requirements.txt` | Launches Streamlit on port 8501 | `subprocess`, `streamlit` | **Obsolete** (runs `pip install` on every launch; targets broken `vertex_app.py`) | **Archive** (`legacy/`) |
| `vertex_app.py` | 28,893 | `6a85f2bdfec3b8f6` | Dark-theme VERTEX v1 UI | 40K CSV (or fallback synthetic), 2 sliders, image upload | Fake nav pills, zero-padded predictions, `np.random` vision results | `streamlit`, `pandas`, `numpy`, `plotly`, `sklearn`, `PIL` | **Broken/Fake** (non-clickable nav HTML, random vision, hardcoded metrics) | **Archive** (`legacy/`) |
| `vertex_interactive_app.py` | 43,958 | `10315d0888f5b9d3` | VERTEX v2.1.0 with working button navigation | 40K CSV, sliders, image upload | Multi-tab UI, hardcoded 3D sine surface, `np.random` vision | `streamlit`, `pandas`, `numpy`, `plotly`, `sklearn`, `PIL` | **Broken/Fake** (hardcoded input override in Predictions, random vision, fake monitoring metrics) | **Archive** (`legacy/`) |
| `vertex_enhanced_final.py` | 48,580 | `35b38d75d69c2ed5` | VERTEX v3.0 Enhanced with Gmail SMTP & RGB rust heuristic | 40K CSV, sliders, image, Gmail credentials | Forced 3-class overrides, RGB color heuristic, SMTP email | `streamlit`, `smtplib`, `sklearn`, `plotly`, `PIL` | **Critically flawed** (discards user inputs & substitutes hardcoded vectors; fake retrain/report buttons; insecure session password) | **Archive** (`legacy/`) |
| `vertex_requirements.txt` | 143 | `—` | Unpinned dependency list | `—` | `—` | `—` | **Incomplete** (missing `seaborn`, `scikit-learn` unpinned) | **Replace** (`backend/requirements.txt`) |
| `tool_wear_dataset.csv` | 607,467 | `38a8e2662168ac9e` | 2,000-row, 17-column CSV | `—` | `—` | `—` | **Synthetic noise** (`Vib_Feature_1..5` are ~Uniform(0,10); only `VB_mm` separates classes) | **Preserve + Manifest** (`datasets/manifests/`) |
| `VibraSense_Pro_MEGA_Dataset_40K.csv` | 32,004,386 | `429ab8f523635b46` | 40,000-row, 50-column CSV | `—` | `—` | `—` | **Synthetic Gaussian** (i.i.d. rows, inverted negative RMS/Peak for Worn, non-monotonic per-tool states) | **Preserve + Manifest** (`datasets/manifests/`) |
| `*_latest.joblib` & `models/*_20251014_235800.joblib` | 14 files (root) + 12 files (`models/`) | See Baseline Results | Serialized sklearn 1.3.0 models, scalers, encoders, feature_sets | Feature vectors | Class predictions | `scikit-learn==1.3.0`, `joblib` | **Broken/Invalid** (`thermal` fails to unpickle in sklearn 1.9; `vibration` trained on inverted RMS; `models/` duplicates root `*_latest.joblib`) | **Archive** legacy artifacts; rebuild versioned registry |
| `*.png`, `*.jpg`, `*.md` | 14 files | `—` | Legacy plots and promotional/instructional markdown | `—` | `—` | `—` | **Misleading claims** (e.g., "40,000 real samples", "production-ready", "100% accuracy") | **Archive** legacy plots; replace docs |

---

## 3. Dataset Provenance Findings

1. **`tool_wear_dataset.csv`** (2,000 rows × 17 columns):
   - Classes: `Moderate`: 854, `Healthy`: 580, `Worn`: 566.
   - `CF_Feature_1..5` mean ~49.6, std ~28.8 (matches `Uniform(0, 100)` where std = 28.87) across all classes.
   - `Vib_Feature_1..5` mean ~5.0, std ~2.89 (matches `Uniform(0, 10)` where std = 2.89) across all classes.
   - `AE_Feature_1..5` mean ~2.5, std ~1.44 (matches `Uniform(0, 5)` where std = 1.44) across all classes.
   - Only `VB_mm` (`Healthy` < 0.10, `Moderate` 0.10–0.25, `Worn` > 0.25) correlates with `Wear_Class`, and `Minor1.py` excludes `VB_mm` from `X`. Thus `Minor1.py` trains on pure uniform noise.

2. **`VibraSense_Pro_MEGA_Dataset_40K.csv`** (40,000 rows × 50 columns):
   - Zero duplicates, zero missing values. Timestamps increment linearly at 2-minute intervals from `2023-01-01 00:00:00` to `2023-02-25 13:18:00`.
   - Individual tools (`T_001`..`T_200`) jump randomly across machines and transition backward from `Worn` to `Healthy` (e.g., `T_001` at index 1773 `Worn` → index 2196 `Healthy`), proving i.i.d. synthetic row generation rather than real temporal run-to-failure trajectories.
   - **Critical physical inversion**: `Vib_Feature_1_RMS` has mean `+2.50` (`Healthy`), `+0.17` (`Moderate`), `-1.77` (`Worn`). `Vib_Feature_2_Peak` has mean `+1.92` (`Healthy`), `-0.49` (`Moderate`), `-2.29` (`Worn`). RMS and peak vibration amplitude cannot physically be negative, and wear increases vibration rather than decreasing it.

---

## 4. Security Review of Existing Code

- **Unsafe deserialization**: All apps call `joblib.load()` on unverified `.joblib` files without checksum validation or safe loading controls. (Binary header inspection confirmed the existing files in this commit contain only standard `sklearn` and `numpy` objects.)
- **Credential handling**: `vertex_enhanced_final.py` stores the user's Gmail address and App Password in plain-text Streamlit `session_state` and transmits directly via `smtplib` with no rate-limiting or environment-based fallback.
- **No auth / CORS / input sanitization**: All Streamlit apps lack authentication, API validation, upload size enforcement (beyond Streamlit defaults), or audit logging.
- **Git history**: No `.git` directory existed in the downloaded archive; no secrets were found in the repository files.
