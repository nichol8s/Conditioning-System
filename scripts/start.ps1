<#
.SYNOPSIS
    Starts VERTEX 2.0 FastAPI backend and Vite frontend in background windows/jobs.
#>
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

New-Item -ItemType Directory -Force -Path "logs" | Out-Null

$backendProc = Start-Process -FilePath "$Root\backend\.venv\Scripts\uvicorn.exe" `
    -ArgumentList "app.main:app --host 127.0.0.1 --port 8000" `
    -WorkingDirectory "$Root\backend" `
    -RedirectStandardOutput "$Root\logs\backend.out.log" `
    -RedirectStandardError "$Root\logs\backend.err.log" `
    -PassThru

$frontendProc = Start-Process -FilePath "npm.cmd" `
    -ArgumentList "run dev" `
    -WorkingDirectory "$Root\frontend" `
    -RedirectStandardOutput "$Root\logs\frontend.out.log" `
    -RedirectStandardError "$Root\logs\frontend.err.log" `
    -PassThru

@{ backend_pid = $backendProc.Id; frontend_pid = $frontendProc.Id } | ConvertTo-Json | Set-Content "$Root\logs\pids.json"

Write-Host "VERTEX 2.0 started:" -ForegroundColor Green
Write-Host "  Backend API: http://127.0.0.1:8000/docs (PID $($backendProc.Id))"
Write-Host "  Frontend UI: http://127.0.0.1:5173 (PID $($frontendProc.Id))"
