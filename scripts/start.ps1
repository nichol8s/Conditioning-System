<#
.SYNOPSIS
    Starts VERTEX 2.0 backend (FastAPI on 127.0.0.1:8000) and frontend (Vite on 127.0.0.1:5173),
    waits for actual HTTP readiness on both services, and optionally opens the browser.
#>
param(
    [switch]$NoBrowser
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$BackendDir = Join-Path $Root "backend"
$FrontendDir = Join-Path $Root "frontend"
$LogsDir = Join-Path $Root "logs"
$PidFile = Join-Path $LogsDir "pids.json"
$VenvPython = Join-Path $BackendDir ".venv\Scripts\python.exe"
$ViteBin = Join-Path $FrontendDir "node_modules\vite\bin\vite.js"

New-Item -ItemType Directory -Force -Path $LogsDir | Out-Null

# Validate prerequisites
if (-not (Test-Path $VenvPython)) {
    Write-Error "Backend virtual environment not found at $VenvPython. Run .\scripts\setup.ps1 first."
    exit 1
}

$nodeCmd = Get-Command node.exe -ErrorAction SilentlyContinue
if (-not $nodeCmd) {
    Write-Error "node.exe not found on PATH. Install Node.js 18+ and retry."
    exit 1
}

if (-not (Test-Path $ViteBin)) {
    Write-Error "Frontend dependencies missing ($ViteBin). Run .\scripts\setup.ps1 first."
    exit 1
}

# Check if VERTEX is already recorded as running
if (Test-Path $PidFile) {
    & (Join-Path $PSScriptRoot "stop.ps1")
}

# Check for external port conflicts before starting
foreach ($port in @(8000, 5173)) {
    $existing = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
    if ($existing) {
        $owner = ($existing | Select-Object -First 1).OwningProcess
        Write-Error "Port $port is already in use by external PID $owner. Stop that process or run .\scripts\stop.ps1 before starting VERTEX 2.0."
        exit 1
    }
}

$backendOut = Join-Path $LogsDir "backend.out.log"
$backendErr = Join-Path $LogsDir "backend.err.log"
$frontendOut = Join-Path $LogsDir "frontend.out.log"
$frontendErr = Join-Path $LogsDir "frontend.err.log"

foreach ($f in @($backendOut, $backendErr, $frontendOut, $frontendErr)) {
    if (Test-Path $f) { Clear-Content $f -ErrorAction SilentlyContinue }
}

Write-Host "Starting VERTEX 2.0 Backend (127.0.0.1:8000)..." -ForegroundColor Cyan
$backendProc = Start-Process -FilePath $VenvPython `
    -ArgumentList @("-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8000") `
    -WorkingDirectory $BackendDir `
    -RedirectStandardOutput $backendOut `
    -RedirectStandardError $backendErr `
    -WindowStyle Hidden `
    -PassThru

# Wait for backend HTTP readiness
$backendReady = $false
for ($i = 0; $i -lt 40; $i++) {
    if ($backendProc.HasExited) {
        Write-Host "Backend process exited prematurely with code $($backendProc.ExitCode)." -ForegroundColor Red
        if (Test-Path $backendErr) {
            Write-Host "--- logs\backend.err.log ---" -ForegroundColor Yellow
            Get-Content $backendErr -Tail 40
        }
        exit 1
    }
    try {
        $resp = Invoke-RestMethod -Uri "http://127.0.0.1:8000/api/v1/health" -TimeoutSec 2 -ErrorAction Stop
        if ($resp.status -eq "ok") {
            $ready = Invoke-RestMethod -Uri "http://127.0.0.1:8000/api/v1/ready" -TimeoutSec 5 -ErrorAction Stop
            if (-not $ready.ready -or -not $ready.database) {
                Start-Sleep -Milliseconds 500
                continue
            }
            $backendReady = $true
            break
        }
    } catch {
        Start-Sleep -Milliseconds 500
    }
}

if (-not $backendReady) {
    Write-Host "Backend failed the health or database readiness check." -ForegroundColor Red
    Stop-Process -Id $backendProc.Id -Force -ErrorAction SilentlyContinue
    if (Test-Path $backendErr) { Get-Content $backendErr -Tail 40 }
    exit 1
}

Write-Host "Starting VERTEX 2.0 Frontend (127.0.0.1:5173)..." -ForegroundColor Cyan
$viteArg = "`"$ViteBin`" --host 127.0.0.1 --port 5173 --strictPort"
$frontendProc = Start-Process -FilePath $nodeCmd.Source `
    -ArgumentList $viteArg `
    -WorkingDirectory $FrontendDir `
    -RedirectStandardOutput $frontendOut `
    -RedirectStandardError $frontendErr `
    -WindowStyle Hidden `
    -PassThru

$frontendReady = $false
for ($i = 0; $i -lt 40; $i++) {
    if ($frontendProc.HasExited) {
        Write-Host "Frontend process exited prematurely with code $($frontendProc.ExitCode)." -ForegroundColor Red
        Stop-Process -Id $backendProc.Id -Force -ErrorAction SilentlyContinue
        if (Test-Path $frontendErr) { Get-Content $frontendErr -Tail 40 }
        exit 1
    }
    try {
        $fResp = Invoke-WebRequest -Uri "http://127.0.0.1:5173" -UseBasicParsing -TimeoutSec 2 -ErrorAction Stop
        if ($fResp.StatusCode -eq 200) {
            $frontendReady = $true
            break
        }
    } catch {
        Start-Sleep -Milliseconds 500
    }
}

if (-not $frontendReady) {
    Write-Host "Frontend failed to respond HTTP 200 on 127.0.0.1:5173 within 20s." -ForegroundColor Red
    Stop-Process -Id $backendProc.Id -Force -ErrorAction SilentlyContinue
    Stop-Process -Id $frontendProc.Id -Force -ErrorAction SilentlyContinue
    if (Test-Path $frontendErr) { Get-Content $frontendErr -Tail 40 }
    exit 1
}

@{
    backend_pid  = $backendProc.Id
    frontend_pid = $frontendProc.Id
    backend_url  = "http://127.0.0.1:8000"
    frontend_url = "http://127.0.0.1:5173"
    started_at   = (Get-Date).ToString("o")
} | ConvertTo-Json | Set-Content $PidFile

Write-Host ""
Write-Host "VERTEX 2.0 started and verified ready:" -ForegroundColor Green
Write-Host "  Frontend Website : http://127.0.0.1:5173 (PID $($frontendProc.Id))"
Write-Host "  Backend API Docs : http://127.0.0.1:8000/docs (PID $($backendProc.Id))"
Write-Host "  Health Endpoint  : http://127.0.0.1:8000/api/v1/health"
Write-Host "  Stop Command     : .\scripts\stop.ps1"

if (-not $NoBrowser) {
    Start-Process "http://127.0.0.1:5173"
}
