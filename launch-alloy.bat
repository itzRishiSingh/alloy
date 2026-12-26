@echo off
setlocal
cd /d "%~dp0"

if not exist "node_modules\electron" (
  echo Installing Alloy desktop dependencies...
  call npm.cmd install
  if errorlevel 1 (
    echo Failed to install dependencies.
    pause
    exit /b 1
  )
)

if not exist "dist\index.html" (
  echo Building Alloy desktop UI...
  call npm.cmd run build
  if errorlevel 1 (
    echo Build failed.
    pause
    exit /b 1
  )
)

echo Launching Alloy Desktop...
start "" "%~dp0node_modules\electron\dist\electron.exe" "%~dp0electron\main.cjs"
exit /b 0
