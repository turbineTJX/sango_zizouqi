@echo off
cd /d "%~dp0"
node scripts\voice-studio\server.mjs --open
if errorlevel 1 pause
