@echo off
chcp 65001 >nul
rem Apre la porta 8787 del PC nel Firewall di Windows (serve per collegare i telefoni sulla stessa Wi-Fi).
rem Clicca SI' quando Windows chiede i permessi di amministratore.
net session >nul 2>nul
if errorlevel 1 (
  powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b
)
netsh advfirewall firewall delete rule name="Massoni 8787" >nul 2>nul
netsh advfirewall firewall add rule name="Massoni 8787" dir=in action=allow protocol=TCP localport=8787 >nul
if errorlevel 1 (
  echo Non e' stato possibile aggiungere la regola al Firewall.
) else (
  echo Fatto: porta 8787 aperta nel Firewall di Windows per la rete locale.
)
pause
