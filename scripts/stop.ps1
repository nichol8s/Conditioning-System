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
            Stop-ProcessTree -ParentPid ([int]$p)
            $stopped += $p
        }
    }
    Remove-Item $PidFile -Force -ErrorAction SilentlyContinue
    Write-Host "Stopped VERTEX 2.0 managed processes: $($stopped -join ', ')" -ForegroundColor Yellow
} else {
    Write-Host "No logs\pids.json found; no managed VERTEX processes to stop." -ForegroundColor Gray
}
