@echo off
setlocal EnableExtensions
title HRMS - Human Resource Management System (PHP + MySQL)

echo ============================================================
echo   HRMS - HUMAN RESOURCE MANAGEMENT SYSTEM
echo   PHP 8 + MySQL (MariaDB) - local launcher
echo ============================================================
echo.

set "PHP=C:\xampp\php\php.exe"
set "MYSQLD=C:\xampp\mysql\bin\mysqld.exe"
set "MYSQL=C:\xampp\mysql\bin\mysql.exe"
set "BASE=%~dp0"

if not exist "%PHP%" (
  echo   ERROR: PHP not found at "%PHP%".
  echo   Install XAMPP or edit PHP in this file.
  echo.
  pause
  exit /b 1
)
if not exist "%MYSQLD%" (
  echo   ERROR: MySQL not found at "%MYSQLD%".
  echo   Install XAMPP or edit MYSQLD in this file.
  echo.
  pause
  exit /b 1
)

echo [1/9] Checking MySQL on port 3306...
powershell.exe -NoProfile -ExecutionPolicy Bypass -Command ^
  "if (-not (Test-NetConnection 127.0.0.1 -Port 3306 -WarningAction SilentlyContinue).TcpTestSucceeded) { Write-Host '      Starting MySQL...'; Start-Process -FilePath '%MYSQLD%' -ArgumentList '--defaults-file=C:\xampp\mysql\bin\my.ini','--standalone' -WindowStyle Hidden; for ($i=0; $i -lt 40; $i++) { Start-Sleep -Milliseconds 500; if ((Test-NetConnection 127.0.0.1 -Port 3306 -WarningAction SilentlyContinue).TcpTestSucceeded) { break } } }; if ((Test-NetConnection 127.0.0.1 -Port 3306 -WarningAction SilentlyContinue).TcpTestSucceeded) { Write-Host '      MySQL is up.' } else { Write-Host '      ERROR: MySQL did not start.'; exit 1 }"
if errorlevel 1 (
  echo.
  echo   Check C:\xampp\mysql\data\mysql_error.log and try again.
  echo.
  pause
  exit /b 1
)

echo [2/9] Checking database hrms_main...
"%MYSQL%" -u root -N -e "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='hrms_main' AND table_name='users';" > "%TEMP%\hrms_dbcheck.txt" 2>nul
set /p TABLES=<"%TEMP%\hrms_dbcheck.txt"
del "%TEMP%\hrms_dbcheck.txt" >nul 2>&1
if "%TABLES%"=="1" goto dbready

echo       Database not found - importing database.sql ...
"%MYSQL%" -u root < "%BASE%tools\create-mysql-user.sql"
if errorlevel 1 goto dbimportfail
"%MYSQL%" -u root < "%BASE%database.sql"
if errorlevel 1 goto dbimportfail
echo       Database created.
goto dbready

:dbimportfail
echo.
echo   ERROR: Could not import the database.
echo   Run HRMS-Server\tools\import-database.bat as Administrator and try again.
echo.
pause
exit /b 1

:migrationfail
echo.
echo   ERROR: Could not update the attendance table.
echo   Run HRMS-Server\tools\migrate-attendance-breaks.sql manually and try again.
echo.
pause
exit /b 1

:payrollmigrationfail
echo.
echo   ERROR: Could not update the payroll rules.
echo   Run HRMS-Server\tools\migrate-payroll-rules.sql manually and try again.
echo.
pause
exit /b 1

:branchmigrationfail
echo.
echo   ERROR: Could not update the branch tables.
echo   Run HRMS-Server\tools\migrate-branches.sql manually and try again.
echo.
pause
exit /b 1
:securitymigrationfail
echo.
echo   ERROR: Could not update the security tables.
echo   Run HRMS-Server\tools\migrate-security.sql manually and try again.
echo.
pause
exit /b 1

:featuremigrationfail
echo.
echo   ERROR: Could not update the expanded HR feature tables.
echo   Run HRMS-Server\tools\migrate-features.sql manually and try again.
echo.
pause
exit /b 1

:dbready
echo       Database is ready.
echo [3/9] Checking attendance break columns...
"%MYSQL%" -u root < "%BASE%tools\migrate-attendance-breaks.sql"
if errorlevel 1 goto migrationfail
echo       Attendance breaks are ready.
echo [4/9] Checking payroll rule settings...
"%MYSQL%" -u root < "%BASE%tools\migrate-payroll-rules.sql" >nul
if errorlevel 1 goto payrollmigrationfail
echo       Payroll rules are ready.
echo [5/9] Checking branch tables...
"%MYSQL%" -u root < "%BASE%tools\migrate-branches.sql" >nul
if errorlevel 1 goto branchmigrationfail
echo       Branches are ready.
echo [6/9] Checking API rate-limit table...
"%MYSQL%" -u root hrms_main < "%BASE%tools\migrate-security.sql" >nul
if errorlevel 1 goto securitymigrationfail
echo       API throttling is ready.
echo [7/9] Checking expanded feature tables...
"%MYSQL%" -u root < "%BASE%tools\migrate-features.sql" >nul
if errorlevel 1 goto featuremigrationfail
echo       HR features are ready.
echo [8/9] Starting PHP servers...
powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "if (Get-NetTCPConnection -LocalPort 8070 -State Listen -ErrorAction SilentlyContinue) { exit 0 } else { exit 1 }"
if errorlevel 1 start "HRMS API" /min "%PHP%" -S 127.0.0.1:8070 -t "%BASE:~0,-1%"
powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "if (Get-NetTCPConnection -LocalPort 8060 -State Listen -ErrorAction SilentlyContinue) { exit 0 } else { exit 1 }"
if errorlevel 1 start "HRMS App" /min "%PHP%" -S 127.0.0.1:8060 -t "%BASE%..\HRMS-System\app"
powershell.exe -NoProfile -ExecutionPolicy Bypass -Command ^
  "for ($i=0; $i -lt 20; $i++) { $a=(Test-NetConnection 127.0.0.1 -Port 8070 -WarningAction SilentlyContinue).TcpTestSucceeded; $b=(Test-NetConnection 127.0.0.1 -Port 8060 -WarningAction SilentlyContinue).TcpTestSucceeded; if ($a -and $b) { exit 0 }; Start-Sleep -Milliseconds 500 }; exit 1"
if errorlevel 1 (
  echo   ERROR: The PHP servers did not start.
  echo   Make sure nothing else is using ports 8060 and 8070, then try again.
  pause
  exit /b 1
)

echo [9/9] Opening the app...
start "" "http://127.0.0.1:8060/"
echo.
echo   App:        http://127.0.0.1:8060/
echo   API:        http://127.0.0.1:8070/api.php
echo   Database:   hrms_main  ^|  config: HRMS-Server\config.local.php
echo   Login:      user / superadmin (see ACCOUNTS-LOCAL.txt)
echo.
echo   Keep the two minimised "php.exe" windows open while using the system.
echo   Run STOP-HRMS.bat when you are done.
echo.
exit /b 0
