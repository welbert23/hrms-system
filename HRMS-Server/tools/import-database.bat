@echo off
setlocal EnableExtensions
title HRMS - Import database

echo ============================================================
echo   HRMS - Database import (hrms_main)
echo ============================================================
echo.
echo This creates the MySQL user hrms_app and imports the schema
echo plus seed data from database.sql.
echo.
echo   WARNING: This REPLACES the existing hrms_main database.
echo.
choice /C YN /M "Continue"
if errorlevel 2 exit /b 0

set "MYSQL=C:\xampp\mysql\bin\mysql.exe"
if not exist "%MYSQL%" (
  echo.
  echo   ERROR: mysql.exe not found at "%MYSQL%".
  echo   Install XAMPP or edit this file.
  echo.
  pause
  exit /b 1
)

echo.
echo Dropping the existing hrms_main database...
"%MYSQL%" -u root -e "DROP DATABASE IF EXISTS hrms_main;"
if errorlevel 1 goto fail

echo Importing MySQL user...
"%MYSQL%" -u root < "%~dp0create-mysql-user.sql"
if errorlevel 1 goto fail

echo Importing schema and seed data...
"%MYSQL%" -u root < "%~dp0..\database.sql"
if errorlevel 1 goto fail

echo.
echo   Done. Database hrms_main is ready.
echo   Login at http://127.0.0.1:8060/ with user / superadmin
echo.
pause
exit /b 0

:fail
echo.
echo   ERROR: Import failed. Make sure MySQL is running and root
echo   has no password (default XAMPP setup), or import manually
echo   through phpMyAdmin.
echo.
pause
exit /b 1
