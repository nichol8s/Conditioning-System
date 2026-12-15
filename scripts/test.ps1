<#
.SYNOPSIS
    Runs all backend (pytest) and frontend (tsc + vite build + vitest) automated tests.
#>
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

$venvPython = Join-Path $Root "backend\.venv\Scripts\python.exe"
if (-not (Test-Path $venvPython)) {
    Write-Error "Backend virtual environment missing at $venvPython."
    exit 1
}

Write-Host "=== Running Backend Pytest Suite ===" -ForegroundColor Cyan
& $venvPython -m pytest (Join-Path $Root "backend\tests") -v
if ($LASTEXITCODE -ne 0) {
    Write-Error "Backend pytest suite failed."
    exit $LASTEXITCODE
}

Write-Host "=== Running Frontend TypeScript Build & Vitest Suite ===" -ForegroundColor Cyan
Push-Location (Join-Path $Root "frontend")
try {
    & npm.cmd run build
    if ($LASTEXITCODE -ne 0) { throw "Frontend build failed." }
    & npm.cmd test
    if ($LASTEXITCODE -ne 0) { throw "Frontend Vitest suite failed." }
} finally {
    Pop-Location
}

Write-Host "All backend and frontend automated checks passed." -ForegroundColor Green
