@echo off
cd /d "%~dp0"

echo Clearing port 8000...
for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":8000 " 2^>nul') do taskkill /PID %%a /F >nul 2>&1
timeout /t 1 /nobreak >nul

echo Starting TierUp AI...
start "TierUp AI" cmd /k "cd backend && python -m uvicorn main:app --port 8000"

echo.
echo TierUp AI is starting at http://localhost:8000
echo.
