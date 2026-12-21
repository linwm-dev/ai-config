@echo off
rem Double-click to install/update: pull latest repo content, then sync every tool entry. No arguments needed.
chcp 65001 >nul
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\sync.ps1" -Apply -Pull
set EXITCODE=%ERRORLEVEL%
echo.
if "%EXITCODE%"=="0" (echo [DONE] All entries are in sync.) else (echo [FAILED] exit code %EXITCODE%. See the log above.)
if not defined AI_CONFIG_NO_PAUSE pause
exit /b %EXITCODE%
