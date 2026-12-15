<#
.SYNOPSIS
    Reports actual runtime health, listening ports, process status, and readiness details for VERTEX 2.0.
#>
$Root = Split-Path -Parent $PSScriptRoot
$PidFile = Join-Path $Root "logs\pids.json"

Write-Host "=== VERTEX 2.0 Service Status ===" -ForegroundColor Cyan

if (Test-Path $PidFile) {
    $pids = Get-Content $PidFile -Raw | ConvertFrom-Json
    $bAlive = [bool](Get-Process -Id $pids.backend_pid -ErrorAction SilentlyContinue)
    $fAlive = [bool](Get-Process -Id $pids.frontend_pid -ErrorAction SilentlyContinue)
    Write-Host ("Managed PIDs -> Backend: {0} ({1}) | Frontend: {2} ({3})" -f `
        $pids.backend_pid, $(if ($bAlive) { "running" } else { "exited" }), `
        $pids.frontend_pid, $(if ($fAlive) { "running" } else { "exited" }))
} else {
    Write-Host "Managed PIDs: none recorded (logs\pids.json absent)" -ForegroundColor Yellow
}

$tcp8000 = Get-NetTCPConnection -LocalPort 8000 -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
$tcp5173 = Get-NetTCPConnection -LocalPort 5173 -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
Write-Host ("TCP Ports    -> 8000: {0} | 5173: {1}" -f `
    $(if ($tcp8000) { "LISTEN (PID $($tcp8000.OwningProcess))" } else { "CLOSED" }), `
    $(if ($tcp5173) { "LISTEN (PID $($tcp5173.OwningProcess))" } else { "CLOSED" }))

try {
    $health = Invoke-RestMethod -Uri "http://127.0.0.1:8000/api/v1/health" -TimeoutSec 3 -ErrorAction Stop
    Write-Host ("API /health  -> OK ({0})" -f $health.status) -ForegroundColor Green
} catch {
    Write-Host "API /health  -> UNREACHABLE ($($_.Exception.Message))" -ForegroundColor Red
}

try {
    $ready = Invoke-RestMethod -Uri "http://127.0.0.1:8000/api/v1/ready" -TimeoutSec 3 -ErrorAction Stop
    Write-Host ("API /ready   -> ready={0}, database={1}, models_loaded={2}, ollama={3}" -f `
        $ready.ready, $ready.database, $ready.models_loaded, $ready.ollama_available) -ForegroundColor Green
} catch {
    Write-Host "API /ready   -> UNREACHABLE" -ForegroundColor Red
}

try {
    $fe = Invoke-WebRequest -Uri "http://127.0.0.1:5173" -UseBasicParsing -TimeoutSec 3 -ErrorAction Stop
    Write-Host ("Frontend     -> HTTP {0} at http://127.0.0.1:5173" -f $fe.StatusCode) -ForegroundColor Green
} catch {
    Write-Host "Frontend     -> UNREACHABLE at http://127.0.0.1:5173" -ForegroundColor Red
}
