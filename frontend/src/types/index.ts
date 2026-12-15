export type OperatingMode = "live" | "simulation" | "replay";

export interface Asset {
  id: number;
  asset_code: string;
  name: string;
  asset_type: string;
  manufacturer?: string | null;
  model_number?: string | null;
  serial_number?: string | null;
  location?: string | null;
  nominal_rpm: number;
  warn_temp_c: number;
  max_temp_c: number;
  warn_vib_rms_g: number;
  max_vib_rms_g: number;
  baseline_temp_c: number;
  status: string;
  is_archived: boolean;
  notes?: string | null;
  created_at: string;
  updated_at: string;
}

export interface Sensor {
  id: number;
  asset_id: number;
  sensor_code: string;
  name: string;
  sensor_type: string;
  protocol: "simulation" | "serial" | "mqtt" | "csv_replay" | "camera";
  config_json: Record<string, unknown>;
  sampling_rate_hz: number;
  unit: string;
  calibration_offset: number;
  calibration_scale: number;
  connection_status: string;
  data_quality: string;
  last_error?: string | null;
  last_seen_at?: string | null;
}

export interface AlertItem {
  id: number;
  asset_id: number;
  sensor_id?: number | null;
  session_id?: number | null;
  data_source: string;
  category: string;
  severity: "info" | "warning" | "critical";
  title: string;
  message: string;
  dedup_key: string;
  occurrence_count: number;
  status: "open" | "acknowledged" | "resolved";
  acknowledged_by?: string | null;
  acknowledged_at?: string | null;
  resolved_by?: string | null;
  resolved_at?: string | null;
  resolution_note?: string | null;
  escalated: boolean;
  first_seen_at: string;
  last_seen_at: string;
}

export interface MaintenanceRecord {
  id: number;
  asset_id: number;
  work_order_code: string;
  title: string;
  maintenance_type: string;
  priority: string;
  status: string;
  scheduled_for?: string | null;
  completed_at?: string | null;
  assigned_to?: string | null;
  notes?: string | null;
  cost_usd?: number | null;
  created_at: string;
}

export interface ModelVersion {
  id: number;
  model_id: string;
  name: string;
  modality: string;
  version: string;
  algorithm: string;
  training_date: string;
  dataset_version: string;
  feature_schema_json: string[];
  preprocessing_json: Record<string, unknown>;
  metrics_json: Record<string, unknown>;
  artifact_path: string;
  artifact_checksum: string;
  runtime_requirements_json: Record<string, unknown>;
  status: string;
  is_active: boolean;
  known_limitations: string;
}

export interface TrainingJob {
  id: number;
  job_code: string;
  modality: string;
  dataset_name: string;
  algorithm: string;
  status: string;
  progress_pct: number;
  current_stage: string;
  metrics_json: Record<string, unknown>;
  resulting_model_id?: number | null;
  error_message?: string | null;
  cancel_requested: boolean;
  created_at: string;
}

export interface TelemetrySnapshot {
  connection_status: string;
  data_quality: string;
  sampling_rate_hz?: number;
  waveform?: Array<{
    seq: number;
    t: string;
    x: number | null;
    y: number | null;
    z: number | null;
    mag: number | null;
    temp_c: number | null;
    q: string;
  }>;
  time_features?: Record<string, number | null>;
  frequency_features?: {
    dominant_freq_hz: number;
    spectral_centroid_hz: number;
    spectral_entropy: number;
    nyquist_hz: number;
    top_peaks: Array<{ freq_hz: number; amplitude: number }>;
    harmonics: Record<string, { target_hz: number; amplitude: number | null; within_nyquist: boolean }>;
  };
  fft?: {
    frequencies_hz: number[];
    amplitudes_g: number[];
  };
  vibration_prediction?: {
    available: boolean;
    predicted_class: string;
    confidence: number | null;
    probabilities: Record<string, number>;
    ood_detected: boolean;
    abstained: boolean;
    reason?: string | null;
    model_version?: string | null;
  };
  anomaly?: {
    available: boolean;
    is_anomalous: boolean;
    anomaly_score: number | null;
    raw_decision_score: number | null;
    score_interpretation?: string;
    top_contributors?: Array<{ feature: string; value: number; z_deviation_from_normal: number }>;
  };
  thermal?: {
    current_temp_c: number;
    current_temp_f: number;
    baseline_temp_c: number;
    warn_limit_c: number;
    max_limit_c: number;
    rate_of_change_c_per_min: number;
    rule_status: string;
    statistical_anomaly: { is_anomalous: boolean; z_score: number };
  };
  health?: {
    overall_score: number | null;
    condition_category: string;
    available_modalities: string[];
    missing_modalities: string[];
    data_coverage: number;
    confidence: number | null;
    critical_warnings: string[];
    override_triggered: boolean;
    contributing_factors: Record<string, { modality_score: number; effective_weight: number; confidence: number }>;
  };
}
