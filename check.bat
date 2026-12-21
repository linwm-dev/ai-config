@echo off
rem Double-click to check (read-only): compare every tool entry with the repo. No arguments needed.
chcp 65001 >nul
where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js was not found. Install Node.js 18 or later from https://nodejs.org and run this again.
  set EXITCODE=2
  goto :end
)
node "%~dp0scripts\sync.mjs" --check
set EXITCODE=%ERRORLEVEL%
echo.
if "%EXITCODE%"=="0" (echo [OK] All entries are in sync.) else if "%EXITCODE%"=="1" (echo [OUT OF SYNC] Double-click install.bat to update.) else (echo [ERROR] exit code %EXITCODE%. See the message above.)
:end
if not defined AI_CONFIG_NO_PAUSE pause
exit /b %EXITCODE%
