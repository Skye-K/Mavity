@echo off
chcp 65001 >nul
setlocal
set "ELECTRON_RUN_AS_NODE="

set "ROOT=%~dp0"
set "AGY_EXE=%LOCALAPPDATA%\Programs\antigravity\Antigravity.exe"

:: Locate node.exe (PATH or Volta fallback)
set "NODE_EXE=node"
where node >nul 2>nul
if errorlevel 1 (
  for /f "delims=" %%D in ('dir /b /ad /o-n "%LOCALAPPDATA%\Volta\tools\image\node" 2^>nul') do (
    if exist "%LOCALAPPDATA%\Volta\tools\image\node\%%D\node.exe" (
      set "NODE_EXE=%LOCALAPPDATA%\Volta\tools\image\node\%%D\node.exe"
      goto :node_found
    )
  )
)
:node_found

:: Launch Antigravity with CDP port 9222 if port is not already listening
powershell -NoProfile -Command "try { Invoke-RestMethod -Uri 'http://127.0.0.1:9222/json/list' -TimeoutSec 1 | Out-Null; exit 0 } catch { exit 1 }"
if errorlevel 1 (
  if exist "%AGY_EXE%" (
    echo [Mavity] Launching Antigravity with remote debugging port 9222...
    start "" "%AGY_EXE%" --remote-debugging-port=9222 --remote-allow-origins=*
    timeout /t 3 /nobreak >nul
  ) else (
    echo [Mavity] Antigravity.exe not found at %AGY_EXE%
    echo [Mavity] Please start Antigravity manually with: --remote-debugging-port=9222 --remote-allow-origins=*
  )
)

echo [Mavity] Starting Mavity daemon and local bridge...
cd /d "%ROOT%"
"%NODE_EXE%" scripts\launch.js
