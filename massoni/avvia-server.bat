@echo off
chcp 65001 >nul
title Massoni — server del gruppo
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo   Node.js non e' installato su questo PC.
  echo   Scaricalo da https://nodejs.org (versione LTS), installalo e riapri questo file.
  echo.
  pause
  exit /b 1
)

echo Avvio del server Massoni... il browser si aprira' tra un istante.
start "" /b cmd /c "timeout /t 2 /nobreak >nul & start "" http://localhost:8787"
node server.js
echo.
pause
