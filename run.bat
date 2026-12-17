@echo off
rem Processes the registrations, then opens the review dashboard.
rem Usage: .\run.bat            (default cutoff)
rem        .\run.bat --cutoff 2026-12-05
setlocal
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Get version 20.9 or later from https://nodejs.org
  goto :failed
)

if not exist "node_modules\" (
  echo Installing dependencies. This is only needed the first time...
  call npm install
  if errorlevel 1 goto :failed
)

call npm run process -- %*
if errorlevel 1 goto :failed

netstat -ano | findstr /r /c:":3000 .*LISTENING" >nul
if not errorlevel 1 (
  echo.
  echo Port 3000 is already in use. If the dashboard is already running, refresh
  echo http://localhost:3000 to see these results. Otherwise close the other program.
  goto :failed
)

echo.
echo Starting the dashboard at http://localhost:3000
echo Keep this window open. Press Ctrl+C to stop.
start "" /min cmd /c "timeout /t 5 /nobreak >nul & start http://localhost:3000"
call npm run dev -- -p 3000
exit /b

:failed
echo.
pause
exit /b 1
