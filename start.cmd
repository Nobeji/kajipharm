@echo off
rem Starts KAJIPharm and opens it in the browser. Keep this window open while working.
cd /d "%~dp0"
set KPORT=3000
for /f "tokens=2 delims==" %%a in ('findstr /b "PORT=" backend\.env') do set KPORT=%%a

curl -s http://localhost:%KPORT%/health | findstr kajipharm >nul && (
  start "" http://localhost:%KPORT%
  exit /b 0
)

start "" /b cmd /c "ping -n 6 127.0.0.1 >nul & start http://localhost:%KPORT%"
call pnpm.cmd start
pause
