# VERTEX 2.0 — Machine Learning Methodology

## 1. Scientific Principles & Fixes Over Legacy Code
Legacy scripts (`train_40K_models.py`, `Minor1.py`, `vertex_enhanced_final.py`) suffered from:
- Data leakage (`StandardScaler` fit on full dataset prior to splitting)
- Random row splitting ignoring machine/tool groups
- Physically impossible negative vibration RMS values (`-1.77` for `Worn`)
- Input overrides substituting hardcoded vectors for user measurements

VERTEX 2.0 enforces:
1. **Group-Aware Splitting (`GroupShuffleSplit` on `machine_id`)**: All windows from any given machine reside exclusively in `train` (60%), `validation` (20%), or `test` (20%).
2. **Leakage-Free Pipelines**: `sklearn.pipeline.Pipeline([("scaler", StandardScaler()), ("clf", ...)])` is fit strictly on `X_train`.
3. **Validation-Driven Selection**: Candidate algorithms (`LogisticRegression`, `RandomForestClassifier`, `GradientBoostingClassifier`) are compared on validation macro F1 / balanced accuracy; the held-out test set is evaluated once on the selected winner.
4. **OOD & Abstention Guardrails**: Inference computes per-feature z-scores against training mean/std; extreme OOD (`max |z| > 6.0`) or low confidence (`< 0.55`) triggers `abstained: true` and `predicted_class: "unknown"`.

## 2. Canonical Vibration Feature Vector (12 Features)
Extracted directly from `analyze_signal_window()` (`backend/app/ml/vibration/engine.py`):
1. `rms_g` (g)
2. `peak_g` (g)
3. `crest_factor`
4. `kurtosis` (Pearson)
5. `skewness`
6. `dominant_freq_hz` (Hz)
7. `spectral_centroid_hz` (Hz)
8. `spectral_entropy`
9. `low_band_energy`
10. `high_band_energy`
11. `velocity_rms_mms` (mm/s)
12. `rpm_norm` (`RPM / 1800.0`)

## 3. Observed Evaluation Results (`vertex_physical_vibration_v1`)
- **Dataset**: 864 simulated triaxial waveform windows across 24 machines (`SIM_M001`..`SIM_M024`); split `504` train / `180` val / `180` test.
- **Validation Comparison (Macro F1)**:
  - `logistic_regression`: `0.9880`
  - `random_forest`: `1.0000` (selected)
  - `gradient_boosting`: `0.9940`
- **Held-Out Test Metrics (Random Forest)**:
  - Accuracy: `1.0000`, Balanced Accuracy: `1.0000`, Macro F1: `1.0000`, Multiclass Brier Score: `0.0087`
  - Inference Latency: `0.2362 ms/sample`
  - Confusion Matrix (`Healthy`, `Moderate`, `Severe`): `[[77, 0, 0], [0, 58, 0], [0, 0, 45]]`
- **Isolation Forest Anomaly Detector** (fit strictly on `260` `Healthy` training windows):
  - Held-out test `Healthy` false-alarm rate: `0.0968`
  - Held-out test `Severe` detection rate: `1.0000`
