import math
import numpy as np
import pytest

from app.signal_processing.engine import (
    analyze_signal_window,
    compute_velocity_rms_mms,
    extract_time_features,
    preprocess_signal,
)


def test_known_sine_wave_rms_and_fft_peak():
    fs = 1000.0
    freq_hz = 125.0
    amp = 2.0
    t = np.arange(0, 1.0, 1.0 / fs)
    sig = amp * np.sin(2.0 * np.pi * freq_hz * t)

    res = analyze_signal_window(sig, sampling_rate_hz=fs, rpm=1800.0, window_function="hann", highpass_hz=None)
    tf = res["time_features"]
    ff = res["frequency_features"]

    # RMS of A*sin(wt) is A / sqrt(2)
    expected_rms = amp / math.sqrt(2.0)
    assert abs(tf["rms"] - expected_rms) < 0.05
    assert abs(tf["peak_amplitude"] - amp) < 0.05
    assert abs(ff["dominant_freq_hz"] - freq_hz) <= 1.5
    assert abs(ff["dominant_amplitude"] - amp) < 0.25


def test_dc_offset_removal_and_nyquist_limit():
    fs = 500.0
    t = np.arange(0, 1.0, 1.0 / fs)
    sig = 5.0 + 1.0 * np.sin(2.0 * np.pi * 60.0 * t)
    proc = preprocess_signal(sig, sampling_rate_hz=fs, highpass_hz=2.0)
    assert abs(np.mean(proc)) < 0.05

    res = analyze_signal_window(sig, sampling_rate_hz=fs, rpm=12000.0)
    assert res["nyquist_hz"] == 250.0
    # 1X = 200 Hz (within Nyquist), 2X = 400 Hz (exceeds Nyquist 250 Hz)
    assert res["frequency_features"]["harmonics"]["1X"]["within_nyquist"] is True
    assert res["frequency_features"]["harmonics"]["2X"]["within_nyquist"] is False
    assert res["frequency_features"]["harmonics"]["2X"]["amplitude"] is None


def test_velocity_rms_integration_physical_consistency():
    # For x_ddot = A * sin(2*pi*f*t) [m/s^2], velocity amplitude = A / (2*pi*f)
    fs = 1000.0
    f = 50.0
    t = np.arange(0, 2.0, 1.0 / fs)
    accel_g = 1.0 * np.sin(2.0 * np.pi * f * t)
    vel_rms = compute_velocity_rms_mms(accel_g, sampling_rate_hz=fs, highpass_hz=5.0)
    expected_vel_rms = (9806.65 / (2.0 * np.pi * f)) / math.sqrt(2.0)  # ~22.07 mm/s
    assert vel_rms is not None
    assert abs(vel_rms - expected_vel_rms) < 1.8


def test_reject_non_finite_signal():
    with pytest.raises(ValueError):
        preprocess_signal(np.array([0.1, float("nan"), 0.2, 0.3]), sampling_rate_hz=100.0)


def test_time_features_crest_factor_and_kurtosis():
    rng = np.random.default_rng(7)
    gaussian = rng.normal(0.0, 1.0, size=2000)
    tf = extract_time_features(gaussian)
    # Gaussian Pearson kurtosis ~= 3.0
    assert 2.6 < tf["kurtosis"] < 3.4
    assert tf["crest_factor"] > 2.5
