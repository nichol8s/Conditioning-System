<#
.SYNOPSIS
    Safely stops only the VERTEX 2.0 backend and frontend processes (and their child trees)
    recorded in logs\pids.json. Does not terminate unrelated Python or Node.js processes.
#>
$Root = Split-Path -Parent $PSScriptRoot
$PidFile = Join-Path $Root "logs\pids.json"

function Stop-ProcessTree([int]$ParentPid) {
    $children = Get-CimInstance Win32_Process -Filter "ParentProcessId = $ParentPid" -ErrorAction SilentlyContinue
    foreach ($child in $children) {
        Stop-ProcessTree -ParentPid ([int]$child.ProcessId)
    }
    Stop-Process -Id $ParentPid -Force -ErrorAction SilentlyContinue
}

if (Test-Path $PidFile) {
    $pids = Get-Content $PidFile -Raw | ConvertFrom-Json
    $stopped = @()
    foreach ($p in @($pids.backend_pid, $pids.frontend_pid)) {
        if ($p -and ($p -as [int])) {
            $proc = Get-CimInstance Win32_Process -Filter "ProcessId = $([int]$p)" -ErrorAction SilentlyContinue
            if (-not $proc -or $proc.CreationDate -gt ([datetime]$pids.started_at).AddSeconds(1)) { continue }
            if ($p -eq $pids.backend_pid) {
                if ($proc.ExecutablePath -ne (Join-Path $Root 'backend\.venv\Scripts\python.exe') -or $proc.CommandLine -notlike '*uvicorn app.main:app*') { continue }
            } elseif ($proc.Name -ne 'node.exe' -or -not $proc.CommandLine.Contains((Join-Path $Root 'frontend\node_modules\vite\bin\vite.js'))) { continue }
            Stop-ProcessTree -ParentPid ([int]$p)
            $stopped += $p
        }
    }
    Remove-Item $PidFile -Force -ErrorAction SilentlyContinue
    Write-Host "Stopped VERTEX 2.0 managed processes: $($stopped -join ', ')" -ForegroundColor Yellow
} else {
    Write-Host "No logs\pids.json found; no managed VERTEX processes to stop." -ForegroundColor Gray
}
