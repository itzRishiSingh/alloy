@echo off
setlocal enabledelayedexpansion
title Alloy — Full One-Click Setup

echo.
echo  =============================================
echo    ALLOY // Full Offline Setup ^& Installer
echo  =============================================
echo.

cd /d "%~dp0"

:: Helper check for winget
where winget >nul 2>nul
if errorlevel 1 (
    set "HAS_WINGET=0"
) else (
    set "HAS_WINGET=1"
)

:: 1. Node.js 18+
where node >nul 2>nul
if errorlevel 1 (
    if "%HAS_WINGET%"=="1" (
        echo  [1/6] Node.js missing — installing via winget...
        winget install -e --id OpenJS.NodeJS.LTS --accept-package-agreements --accept-source-agreements
        call :refresh_path
    ) else (
        echo  [ERROR] Node.js is not installed and winget is unavailable.
        echo  Install Node.js 18+ from https://nodejs.org and re-run setup.bat.
        pause
        exit /b 1
    )
)
where node >nul 2>nul
if errorlevel 1 (
    echo  [ERROR] Node.js was installed, but PATH needs a restart.
    echo  Please close this window and run setup.bat again.
    pause
    exit /b 1
)
for /f "tokens=*" %%v in ('node -v') do echo  [OK] Node.js %%v

:: 2. FFmpeg (audio/video + desktop image conversions)
where ffmpeg >nul 2>nul
if errorlevel 1 (
    if "%HAS_WINGET%"=="1" (
        echo.
        echo  [2/6] FFmpeg missing — installing via winget...
        winget install -e --id Gyan.FFmpeg --accept-package-agreements --accept-source-agreements
        call :refresh_path
    ) else (
        echo  [WARN] FFmpeg not found and winget is unavailable. Install manually from https://ffmpeg.org
    )
) else (
    echo  [OK] FFmpeg detected.
)

:: 3. Poppler / pdftoppm (PDF -> JPG/PNG conversions)
where pdftoppm >nul 2>nul
if errorlevel 1 (
    if "%HAS_WINGET%"=="1" (
        echo.
        echo  [3/6] pdftoppm missing — installing Poppler via winget...
        winget install -e --id oschwartz10612.Poppler --accept-package-agreements --accept-source-agreements
        call :refresh_path
    ) else (
        echo  [WARN] pdftoppm not found and winget is unavailable. Install Poppler for PDF-^>image support.
    )
) else (
    echo  [OK] pdftoppm detected.
)

:: 4. npm dependencies
echo.
echo  [4/6] Installing project dependencies...
call npm.cmd install
if errorlevel 1 (
    echo  [ERROR] npm install failed.
    pause
    exit /b 1
)

:: 5. Ensure Electron desktop binary exists (in case npm skipped postinstall)
if not exist "node_modules\electron\dist\electron.exe" (
    echo.
    echo  [5/6] Downloading Electron desktop binary...
    node node_modules\electron\install.js
    if errorlevel 1 (
        echo  [ERROR] Could not download Electron binary.
        pause
        exit /b 1
    )
) else (
    echo  [5/6] Electron desktop binary ready.
)

:: 6. Build lightweight production bundle
echo.
echo  [6/6] Building production UI bundle...
call npm.cmd run build
if errorlevel 1 (
    echo  [ERROR] Build failed.
    pause
    exit /b 1
)

echo.
echo  =============================================
echo    All dependencies installed ^& built!
echo    Launching Alloy...
echo    Next time, just run launch-alloy.bat
echo  =============================================
echo.
start "" "node_modules\electron\dist\electron.exe" "electron\main.cjs"
exit /b 0

:refresh_path
for /f "usebackq tokens=2,*" %%A in (`reg query "HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\Environment" /v Path 2^>nul`) do set "SYS_PATH=%%B"
for /f "usebackq tokens=2,*" %%A in (`reg query "HKCU\Environment" /v Path 2^>nul`) do set "USR_PATH=%%B"
set "PATH=%SYS_PATH%;%USR_PATH%"
exit /b 0
