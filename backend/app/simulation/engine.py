"""
Physically motivated deterministic industrial signal simulation engine.

Generates triaxial vibration waveforms (X, Y, Z in g) and thermal telemetry (degC)
for a configurable asset operating regime without leaking the scenario label to ML models.
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Any, Optional

import numpy as np


@dataclass
class SimulationConfig:
    scenario: str = "healthy"
    rpm: float = 1800.0
    sampling_rate_hz: float = 1000.0
    duration_s: float = 60.0
    load_pct: float = 50.0
    fault_severity: float = 0.0
    noise_level: float = 0.05
    ambient_temp_c: float = 25.0
    sensor_drift: float = 0.0
    seed: int = 42


def rotational_frequency_hz(rpm: float) -> float:
    return rpm / 60.0


def generate_signal_chunk(
    cfg: SimulationConfig,
    start_time_s: float,
    chunk_duration_s: float,
    start_sequence: int = 0,
) -> dict[str, Any]:
    """
    Generate a deterministic chunk of triaxial vibration and temperature samples.
    Same (cfg, start_time_s, chunk_duration_s, start_sequence) always produces identical values.
    """
    n = max(1, int(round(cfg.sampling_rate_hz * chunk_duration_s)))
    # Derive deterministic per-chunk RNG from seed + sequence so streaming matches batch
    rng = np.random.default_rng([cfg.seed, int(start_sequence)])

    t = start_time_s + np.arange(n, dtype=np.float64) / cfg.sampling_rate_hz
    f0 = rotational_frequency_hz(cfg.rpm)
    load_factor = 0.7 + 0.6 * (cfg.load_pct / 100.0)
    sev = float(np.clip(cfg.fault_severity, 0.0, 1.0))

    # Handle explicit sensor disconnection
    if cfg.scenario == "sensor_disconnect":
        return {
            "timestamps_s": t.tolist(),
            "sequence_numbers": list(range(start_sequence, start_sequence + n)),
            "x": [None] * n,
            "y": [None] * n,
            "z": [None] * n,
            "magnitude": [None] * n,
            "temperature_c": [None] * n,
            "quality_flags": ["disconnected"] * n,
            "connection_status": "disconnected",
            "f_rot_hz": f0,
        }

    # Base healthy mechanical signature (1X, 2X, low broadband noise)
    x = (0.14 * load_factor) * np.sin(2 * np.pi * f0 * t) + (0.04 * load_factor) * np.sin(2 * np.pi * 2 * f0 * t + 0.4)
    y = (0.12 * load_factor) * np.cos(2 * np.pi * f0 * t) + (0.03 * load_factor) * np.sin(2 * np.pi * 2 * f0 * t + 1.1)
    z = (0.08 * load_factor) * np.sin(2 * np.pi * f0 * t + 0.8) + 1.0  # 1g gravity on Z

    # Thermal base steady-state response curve (first-order rise toward equilibrium)
    tau_s = 45.0
    steady_temp = cfg.ambient_temp_c + 12.0 * load_factor
    temp_curve = cfg.ambient_temp_c + (steady_temp - cfg.ambient_temp_c) * (1.0 - np.exp(-t / tau_s))

    eff_sev = max(sev, 0.45) if cfg.scenario != "healthy" else sev
    scenario = cfg.scenario

    # Apply physically motivated scenario components
    if scenario in ("imbalance", "combined_faults"):
        amp = 1.6 * eff_sev * load_factor
        x += amp * np.sin(2 * np.pi * f0 * t)
        y += amp * np.cos(2 * np.pi * f0 * t)
        temp_curve += 6.0 * eff_sev

    if scenario in ("misalignment", "combined_faults"):
        amp2 = 1.2 * eff_sev * load_factor
        amp3 = 0.7 * eff_sev * load_factor
        x += amp2 * np.sin(2 * np.pi * 2 * f0 * t + 0.3) + amp3 * np.sin(2 * np.pi * 3 * f0 * t)
        z += 0.9 * amp2 * np.sin(2 * np.pi * 2 * f0 * t + 1.2)
        temp_curve += 9.0 * eff_sev

    if scenario in ("tool_wear", "combined_faults"):
        # Gradual wear grows across time + elevates high-frequency chatter/harmonics
        prog = np.clip(eff_sev * (0.65 + 0.35 * (t / max(cfg.duration_s, 1.0))), 0.0, 1.2)
        chatter_f = min(0.32 * cfg.sampling_rate_hz, max(120.0, 4.5 * f0))
        x += prog * (0.95 * np.sin(2 * np.pi * f0 * t) + 0.85 * np.sin(2 * np.pi * chatter_f * t) + 0.55 * np.sin(2 * np.pi * (chatter_f * 1.45) * t))
        y += prog * (0.80 * np.cos(2 * np.pi * f0 * t) + 0.70 * np.cos(2 * np.pi * chatter_f * t + 0.5))
        z += prog * 0.45 * np.sin(2 * np.pi * 2 * f0 * t)
        temp_curve += 22.0 * prog

    if scenario in ("bearing_fault", "combined_faults"):
        # Synthetic impact train at generic fault repetition rate (NOT tied to real bearing geometry)
        f_imp = min(0.25 * cfg.sampling_rate_hz, max(25.0, 3.35 * f0))
        f_res = min(0.40 * cfg.sampling_rate_hz, max(180.0, 8.2 * f0))
        period = 1.0 / f_imp
        phase_t = np.mod(t, period)
        impulse_env = np.exp(-phase_t * 65.0) * np.sin(2 * np.pi * f_res * phase_t)
        imp_amp = 2.8 * eff_sev * load_factor
        x += imp_amp * impulse_env
        y += 0.75 * imp_amp * impulse_env
        temp_curve += 14.0 * eff_sev

    if scenario == "looseness":
        for k in (1, 2, 3, 4):
            x += (0.55 * eff_sev / k) * np.sin(2 * np.pi * k * f0 * t + 0.2 * k)
        # 0.5X subharmonic characteristic
        x += (0.65 * eff_sev) * np.sin(2 * np.pi * 0.5 * f0 * t)
        y += (0.45 * eff_sev) * np.sin(2 * np.pi * 0.5 * f0 * t + 0.7)

    if scenario in ("overheating", "combined_faults"):
        temp_curve += 38.0 * eff_sev + 6.0 * (1.0 - np.exp(-t / 20.0))

    if scenario == "cooling_failure":
        temp_curve += 55 * eff_sev * (1 - np.exp(-t / 30))

    if scenario == "corrosion":
        # Mild surface friction / broadband roughness increase
        x += (0.35 * eff_sev) * np.sin(2 * np.pi * 3.1 * f0 * t)
        temp_curve += 5.0 * eff_sev

    if scenario == "vibration_spike":
        spike_mask = (np.mod(t, 5.0) < 0.08)
        x[spike_mask] += (3.5 + 3.0 * eff_sev) * np.sin(2 * np.pi * min(160.0, 0.35 * cfg.sampling_rate_hz) * t[spike_mask])
        y[spike_mask] += (2.5 + 2.0 * eff_sev) * np.cos(2 * np.pi * min(160.0, 0.35 * cfg.sampling_rate_hz) * t[spike_mask])

    # Noise and drift
    eff_noise = cfg.noise_level * (4.0 if scenario == "sensor_noise" else 1.0)
    x += rng.normal(0.0, eff_noise, size=n) + cfg.sensor_drift * (t / max(cfg.duration_s, 1.0))
    y += rng.normal(0.0, eff_noise, size=n) + cfg.sensor_drift * (t / max(cfg.duration_s, 1.0))
    z += rng.normal(0.0, eff_noise, size=n)
    temp_curve += rng.normal(0.0, 0.25 + eff_noise * 1.5, size=n)

    quality_flags = ["noisy" if scenario == "sensor_noise" else "ok"] * n

    if scenario == "sensor_saturation":
        sat_limit = 2.0
        for arr in (x, y, z):
            sat_idx = np.abs(arr) >= sat_limit
            for i in np.where(sat_idx)[0]:
                quality_flags[i] = "saturated"
        x = np.clip(x, -sat_limit, sat_limit)
        y = np.clip(y, -sat_limit, sat_limit)
        z = np.clip(z, -sat_limit, sat_limit)

    mag = np.sqrt(x ** 2 + y ** 2 + (z - 1.0) ** 2)

    x_list: list[Optional[float]] = [round(float(v), 5) for v in x]
    y_list: list[Optional[float]] = [round(float(v), 5) for v in y]
    z_list: list[Optional[float]] = [round(float(v), 5) for v in z]
    mag_list: list[Optional[float]] = [round(float(v), 5) for v in mag]
    temp_list: list[Optional[float]] = [round(float(v), 3) for v in temp_curve]

    if scenario == "missing_data":
        for i in range(n):
            if (start_sequence + i) % 7 == 0:
                x_list[i] = None
                y_list[i] = None
                z_list[i] = None
                mag_list[i] = None
                quality_flags[i] = "missing"

    return {
        "timestamps_s": [round(float(v), 6) for v in t],
        "sequence_numbers": list(range(start_sequence, start_sequence + n)),
        "x": x_list,
        "y": y_list,
        "z": z_list,
        "magnitude": mag_list,
        "temperature_c": temp_list,
        "quality_flags": quality_flags,
        "connection_status": "connected_simulated",
        "f_rot_hz": round(f0, 4),
    }
