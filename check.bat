@echo off
rem Double-click to check (read-only): compare every tool entry with the repo. No arguments needed.
chcp 65001 >nul
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\sync.ps1" -Check
set EXITCODE=%ERRORLEVEL%
echo.
if "%EXITCODE%"=="0" (echo [OK] All entries are in sync.) else (echo [OUT OF SYNC] Double-click install.bat to update.)
if not defined AI_CONFIG_NO_PAUSE pause
exit /b %EXITCODE%
