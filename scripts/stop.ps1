<#
.SYNOPSIS
    Stops running VERTEX 2.0 backend and frontend processes.
#>
$Root = Split-Path -Parent $PSScriptRoot
$PidFile = Join-Path $Root "logs\pids.json"

if (Test-Path $PidFile) {
    $pids = Get-Content $PidFile | ConvertFrom-Json
    foreach ($p in @($pids.backend_pid, $pids.frontend_pid)) {
        if ($p) {
            Stop-Process -Id $p -Force -ErrorAction SilentlyContinue
        }
    }
    Remove-Item $PidFile -Force
    Write-Host "Stopped VERTEX 2.0 processes." -ForegroundColor Yellow
} else {
    Write-Host "No active pids.json found."
}
