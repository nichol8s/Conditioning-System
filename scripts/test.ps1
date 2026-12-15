<#
.SYNOPSIS
    Runs all backend (pytest) and frontend (vitest + tsc/build) tests.
#>
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

Write-Host "=== Running Backend Pytest Suite ===" -ForegroundColor Cyan
& backend\.venv\Scripts\python.exe -m pytest backend\tests -v

Write-Host "=== Running Frontend Build & Vitest ===" -ForegroundColor Cyan
Push-Location frontend
npm run build
npm test
Pop-Location

Write-Host "All automated checks passed." -ForegroundColor Green
