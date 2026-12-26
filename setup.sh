#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

echo ""
echo "  ============================================="
echo "    ALLOY // Full Offline Setup & Installer"
echo "  ============================================="
echo ""

install_pkg() {
  local pkg="$1"
  if command -v brew >/dev/null 2>&1; then
    brew install "$pkg"
  elif command -v apt-get >/dev/null 2>&1; then
    sudo apt-get update -qq && sudo apt-get install -y "$pkg"
  elif command -v dnf >/dev/null 2>&1; then
    sudo dnf install -y "$pkg"
  elif command -v pacman >/dev/null 2>&1; then
    sudo pacman -S --noconfirm "$pkg"
  else
    echo "  [WARN] No supported package manager found. Please install '$pkg' manually."
    return 1
  fi
}

# 1. Node.js 18+
if ! command -v node >/dev/null 2>&1; then
  echo "  [1/6] Node.js missing — installing..."
  if command -v apt-get >/dev/null 2>&1; then
    install_pkg nodejs && install_pkg npm
  else
    install_pkg node || install_pkg nodejs
  fi
fi
if ! command -v node >/dev/null 2>&1; then
  echo "  [ERROR] Node.js 18+ could not be installed automatically. Install from https://nodejs.org"
  exit 1
fi
echo "  [OK] Node.js $(node -v)"

# 2. FFmpeg
if ! command -v ffmpeg >/dev/null 2>&1; then
  echo ""
  echo "  [2/6] FFmpeg missing — installing..."
  install_pkg ffmpeg || true
else
  echo "  [OK] FFmpeg detected."
fi

# 3. Poppler / pdftoppm
if ! command -v pdftoppm >/dev/null 2>&1; then
  echo ""
  echo "  [3/6] pdftoppm missing — installing Poppler..."
  if command -v brew >/dev/null 2>&1; then
    install_pkg poppler || true
  else
    install_pkg poppler-utils || install_pkg poppler || true
  fi
else
  echo "  [OK] pdftoppm detected."
fi

# 4. npm dependencies
echo ""
echo "  [4/6] Installing project dependencies..."
npm install

# 5. Electron binary
if [ ! -f "node_modules/electron/dist/electron" ] && [ ! -d "node_modules/electron/dist/Electron.app" ]; then
  echo ""
  echo "  [5/6] Downloading Electron desktop binary..."
  node node_modules/electron/install.js
else
  echo "  [5/6] Electron desktop binary ready."
fi

# 6. Production build
echo ""
echo "  [6/6] Building production UI bundle..."
npm run build

echo ""
echo "  ============================================="
echo "    All dependencies installed & built!"
echo "    Launching Alloy..."
echo "  ============================================="
echo ""
npm run desktop
