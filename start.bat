@echo off
setlocal
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo  Node.js was not found on this computer.
  echo  Install it from https://nodejs.org/ and run this file again.
  echo.
  pause
  exit /b 1
)

echo.
echo  Starting FocusFlow local server...
echo.
node server.js
pause
