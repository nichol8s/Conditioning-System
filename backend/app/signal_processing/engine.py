"""
Scientifically defensible vibration signal processing engine using NumPy and SciPy.

Conventions:
- Input acceleration is expected in gravitational units (g) unless otherwise specified.
- FFT amplitude uses single-sided coherent-gain-corrected normalization so a pure sinusoid
  of amplitude A produces an FFT peak of amplitude A (for bins away from DC/Nyquist).
- Kurtosis uses Pearson definition (normal Gaussian noise ~= 3.0).
- Velocity RMS (mm/s) is computed via high-pass filtered integration of acceleration
  (1 g = 9806.65 mm/s^2) with linear detrending to suppress integration drift.
"""

from __future__ import annotations

import math
from typing import Any, Literal, Optional

import numpy as np
from scipy import integrate, signal, stats

G_TO_MM_S2 = 9806.65
EPS = 1e-12


def _get_window(name: Literal["hann", "hamming", "rect"], n: int) -> np.ndarray:
    if name == "hann":
        return np.hanning(n)
    if name == "hamming":
        return np.hamming(n)
    return np.ones(n, dtype=np.float64)


def preprocess_signal(
    samples: np.ndarray,
    sampling_rate_hz: float,
    highpass_hz: Optional[float] = None,
    detrend_linear: bool = True,
) -> np.ndarray:
    """Remove DC offset, optionally detrend, and optionally apply a 2nd-order Butterworth high-pass filter."""
    arr = np.asarray(samples, dtype=np.float64)
    if arr.ndim != 1 or arr.size < 4:
        raise ValueError("Signal must be a 1D array with at least 4 samples.")
    if not np.all(np.isfinite(arr)):
        raise ValueError("Signal contains NaN or Inf values.")

    arr = arr - np.mean(arr)
    if detrend_linear:
        arr = signal.detrend(arr, type="linear")

    nyquist = 0.5 * sampling_rate_hz
    if highpass_hz is not None and highpass_hz > 0.0 and highpass_hz < nyquist * 0.8 and arr.size >= 18:
        taper = signal.windows.tukey(arr.size, alpha=0.04)
        sos = signal.butter(2, highpass_hz / nyquist, btype="highpass", output="sos")
        arr = signal.sosfiltfilt(sos, arr * taper, padtype=None)
    return arr


def compute_velocity_rms_mms(
    accel_g: np.ndarray,
    sampling_rate_hz: float,
    highpass_hz: float = 5.0,
) -> Optional[float]:
    """Integrate detrended acceleration (g) into velocity (mm/s), suppress drift, and return RMS."""
    if accel_g.size < 18 or sampling_rate_hz <= 0:
        return None
    nyquist = 0.5 * sampling_rate_hz
    cutoff = min(max(highpass_hz, 1.0), nyquist * 0.5)
    clean_g = preprocess_signal(accel_g, sampling_rate_hz, highpass_hz=None, detrend_linear=True)
    accel_mms2 = clean_g * G_TO_MM_S2
    vel_mms = integrate.cumulative_trapezoid(accel_mms2, dx=1.0 / sampling_rate_hz, initial=0.0)
    vel_mms = vel_mms - np.mean(vel_mms)
    sos = signal.butter(4, cutoff / nyquist, btype="highpass", output="sos")
    vel_hp = signal.sosfiltfilt(sos, vel_mms)
    return float(np.sqrt(np.mean(vel_hp ** 2)))


def extract_time_features(sig: np.ndarray) -> dict[str, float]:
    """Extract 13 standard time-domain vibration features from a preprocessed 1D signal."""
    arr = np.asarray(sig, dtype=np.float64)
    abs_arr = np.abs(arr)
    mean_val = float(np.mean(arr))
    rms_val = float(np.sqrt(np.mean(arr ** 2)))
    std_val = float(np.std(arr, ddof=0))
    var_val = float(np.var(arr, ddof=0))
    max_val = float(np.max(arr))
    min_val = float(np.min(arr))
    peak_amp = float(np.max(abs_arr))
    p2p_amp = float(max_val - min_val)
    mean_abs = float(np.mean(abs_arr))

    if std_val < EPS:
        skew_val = 0.0
        kurt_val = 3.0
    else:
        skew_val = float(stats.skew(arr, bias=False)) if arr.size >= 3 else 0.0
        kurt_val = float(stats.kurtosis(arr, fisher=False, bias=False)) if arr.size >= 4 else 3.0

    crest_factor = float(peak_amp / max(rms_val, EPS)) if rms_val > EPS else 0.0
    impulse_factor = float(peak_amp / max(mean_abs, EPS)) if mean_abs > EPS else 0.0
    shape_factor = float(rms_val / max(mean_abs, EPS)) if mean_abs > EPS else 0.0

    return {
        "mean": mean_val,
        "rms": rms_val,
        "std": std_val,
        "variance": var_val,
        "max": max_val,
        "min": min_val,
        "peak_amplitude": peak_amp,
        "peak_to_peak": p2p_amp,
        "skewness": skew_val,
        "kurtosis": kurt_val,
        "crest_factor": crest_factor,
        "impulse_factor": impulse_factor,
        "shape_factor": shape_factor,
    }


def compute_fft_and_psd(
    sig: np.ndarray,
    sampling_rate_hz: float,
    window_function: Literal["hann", "hamming", "rect"] = "hann",
) -> dict[str, Any]:
    """Compute amplitude-normalized single-sided FFT and Welch PSD."""
    n = sig.size
    win = _get_window(window_function, n)
    coherent_gain = float(np.mean(win))
    windowed = sig * win

    spectrum = np.fft.rfft(windowed)
    freqs = np.fft.rfftfreq(n, d=1.0 / sampling_rate_hz)
    amps = np.abs(spectrum) / (n * max(coherent_gain, EPS))
    if n > 2:
        amps[1:-1] *= 2.0
        if n % 2 == 1:
            amps[-1] *= 2.0

    nperseg = min(n, 256)
    psd_freqs, psd_vals = signal.welch(
        sig,
        fs=sampling_rate_hz,
        window="hann" if window_function == "rect" else window_function,
        nperseg=nperseg,
    )

    return {
        "freqs": freqs,
        "amplitudes": amps,
        "psd_freqs": psd_freqs,
        "psd": psd_vals,
        "nyquist_hz": float(0.5 * sampling_rate_hz),
    }


def extract_frequency_features(
    freqs: np.ndarray,
    amps: np.ndarray,
    psd_freqs: np.ndarray,
    psd_vals: np.ndarray,
    sampling_rate_hz: float,
    rpm: Optional[float] = None,
) -> dict[str, Any]:
    """Extract spectral features respecting Nyquist limits."""
    nyquist = 0.5 * sampling_rate_hz
    # Ignore bin 0 (DC) for dominant peak search
    valid_idx = np.where(freqs > 0)[0]
    if valid_idx.size == 0:
        return {
            "dominant_freq_hz": 0.0,
            "dominant_amplitude": 0.0,
            "spectral_centroid_hz": 0.0,
            "spectral_entropy": 0.0,
            "frequency_bandwidth_hz": 0.0,
            "total_band_energy": 0.0,
            "low_band_energy": 0.0,
            "mid_band_energy": 0.0,
            "high_band_energy": 0.0,
            "top_peaks": [],
            "harmonics": {},
            "nyquist_hz": float(nyquist),
        }

    f_pos = freqs[valid_idx]
    a_pos = amps[valid_idx]
    power = a_pos ** 2
    power_sum = float(np.sum(power))

    dom_i = int(np.argmax(a_pos))
    dominant_freq_hz = float(f_pos[dom_i])
    dominant_amp = float(a_pos[dom_i])

    if power_sum > EPS:
        p_norm = power / power_sum
        centroid = float(np.sum(f_pos * p_norm))
        bandwidth = float(np.sqrt(np.sum(((f_pos - centroid) ** 2) * p_norm)))
        p_nonzero = p_norm[p_norm > EPS]
        entropy = float(-np.sum(p_nonzero * np.log2(p_nonzero)) / max(math.log2(len(f_pos)), EPS))
    else:
        centroid = 0.0
        bandwidth = 0.0
        entropy = 0.0

    # Band energies relative to Nyquist
    low_mask = (psd_freqs > 0) & (psd_freqs <= nyquist * 0.2)
    mid_mask = (psd_freqs > nyquist * 0.2) & (psd_freqs <= nyquist * 0.6)
    high_mask = psd_freqs > nyquist * 0.6
    df_psd = float(psd_freqs[1] - psd_freqs[0]) if psd_freqs.size > 1 else 1.0

    total_energy = float(np.sum(psd_vals) * df_psd)
    low_energy = float(np.sum(psd_vals[low_mask]) * df_psd)
    mid_energy = float(np.sum(psd_vals[mid_mask]) * df_psd)
    high_energy = float(np.sum(psd_vals[high_mask]) * df_psd)

    # Top spectral peaks
    peak_indices, _ = signal.find_peaks(a_pos, height=max(dominant_amp * 0.1, EPS), distance=max(1, len(a_pos) // 50))
    if peak_indices.size == 0:
        peak_indices = np.array([dom_i])
    sorted_peaks = sorted(peak_indices, key=lambda idx: float(a_pos[idx]), reverse=True)[:5]
    top_peaks = [
        {"freq_hz": round(float(f_pos[i]), 3), "amplitude": round(float(a_pos[i]), 6)}
        for i in sorted_peaks
    ]

    harmonics: dict[str, Any] = {}
    if rpm is not None and rpm > 0:
        f_rot = rpm / 60.0
        freq_res = float(freqs[1] - freqs[0]) if freqs.size > 1 else 1.0
        tol = max(freq_res * 2.0, f_rot * 0.08)
        for k in range(1, 6):
            target = k * f_rot
            if target >= nyquist:
                harmonics[f"{k}X"] = {"target_hz": round(target, 3), "amplitude": None, "within_nyquist": False}
            else:
                band = np.abs(f_pos - target) <= tol
                amp_k = float(np.max(a_pos[band])) if np.any(band) else 0.0
                harmonics[f"{k}X"] = {"target_hz": round(target, 3), "amplitude": round(amp_k, 6), "within_nyquist": True}

    return {
        "dominant_freq_hz": dominant_freq_hz,
        "dominant_amplitude": dominant_amp,
        "spectral_centroid_hz": centroid,
        "spectral_entropy": entropy,
        "frequency_bandwidth_hz": bandwidth,
        "total_band_energy": total_energy,
        "low_band_energy": low_energy,
        "mid_band_energy": mid_energy,
        "high_band_energy": high_energy,
        "top_peaks": top_peaks,
        "harmonics": harmonics,
        "nyquist_hz": float(nyquist),
    }


def evaluate_fault_indicators(
    time_f: dict[str, float],
    freq_f: dict[str, Any],
    rpm: Optional[float] = None,
) -> list[dict[str, Any]]:
    """
    Generate non-conclusive physical fault indicators from spectral & time-domain features.
    These are diagnostic indicators only and never claim confirmed mechanical failure.
    """
    indicators: list[dict[str, Any]] = []
    rms = time_f["rms"]
    kurt = time_f["kurtosis"]
    crest = time_f["crest_factor"]
    harmonics = freq_f.get("harmonics", {})

    if rms > 1.2:
        indicators.append({
            "indicator": "excessive_vibration",
            "status": "elevated" if rms < 2.2 else "high",
            "evidence": f"Acceleration RMS is {rms:.3f} g",
            "disclaimer": "Indicator only; verify operating load and sensor mounting.",
        })

    if rpm and harmonics.get("1X", {}).get("within_nyquist"):
        a1 = harmonics["1X"]["amplitude"] or 0.0
        a2 = (harmonics.get("2X") or {}).get("amplitude") or 0.0
        a3 = (harmonics.get("3X") or {}).get("amplitude") or 0.0
        if a1 > 0.25 and a1 > (a2 + a3) * 1.2:
            indicators.append({
                "indicator": "possible_imbalance",
                "status": "elevated",
                "evidence": f"1X rotational component ({harmonics['1X']['target_hz']} Hz) amplitude {a1:.3f} g",
                "disclaimer": "1X dominance is consistent with rotor imbalance; confirm via phase/balancing check.",
            })
        if (a2 > 0.15 and a2 >= a1 * 0.5) or (a3 > 0.12 and a3 >= a1 * 0.4):
            indicators.append({
                "indicator": "possible_misalignment",
                "status": "elevated",
                "evidence": f"2X ({a2:.3f} g) / 3X ({a3:.3f} g) harmonic elevation relative to 1X ({a1:.3f} g)",
                "disclaimer": "2X/3X elevation may indicate shaft misalignment or looseness.",
            })

    if kurt > 4.5 or crest > 4.8:
        indicators.append({
            "indicator": "possible_bearing_or_impact",
            "status": "elevated" if kurt < 7.0 else "high",
            "evidence": f"Impulsive signature: kurtosis={kurt:.2f}, crest_factor={crest:.2f}",
            "disclaimer": "High impulsiveness can indicate bearing surface defects or intermittent impacts; bearing geometry is required for exact BPFO/BPFI confirmation.",
        })

    if freq_f["high_band_energy"] > freq_f["low_band_energy"] * 1.5 and rms > 0.6:
        indicators.append({
            "indicator": "possible_tool_wear_or_looseness",
            "status": "elevated",
            "evidence": f"High-frequency band energy ({freq_f['high_band_energy']:.4f}) exceeds low-band ({freq_f['low_band_energy']:.4f})",
            "disclaimer": "Broadband high-frequency energy requires tool inspection and operating context.",
        })

    return indicators


def analyze_signal_window(
    x: list[float] | np.ndarray,
    sampling_rate_hz: float,
    y: Optional[list[float] | np.ndarray] = None,
    z: Optional[list[float] | np.ndarray] = None,
    rpm: Optional[float] = None,
    window_function: Literal["hann", "hamming", "rect"] = "hann",
    highpass_hz: Optional[float] = None,
    compute_velocity: bool = True,
    max_spectrum_points: int = 512,
) -> dict[str, Any]:
    """Full vibration window analysis returning time features, FFT, PSD, and advisory indicators."""
    x_arr = np.asarray(x, dtype=np.float64)
    if y is not None and z is not None:
        y_arr = np.asarray(y, dtype=np.float64)
        z_arr = np.asarray(z, dtype=np.float64)
        if not (x_arr.size == y_arr.size == z_arr.size):
            raise ValueError("X, Y, and Z axes must have equal length.")
        x_proc = preprocess_signal(x_arr, sampling_rate_hz, highpass_hz=highpass_hz)
        y_proc = preprocess_signal(y_arr, sampling_rate_hz, highpass_hz=highpass_hz)
        z_proc = preprocess_signal(z_arr, sampling_rate_hz, highpass_hz=highpass_hz)
        # Dynamic vector magnitude of AC vibration components
        primary_proc = np.sqrt(x_proc ** 2 + y_proc ** 2 + z_proc ** 2)
        # Subtract mean of magnitude for spectral analysis while keeping RMS on dynamic axes
        axis_rms = {
            "x_rms_g": float(np.sqrt(np.mean(x_proc ** 2))),
            "y_rms_g": float(np.sqrt(np.mean(y_proc ** 2))),
            "z_rms_g": float(np.sqrt(np.mean(z_proc ** 2))),
        }
        spectral_target = x_proc
        combined_rms = float(np.sqrt(np.mean(x_proc ** 2 + y_proc ** 2 + z_proc ** 2)))
    else:
        x_proc = preprocess_signal(x_arr, sampling_rate_hz, highpass_hz=highpass_hz)
        primary_proc = x_proc
        spectral_target = x_proc
        axis_rms = {"x_rms_g": float(np.sqrt(np.mean(x_proc ** 2)))}
        combined_rms = axis_rms["x_rms_g"]

    time_features = extract_time_features(spectral_target)
    time_features["vector_rms_g"] = combined_rms
    time_features["velocity_rms_mms"] = (
        compute_velocity_rms_mms(spectral_target, sampling_rate_hz) if compute_velocity else None
    )

    spec = compute_fft_and_psd(spectral_target, sampling_rate_hz, window_function=window_function)
    freq_features = extract_frequency_features(
        spec["freqs"],
        spec["amplitudes"],
        spec["psd_freqs"],
        spec["psd"],
        sampling_rate_hz,
        rpm=rpm,
    )
    indicators = evaluate_fault_indicators(time_features, freq_features, rpm=rpm)

    # Downsample spectrum payload for UI rendering if large
    freqs = spec["freqs"]
    amps = spec["amplitudes"]
    if freqs.size > max_spectrum_points:
        step = max(1, freqs.size // max_spectrum_points)
        freqs_out = freqs[::step]
        amps_out = amps[::step]
    else:
        freqs_out = freqs
        amps_out = amps

    return {
        "sampling_rate_hz": float(sampling_rate_hz),
        "sample_count": int(x_arr.size),
        "nyquist_hz": spec["nyquist_hz"],
        "window_function": window_function,
        "axis_rms": axis_rms,
        "time_features": time_features,
        "frequency_features": freq_features,
        "fft": {
            "frequencies_hz": [round(float(v), 3) for v in freqs_out],
            "amplitudes_g": [round(float(v), 6) for v in amps_out],
        },
        "psd": {
            "frequencies_hz": [round(float(v), 3) for v in spec["psd_freqs"]],
            "power_g2_hz": [round(float(v), 8) for v in spec["psd"]],
        },
        "fault_indicators": indicators,
    }
