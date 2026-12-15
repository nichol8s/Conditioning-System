# VERTEX 2.0 — Signal Processing Specification

Implemented in `backend/app/signal_processing/engine.py` using NumPy (`1.26.4`) and SciPy (`1.14.1`).

## 1. Preprocessing
1. **Validation**: Rejects 1D arrays with `< 4` samples or non-finite (`NaN`/`Inf`) entries.
2. **DC Removal & Detrending**: Subtracts signal mean and applies `scipy.signal.detrend(..., type="linear")`.
3. **Optional High-Pass Filtering**: When `highpass_hz` is specified (`0 < f_c < 0.8 * f_Nyquist`), applies a 2nd-order Butterworth zero-phase SOS filter (`sosfiltfilt`) with a 4% Tukey taper to prevent boundary ringing on finite windows.

## 2. Time-Domain Features (13 Canonical Metrics)
- `mean`, `rms`, `std`, `variance`, `max`, `min`, `peak_amplitude` ($\max |x|$), `peak_to_peak` ($\max - \min$)
- `skewness` (unbiased sample skewness)
- `kurtosis` (Pearson definition via `scipy.stats.kurtosis(..., fisher=False)`, Gaussian baseline $\approx 3.0$)
- `crest_factor` ($\text{peak} / \text{RMS}$)
- `impulse_factor` ($\text{peak} / \text{mean}(|x|)$)
- `shape_factor` ($\text{RMS} / \text{mean}(|x|)$)

## 3. Velocity RMS Integration (`mm/s`)
- Acceleration in `g` is converted via $1\,g = 9806.65\text{ mm/s}^2$.
- Integrated via `scipy.integrate.cumulative_trapezoid`, mean-centered, and high-pass filtered (4th-order Butterworth, $\ge 5\text{ Hz}$ default) to suppress low-frequency integration drift.
- Explicitly reported separately from acceleration RMS (`g`).

## 4. Spectral Analysis (FFT & PSD)
- Window functions: `hann` (default), `hamming`, `rect`.
- Single-sided FFT amplitude normalization: $\frac{2 |X_k|}{N \cdot \bar{w}}$ for $0 < k < N/2$, where $\bar{w}$ is the window coherent gain.
- Power Spectral Density computed via Welch's method (`scipy.signal.welch`).
- **Nyquist Enforcement**: Rotational harmonics ($1\times$ through $5\times$, where $f_0 = \text{RPM}/60$) are marked `within_nyquist: false` with `amplitude: null` whenever $k f_0 \ge f_s / 2$.

## 5. Advisory Fault Indicators
Indicators (`excessive_vibration`, `possible_imbalance`, `possible_misalignment`, `possible_bearing_or_impact`, `possible_tool_wear_or_looseness`) are explicitly returned as **non-conclusive indicators** requiring operating context and physical inspection. Bearing fault frequencies (BPFO/BPFI/BSF/FTF) are never claimed without bearing geometry.
