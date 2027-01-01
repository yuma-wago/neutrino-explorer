@echo off
rem Starts Neutrino Explorer and opens it in the browser. Close this window to stop it.
cd /d "%~dp0"
curl -s -o nul -m 2 http://127.0.0.1:5173 && (start "" http://localhost:5173 & exit /b)
if not exist node_modules call npm install
call npm run dev -- --open
pause
