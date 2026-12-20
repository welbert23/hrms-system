@echo off
setlocal
cd /d "%~dp0"
echo Starting HRMS live tunnel...
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\start-live.ps1" %*
echo.
pause
