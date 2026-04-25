@echo off
cd /d "%~dp0"
echo Rebuilding TierUp frontend (run this after code updates)...
cd frontend
call npm run build
echo.
echo Done! The new build is live. Start with TierUp.vbs or start.bat
pause
