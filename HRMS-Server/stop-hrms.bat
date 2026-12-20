@echo off
setlocal EnableExtensions
title HRMS - Stop local PHP servers

echo Stopping the HRMS PHP web servers (ports 8060 and 8070)...
powershell.exe -NoProfile -ExecutionPolicy Bypass -Command ^
  "$killed = @(); foreach ($port in 8060,8070) { Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique | ForEach-Object { $p = Get-Process -Id $_ -ErrorAction SilentlyContinue; if ($p -and $p.ProcessName -eq 'php') { Stop-Process -Id $_ -Force; $killed += $port } } }; if ($killed.Count -gt 0) { Write-Host ('      Stopped web server on port(s): ' + (($killed | Sort-Object -Unique) -join ', ')) } else { Write-Host '      No HRMS PHP servers were running.' }"

echo.
echo MySQL was left running so your data stays available.
echo To shut MySQL down: C:\xampp\mysql\bin\mysqladmin.exe -u root shutdown
echo.
exit /b 0
