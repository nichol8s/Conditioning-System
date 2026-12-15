# VERTEX 2.0 — Bug Register

Classification:
- **P0**: Critical functionality, safety, data integrity, or security
- **P1**: Major functionality defect
- **P2**: Performance, reliability, or usability issue
- **P3**: Optional improvement

---

### BUG-001 [P0]: Hardcoded Input Override Fabricates Predictions
- **Affected Files:** `vertex_enhanced_final.py` (L630–645, L975–989), `vertex_interactive_app.py` (L1077–1086)
- **Evidence:** In `vertex_enhanced_final.py`, user slider values (`rms_val`, `peak_val`, `temp_val`) are discarded and replaced by three fixed vectors (`[8.8, 7.2, 2.5, -1.5, 18.0]`, `[5.5, 4.2, 0.8, -0.2, 12.5]`, or `[2.5, 1.8, -1.2, 0.3, 8.0]`) via an `if/elif/else` rule before calling `model.predict()`.
- **Reproduction:** Enter any RMS > 7 in `vertex_enhanced_final.py` Predictions tab; the model always receives the exact same constant array `[8.8, 7.2, 2.5, -1.5, 18.0]`.
- **Proposed Resolution:** Remove all hardcoding; extract real features from signal windows or validated inputs and run true model inference with OOD/confidence checks.
- **Verification Criteria:** Unit and integration tests verify predictions vary continuously with input features and match trained model behavior.

### BUG-002 [P0]: Synthetic 40K Dataset Has Inverted & Physically Impossible Vibration Features
- **Affected Files:** `VibraSense_Pro_MEGA_Dataset_40K.csv`, `train_40K_models.py`, `vibration_model_latest.joblib`
- **Evidence:** Per-class statistics show `Vib_Feature_1_RMS` mean is `+2.50` (`Healthy`), `+0.17` (`Moderate`), `-1.77` (`Worn`), and `Vib_Feature_2_Peak` is `+1.92`, `-0.49`, `-2.29`. Testing `vibration_model_latest.joblib` on `[8.8, 7.2, 2.5, -1.5, 18.0]` yields `Moderate` (`92.95%`) with only `0.02%` probability for `Worn`; `[5.5, 4.2, 0.8, -0.2, 12.5]` yields `Healthy` (`98.93%`).
- **Reproduction:** Run `joblib.load('vibration_model_latest.joblib')` and predict on positive high-RMS vectors from `ENHANCED_FIXES_README.md`.
- **Proposed Resolution:** Quarantine `VibraSense_Pro_MEGA_Dataset_40K.csv` with a clear synthetic/flawed manifest; build a physically grounded signal simulation + DSP feature pipeline (non-negative RMS, Peak, FFT, Kurtosis) and train/validate models on physically consistent data (and documented public datasets where available).
- **Verification Criteria:** Trained vibration classifier predicts `Healthy` for low-RMS/normal signals and `Moderate`/`Severe` wear for elevated RMS/crest/harmonic signals, verified by ML unit tests.

### BUG-003 [P0]: Random / Fabricated Visual & Thermal Predictions
- **Affected Files:** `vertex_app.py` (L801–803), `vertex_interactive_app.py` (L905–908), `VibraSense_Pro_40K_App.py` (L665–680, L756–762)
- **Evidence:** `vertex_app.py` and `vertex_interactive_app.py` call `np.random.choice(['Clean', 'Moderate Rust', 'Heavy Rust'])` and `np.random.uniform(0.85, 0.98)` when analyzing uploaded images. `VibraSense_Pro_40K_App.py` feeds 10 `np.random.uniform(0, 1)` numbers into `visual_model` and 3 `np.random.*` numbers into `thermal_model`.
- **Reproduction:** Upload any image in `vertex_app.py` or `VibraSense_Pro_40K_App.py`; output is random.
- **Proposed Resolution:** Replace with deterministic image quality checks + documented computer vision inference (and explicit `unavailable` state when a validated defect model is absent), plus real thermal metrics/thresholds/anomaly detection.
- **Verification Criteria:** Repeated uploads of identical images yield deterministic outputs; invalid images are rejected; unavailable CV defect classes are explicitly reported.

### BUG-004 [P0]: `thermal_model_latest.joblib` Fails to Unpickle on Modern scikit-learn
- **Affected Files:** `thermal_model_latest.joblib`, `models/thermal_model_20251014_235800.joblib`
- **Evidence:** Loading in `Python 3.13` / `scikit-learn 1.9.0` fails with `ModuleNotFoundError: No module named 'sklearn.ensemble._gb_losses'` (artifact serialized under `scikit-learn 1.3.0`).
- **Reproduction:** `joblib.load('thermal_model_latest.joblib')` in `scikit-learn >= 1.4`.
- **Proposed Resolution:** Retire legacy sklearn 1.3.0 pickles to `legacy/`; train models under pinned environment versions with a versioned Model Registry storing runtime metadata and SHA-256 checksums.
- **Verification Criteria:** All registered models load cleanly in the target runtime and pass checksum + schema verification tests.

### BUG-005 [P0]: Training/Inference Feature Schema Mismatch & Zero-Padding
- **Affected Files:** `vertex_app.py` (L557), `vertex_interactive_app.py` (L530, L1085), `VibraSense_Pro_40K_App.py` (L281, L756), `train_40K_models.py` (L68–70)
- **Evidence:** `vertex_app.py` pads 3 of 5 vibration features with zeros (`[vib_1, vib_2, 0, 0, 0]`). `train_40K_models.py` trains `thermal` on 8 features, while `VibraSense_Pro_40K_App.py` trains/infers on 5 features.
- **Proposed Resolution:** Enforce strict Pydantic feature schemas and registry feature-list validation before inference.
- **Verification Criteria:** Schema mismatch raises explicit HTTP 422 / validation error; zero-padding is eliminated.

### BUG-006 [P0]: Data Leakage in `train_40K_models.py`
- **Affected Files:** `train_40K_models.py` (L95–112)
- **Evidence:** `df[features].mean()` imputation and `StandardScaler.fit_transform(X)` are executed on the entire 40,000-row dataset prior to `train_test_split`, and random row splitting ignores `Machine_ID`/`Tool_ID` and `Timestamp`.
- **Proposed Resolution:** Split (grouped/time-aware) into train/val/test BEFORE fitting imputers, scalers, or encoders; verify in ML test suite.
- **Verification Criteria:** Pipeline uses `sklearn.pipeline.Pipeline` fit strictly on training fold.

### BUG-007 [P0]: Legacy `app.py` Crashes on Startup (`FileNotFoundError`)
- **Affected Files:** `app.py` (L15–19, L88, L96, L104)
- **Evidence:** `app.py` attempts to load `tool_wear_model.joblib`, `scaler.joblib`, and `.png` images that do not exist in the repository (only `.jpg` images exist).
- **Proposed Resolution:** Archive `app.py` to `legacy/` and build FastAPI + React replacement.

### BUG-008 [P1]: `tool_wear_dataset.csv` Features Are Uniform Random Noise
- **Affected Files:** `tool_wear_dataset.csv`, `Minor1.py`
- **Evidence:** `CF_Feature_1..5`, `Vib_Feature_1..5`, `AE_Feature_1..5` have identical Uniform means/stds across `Healthy`, `Moderate`, and `Worn` classes; only `VB_mm` (excluded from `X`) carries class signal.
- **Proposed Resolution:** Document in dataset manifest; do not use for vibration model training.

### BUG-009 [P1]: Non-Functional UI Controls & Fabricated Dashboard Metrics
- **Affected Files:** `vertex_app.py` (L421–429, L603–737, L865–889), `vertex_interactive_app.py` (L618–768, L777–823, L874–880, L1029–1056, L1177–1195), `vertex_enhanced_final.py` (L564, L1185, L1203–1232)
- **Evidence:** Non-clickable HTML nav pills (`vertex_app.py`), hardcoded `94.2%` / `96.8%` accuracy, hardcoded `1,247` predictions, fake `Retrain Models` (`time.sleep(3)`), unimplemented `Generate Report` and `System Diagnostics` buttons, hardcoded timelines and `np.random` monitoring charts.
- **Proposed Resolution:** Replace completely with React/TypeScript frontend backed by real FastAPI endpoints and SQLite persistence.

### BUG-010 [P1]: Missing Dependencies & Broken Environment Packaging
- **Affected Files:** `vertex_requirements.txt`, `run_vertex.py`
- **Evidence:** `streamlit` is not installed; `vertex_requirements.txt` lacks `seaborn` and pins no versions; `run_vertex.py` executes `pip install` on every launch.
- **Proposed Resolution:** Create pinned `backend/requirements.txt`, `frontend/package.json` + lockfile, and clean `scripts/setup.ps1`.

### BUG-011 [P2]: Plain-Text Credential Storage & Unbounded Retraining on Cold Start
- **Affected Files:** `vertex_enhanced_final.py` (L34, L1131), `VibraSense_Pro_40K_App.py` (L228–309)
- **Evidence:** SMTP credentials stored in session state without environment config; 40K RandomForest models retrained inside the Streamlit request thread on startup.
- **Proposed Resolution:** Environment-based SMTP config (`pydantic-settings`), mock email provider for tests, and decoupled background training jobs in FastAPI.
