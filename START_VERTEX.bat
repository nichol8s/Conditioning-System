@echo off
setlocal
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\start.ps1"
if errorlevel 1 (
    echo.
    echo [ERROR] VERTEX 2.0 failed to start. Review output above or logs\backend.err.log.
    pause
    exit /b 1
)
endlocal
