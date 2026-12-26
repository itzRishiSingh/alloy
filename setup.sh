#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

echo ""
echo "  ============================================"
echo "    ALLOY // Offline File Converter Setup"
echo "  ============================================"
echo ""

if ! command -v node >/dev/null 2>&1; then
  echo "  [ERROR] Node.js 18+ is required. Install it from https://nodejs.org"
  exit 1
fi
echo "  [OK] Node.js $(node -v)"

echo ""
echo "  [1/3] Installing dependencies..."
npm install

if [ ! -f "node_modules/electron/dist/electron" ] && [ ! -d "node_modules/electron/dist/Electron.app" ]; then
  echo ""
  echo "  [2/3] Downloading Electron desktop binary..."
  node node_modules/electron/install.js
else
  echo "  [2/3] Electron desktop binary ready."
fi

echo ""
echo "  [3/3] Building production UI bundle..."
npm run build

echo ""
echo "  --- Local Engine Check ---"
command -v ffmpeg >/dev/null 2>&1 && echo "  [OK] FFmpeg detected." || echo "  [OPTIONAL] FFmpeg not found (install via brew install ffmpeg / apt install ffmpeg)."
command -v pdftoppm >/dev/null 2>&1 && echo "  [OK] pdftoppm detected." || echo "  [OPTIONAL] pdftoppm not found (install poppler for PDF -> image)."

echo ""
echo "  Setup complete! Launching Alloy..."
npm run desktop
