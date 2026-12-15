<#
.SYNOPSIS
    Idempotent Windows setup script for VERTEX 2.0.
#>
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

Write-Host "=== VERTEX 2.0 Setup ===" -ForegroundColor Cyan

if (-not (Test-Path ".env")) {
    Copy-Item ".env.example" ".env"
    Write-Host "Created .env from .env.example"
}

$py = Get-Command python -ErrorAction SilentlyContinue
if (-not $py) {
    $pyPath = "$env:LOCALAPPDATA\Programs\Python\Python312\python.exe"
} else {
    $pyPath = $py.Source
}

if (-not (Test-Path "backend\.venv\Scripts\python.exe")) {
    Write-Host "Creating Python virtual environment..."
    & $pyPath -m venv backend\.venv
}

Write-Host "Installing backend dependencies..."
& backend\.venv\Scripts\python.exe -m pip install --upgrade pip
& backend\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt

Write-Host "Running database migrations & bootstrap ML training..."
Push-Location backend
& .\.venv\Scripts\alembic.exe upgrade head
Pop-Location
& backend\.venv\Scripts\python.exe training\train_models.py

Write-Host "Installing frontend dependencies..."
Push-Location frontend
npm install
npm run build
Pop-Location

Write-Host "VERTEX 2.0 setup complete." -ForegroundColor Green
