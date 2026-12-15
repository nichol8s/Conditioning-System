<#
.SYNOPSIS
    Idempotent Windows setup script for VERTEX 2.0.
    Verifies Python & Node.js, creates venv, installs dependencies, runs Alembic migrations,
    bootstraps baseline vibration/anomaly models, and validates frontend build.
#>
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

Write-Host "=== VERTEX 2.0 Setup ===" -ForegroundColor Cyan

# 1. Verify Python >= 3.10
$pyCmd = Get-Command python -ErrorAction SilentlyContinue
if ($pyCmd) {
    $pyPath = $pyCmd.Source
} elseif (Test-Path "$env:LOCALAPPDATA\Programs\Python\Python312\python.exe") {
    $pyPath = "$env:LOCALAPPDATA\Programs\Python\Python312\python.exe"
} else {
    Write-Error "Python 3.10+ not found on PATH. Install Python 3.12+ and re-run setup.ps1."
    exit 1
}

$pyVer = & $pyPath -c "import sys; print(f'{sys.version_info.major}.{sys.version_info.minor}')"
Write-Host "Python detected: $pyPath (v$pyVer)"

# 2. Verify Node.js & npm
$nodeCmd = Get-Command node -ErrorAction SilentlyContinue
$npmCmd = Get-Command npm.cmd -ErrorAction SilentlyContinue
if (-not $nodeCmd -or -not $npmCmd) {
    Write-Error "Node.js / npm.cmd not found on PATH. Install Node.js 18+ and re-run setup.ps1."
    exit 1
}
$nodeVer = & $nodeCmd.Source -v
Write-Host "Node.js detected: $($nodeCmd.Source) ($nodeVer)"

# 3. Environment file
$envFile = Join-Path $Root ".env"
$envExample = Join-Path $Root ".env.example"
if (-not (Test-Path $envFile) -and (Test-Path $envExample)) {
    Copy-Item $envExample $envFile
    Write-Host "Created .env from .env.example"
}

# 4. Python Virtual Environment & Backend Dependencies
$venvPython = Join-Path $Root "backend\.venv\Scripts\python.exe"
if (-not (Test-Path $venvPython)) {
    Write-Host "Creating Python virtual environment in backend\.venv..."
    & $pyPath -m venv (Join-Path $Root "backend\.venv")
}

Write-Host "Installing backend dependencies..."
& $venvPython -m pip install --upgrade pip
& $venvPython -m pip install -r (Join-Path $Root "backend\requirements.txt")
if ($LASTEXITCODE -ne 0) {
    Write-Error "Backend dependency installation failed."
    exit 1
}

# 5. Database Migrations & Baseline Model Bootstrap
Write-Host "Running Alembic database migrations..."
$backendDir = Join-Path $Root "backend"
$alembicExe = Join-Path $Root "backend\.venv\Scripts\alembic.exe"
Push-Location $backendDir
try {
    & $alembicExe upgrade head
    if ($LASTEXITCODE -ne 0) { throw "Alembic upgrade failed." }
} finally {
    Pop-Location
}

Write-Host "Ensuring baseline vibration & anomaly ML models exist..."
& $venvPython (Join-Path $Root "training\train_models.py")
if ($LASTEXITCODE -ne 0) {
    Write-Error "Baseline ML bootstrap training failed."
    exit 1
}

# 6. Frontend Dependencies & Production Build Verification
Write-Host "Installing frontend dependencies & verifying production build..."
$frontendDir = Join-Path $Root "frontend"
Push-Location $frontendDir
try {
    & npm.cmd install
    if ($LASTEXITCODE -ne 0) { throw "npm install failed." }
    & npm.cmd run build
    if ($LASTEXITCODE -ne 0) { throw "Frontend TypeScript/Vite build failed." }
} finally {
    Pop-Location
}

Write-Host "VERTEX 2.0 setup complete. Run .\scripts\start.ps1 to launch." -ForegroundColor Green
