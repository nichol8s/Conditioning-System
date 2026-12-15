from app.simulation.engine import SimulationConfig, generate_signal_chunk


def test_cooling_failure_is_seeded_and_increases_temperature_over_time():
    cfg = SimulationConfig(scenario="cooling_failure", fault_severity=0.8)
    late = generate_signal_chunk(cfg, 60, 0.25)
    assert late == generate_signal_chunk(cfg, 60, 0.25)
    healthy = generate_signal_chunk(SimulationConfig(), 60, 0.25)
    assert late["temperature_c"][-1] > healthy["temperature_c"][-1]
