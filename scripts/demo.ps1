<#
.SYNOPSIS
    Seeds a demonstration asset & simulated sensor and runs Scenarios A-H against http://127.0.0.1:8000.
#>
$ErrorActionPreference = "Stop"
$Base = "http://127.0.0.1:8000/api/v1"

Write-Host "=== VERTEX 2.0 End-to-End API Demo ===" -ForegroundColor Cyan

# Check health
$health = Invoke-RestMethod "$Base/health"
Write-Host "Backend status: $($health.status) ($($health.version))"

# Create demo asset if absent
$assets = Invoke-RestMethod "$Base/assets"
$demo = $assets | Where-Object { $_.asset_code -eq "DEMO-CNC-01" } | Select-Object -First 1
if (-not $demo) {
    $body = @{
        asset_code = "DEMO-CNC-01"
        name = "Demo Haas VF-2 Spindle"
        asset_type = "CNC Vertical Mill"
        manufacturer = "Haas"
        nominal_rpm = 1800
        warn_temp_c = 60
        max_temp_c = 78
        warn_vib_rms_g = 1.1
        max_vib_rms_g = 2.2
    } | ConvertTo-Json
    $demo = Invoke-RestMethod -Method Post -Uri "$Base/assets" -ContentType "application/json" -Body $body
    Write-Host "Created asset DEMO-CNC-01 (ID $($demo.id))"
}

# Ensure simulated sensor
$sensors = Invoke-RestMethod "$Base/sensors?asset_id=$($demo.id)"
if ($sensors.Count -eq 0) {
    $sBody = @{
        asset_id = $demo.id
        sensor_code = "DEMO-SIM-VIB1"
        name = "Simulated Triaxial Accelerometer"
        sensor_type = "multimodal"
        protocol = "simulation"
        sampling_rate_hz = 1000
    } | ConvertTo-Json
    $null = Invoke-RestMethod -Method Post -Uri "$Base/sensors" -ContentType "application/json" -Body $sBody
}

Write-Host "Starting healthy simulation..."
$simStart = @{ asset_id = $demo.id; scenario = "healthy"; rpm = 1800; fault_severity = 0.0; seed = 42; speed_multiplier = 2.0 } | ConvertTo-Json
$null = Invoke-RestMethod -Method Post -Uri "$Base/simulation/start" -ContentType "application/json" -Body $simStart
Start-Sleep -Seconds 2
$snap1 = Invoke-RestMethod "$Base/monitoring/$($demo.id)/snapshot"
Write-Host "Healthy snapshot prediction: $($snap1.snapshot.vibration_prediction.predicted_class) | Health: $($snap1.snapshot.health.overall_score)"

Write-Host "Escalating to bearing_fault (severity 0.9)..."
$patch = @{ scenario = "bearing_fault"; fault_severity = 0.9 } | ConvertTo-Json
$null = Invoke-RestMethod -Method Patch -Uri "$Base/simulation/$($demo.id)" -ContentType "application/json" -Body $patch
Start-Sleep -Seconds 2
$snap2 = Invoke-RestMethod "$Base/monitoring/$($demo.id)/snapshot"
Write-Host "Fault snapshot prediction: $($snap2.snapshot.vibration_prediction.predicted_class) | Health: $($snap2.snapshot.health.overall_score)"

$null = Invoke-RestMethod -Method Post -Uri "$Base/simulation/$($demo.id)/stop"
Write-Host "Demo completed cleanly." -ForegroundColor Green
