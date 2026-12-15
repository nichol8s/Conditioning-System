# VERTEX 2.0 — Model Cards

## 1. `vertex-vib-clf` (v2.0.0) — Vibration Condition Classifier
- **Algorithm:** `RandomForestClassifier` (180 trees, max_depth=12, balanced class weights) inside `StandardScaler` Pipeline
- **Task:** 3-class vibration condition (`Healthy`, `Moderate`, `Severe`) + `unknown` abstention
- **Training Data:** `vertex_physical_vibration_v1` (504 train / 180 val / 180 test windows, grouped by `machine_id`)
- **Evaluation:** Test Balanced Accuracy `1.0000`, Macro F1 `1.0000`, Brier `0.0087` on held-out simulated machines
- **Status:** `active` (verified on simulated waveforms)
- **Known Limitations:** Trained on physically simulated triaxial waveforms (`SimulationConfig`). Must be retrained/validated on real machine recordings before field production reliance.

## 2. `vertex-anom-iforest` (v2.0.0) — Operating-Context Anomaly Detector
- **Algorithm:** `IsolationForest` (150 estimators, contamination=0.05) inside `StandardScaler` Pipeline
- **Task:** Unsupervised deviation scoring relative to `Healthy` operating envelope across 900–3000 RPM and 25–95% load
- **Evaluation:** `9.68%` false alarm rate on held-out `Healthy` windows; `100%` detection rate on held-out `Severe` fault windows
- **Status:** `active`
- **Known Limitations:** Outputs a statistical outlier index (`0..1`), NOT a calibrated probability of mechanical failure.

## 3. `cv-hsv-texture-baseline-v1` — Vision Corrosion Heuristic
- **Algorithm:** OpenCV Laplacian sharpness + brightness/glare quality gate + HSV iron-oxide hue & Sobel edge-density heuristic
- **Status:** `experimental` (corrosion screening only); supervised cracks/tool-wear CNN is `unavailable`
- **Known Limitations:** Color/texture heuristic sensitive to lighting, painted surfaces, and background clutter. No labeled industrial defect image dataset was present in the repository.

## 4. RUL Trend Estimator (`backend/app/ml/rul/engine.py`)
- **Algorithm:** Linear `Ridge` degradation trend on historical `HealthAssessment` scores
- **Status:** `experimental` when $\ge 8$ degrading assessments exist; otherwise `unavailable` (`"Remaining useful life estimation is unavailable for this asset."`)
- **Known Limitations:** Never extrapolates from single inspections or non-degrading trends.
