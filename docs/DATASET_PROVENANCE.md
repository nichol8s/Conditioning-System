# VERTEX 2.0 — Dataset Provenance & Manifests

Every dataset in the workspace has a corresponding JSON manifest under `datasets/manifests/`.

## 1. Legacy Datasets (Quarantined)

### `VibraSense_Pro_MEGA_Dataset_40K.csv`
- **Location:** `datasets/synthetic/VibraSense_Pro_MEGA_Dataset_40K.csv`
- **Manifest:** `datasets/manifests/vibra_sense_40k_legacy.json`
- **Records:** 40,000 rows × 50 columns (0 missing, 0 duplicates)
- **Classification:** `synthetic` (`quarantined_do_not_train`)
- **Audit Findings:**
  - Synthetic i.i.d. Gaussian draws at fixed 2-minute intervals starting `2023-01-01`.
  - **Physical Inversion:** `Vib_Feature_1_RMS` averages `+2.50` for `Healthy`, `+0.17` for `Moderate`, and `-1.77` for `Worn`; `Vib_Feature_2_Peak` averages `+1.92`, `-0.49`, and `-2.29`. Negative RMS/Peak values are physically impossible and caused legacy models to misclassify high-vibration inputs.
  - Tool trajectories (`T_001`..`T_200`) transition backward from `Worn` to `Healthy`, invalidating RUL modeling.

### `tool_wear_dataset.csv`
- **Location:** `datasets/synthetic/tool_wear_dataset.csv`
- **Manifest:** `datasets/manifests/tool_wear_dataset_legacy.json`
- **Records:** 2,000 rows × 17 columns
- **Classification:** `synthetic` (`quarantined_do_not_train`)
- **Audit Findings:** `Vib_Feature_1..5`, `CF_Feature_1..5`, and `AE_Feature_1..5` are uniform random noise across all classes; only `VB_mm` separates `Wear_Class`.

## 2. VERTEX 2.0 Physical Waveform Dataset (`vertex_physical_vibration_v1`)
- **Location:** `datasets/processed/vertex_physical_vibration_v1.csv`
- **Manifest:** `datasets/manifests/vertex_physical_vibration_v1.json`
- **Records:** 864 windows across 24 simulated machines (`SIM_M001`..`SIM_M024`, 36 windows/machine)
- **Classification:** `synthetic` (generated deterministically via `SimulationConfig` + `analyze_signal_window` DSP extraction)
- **Classes:** `Healthy`, `Moderate`, `Severe`
- **Known Limitations:** Generated from mathematical vibration models; suitable for offline verification, regression testing, and demonstration, not a substitute for field-collected run-to-failure datasets.

## 3. Public Benchmark Datasets (Reference Investigation)
Public datasets suitable for future real-data validation (not auto-downloaded to keep core setup lightweight & offline-safe):
- **AI4I 2020 Predictive Maintenance Dataset** (UCI / CC BY 4.0) — tabular machine failure modes (different feature domain from triaxial waveforms).
- **NASA IMS / FEMTO-ST PRONOSTIA / CWRU / Paderborn** — real bearing vibration run-to-failure & fault benchmarks (require explicit bearing fault label alignment; cannot directly be relabeled as cutting-tool wear).
