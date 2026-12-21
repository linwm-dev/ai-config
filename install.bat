@echo off
rem Double-click to install/update: pull latest repo content, then sync every tool entry. No arguments needed.
chcp 65001 >nul
where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js was not found. Install Node.js 18 or later from https://nodejs.org and run this again.
  set EXITCODE=1
  goto :end
)
node "%~dp0scripts\sync.mjs" --apply --pull
set EXITCODE=%ERRORLEVEL%
echo.
if "%EXITCODE%"=="0" (echo [DONE] All entries are in sync.) else (echo [FAILED] exit code %EXITCODE%. See the log above.)
:end
if not defined AI_CONFIG_NO_PAUSE pause
exit /b %EXITCODE%
