@echo off
REM CampusCare - start backend + frontend together for local development.
cd /d "%~dp0backend"
start "CampusCare Backend" cmd /k "venv\Scripts\activate && python app.py"
cd /d "%~dp0frontend"
start "CampusCare Frontend" cmd /k "npm run dev"
echo Backend:  http://127.0.0.1:5000
echo Frontend: http://localhost:5173
