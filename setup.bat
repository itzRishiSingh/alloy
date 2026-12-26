@echo off
setlocal enabledelayedexpansion
title Alloy — One-Click Setup

echo.
echo  ============================================
echo    ALLOY // Offline File Converter Setup
echo  ============================================
echo.

cd /d "%~dp0"

:: 1. Check Node.js
where node >nul 2>nul
if errorlevel 1 (
    echo  [ERROR] Node.js is not installed.
    echo  Install Node.js 18+ from https://nodejs.org or run:
    echo      winget install OpenJS.NodeJS.LTS
    echo.
    pause
    exit /b 1
)
for /f "tokens=*" %%v in ('node -v') do echo  [OK] Node.js %%v

:: 2. Install npm dependencies
echo.
echo  [1/3] Installing dependencies...
call npm.cmd install
if errorlevel 1 (
    echo  [ERROR] npm install failed.
    pause
    exit /b 1
)

:: 3. Ensure Electron desktop binary exists (in case npm skipped postinstall)
if not exist "node_modules\electron\dist\electron.exe" (
    echo.
    echo  [2/3] Downloading Electron desktop binary...
    node node_modules\electron\install.js
    if errorlevel 1 (
        echo  [ERROR] Could not download Electron binary.
        pause
        exit /b 1
    )
) else (
    echo  [2/3] Electron desktop binary ready.
)

:: 4. Build lightweight production bundle
echo.
echo  [3/3] Building production UI bundle...
call npm.cmd run build
if errorlevel 1 (
    echo  [ERROR] Build failed.
    pause
    exit /b 1
)

:: 5. Check optional local engines
echo.
echo  --- Local Engine Check ---
where ffmpeg >nul 2>nul
if errorlevel 1 (
    echo  [OPTIONAL] FFmpeg not found in PATH (needed for audio/video/image conversions).
    echo             Install via: winget install Gyan.FFmpeg
) else (
    echo  [OK] FFmpeg detected.
)

where pdftoppm >nul 2>nul
if errorlevel 1 (
    echo  [OPTIONAL] pdftoppm not found in PATH (needed for PDF -^> JPG/PNG).
    echo             Install Poppler or MiKTeX if you convert PDFs to images.
) else (
    echo  [OK] pdftoppm detected.
)

echo.
echo  ============================================
echo    Setup complete! Launching Alloy...
echo    Next time, just run launch-alloy.bat
echo  ============================================
echo.
start "" "node_modules\electron\dist\electron.exe" "electron\main.cjs"
exit /b 0
