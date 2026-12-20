@echo off
cd /d "%~dp0"
start "Hindsight PR web app" cmd /k npm run dev
start "Hindsight PR Band agent" cmd /k npm run band
echo Two windows opened. Open http://localhost:3000 in your browser.
pause
