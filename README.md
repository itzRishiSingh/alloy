<div align="center">

<img src="./assets/banner.svg" alt="Alloy — Offline File Converter" width="100%" />

<br />

[![License: MIT](https://img.shields.io/badge/License-MIT-F2541B?style=flat-square&labelColor=1B1E1A)](./LICENSE)
[![100% Offline](https://img.shields.io/badge/Privacy-100%25%20Offline-2E9B52?style=flat-square&labelColor=1B1E1A)](#why-alloy)
[![Platform](https://img.shields.io/badge/Platform-Windows%20%7C%20macOS%20%7C%20Linux-B7D3A8?style=flat-square&labelColor=1B1E1A)](#one-click-setup)
[![Zero Uploads](https://img.shields.io/badge/Cloud%20Uploads-ZERO-ECEAE4?style=flat-square&labelColor=1B1E1A)](#why-alloy)
[![Built With](https://img.shields.io/badge/Engine-FFmpeg%20%2B%20Poppler%20%2B%20pdf--lib-F2541B?style=flat-square&labelColor=1B1E1A)](#supported-formats)

**Stop uploading your private files to sketchy ad-filled converter websites.**  
Alloy is a tactile, analog-hardware-inspired desktop converter that runs **100% locally on your PC** — fast, lightweight, and free forever.

[One-Click Setup](#one-click-setup) · [Supported Formats](#supported-formats) · [Features](#features) · [Old Hardware Mode](#runs-on-older-hardware)

</div>

---

## Why Alloy?

| | Random Online Converters | **Alloy** |
| :--- | :---: | :---: |
| **Privacy** | Uploads your files to unknown servers | **100% local & offline** |
| **Ads & Popups** | Everywhere | **Zero** |
| **File Size Limits** | Capped / paywalled | **Unlimited** |
| **Watermarks** | Often added on free tier | **Never** |
| **Speed** | Slow upload → queue → download | **Instant local conversion** |
| **Look & Feel** | Cluttered web forms | **Tactile TE / Braun hardware studio** |

---

## One-Click Setup

No manual hunting for dependencies. The setup script automatically installs **Node.js**, **FFmpeg**, **Poppler (`pdftoppm`)**, all project packages, and the desktop runtime — builds the app, and launches it.

### Windows
```bat
:: Just clone and double-click setup.bat
setup.bat
```
After setup, launch Alloy anytime with **`launch-alloy.bat`**.

### macOS / Linux
```bash
chmod +x setup.sh && ./setup.sh
```

> **Tip:** Already have Node.js, FFmpeg, or Poppler installed? Setup detects them automatically and skips reinstalling.

---

## Supported Formats

| Category | Formats | Local Engine |
| :--- | :--- | :--- |
| **Audio ↔ Video** | `MP4` ↔ `MP3` *(incl. **Black Screen** & **Cover Art** mode)* | FFmpeg |
| **Video** | `MP4`, `MKV`, `MOV`, `WebM` (CRF + resolution tuning) | FFmpeg |
| **Audio** | `MP3`, `WAV`, `FLAC`, `M4A` (bitrate tuning) | FFmpeg |
| **Images** | `PNG`, `JPG`, `WebP`, `GIF`, `BMP`, `TIFF`, `ICO` (quality + resize) | FFmpeg *(Canvas fallback in browser)* |
| **PDF → Images** | `PDF` → `JPG` / `PNG` (custom DPI + page ranges) | `pdftoppm` (Poppler) |
| **Images → PDF** | Merge & reorder multiple images into a single `PDF` | `pdf-lib` (pure JS) |

---

## Features

- **Warm Analog Hardware UI** — Stone cream chassis (`#ECEAE4`), physical keycap buttons that physically press down, notched mixing-console fader sliders, recessed OLED engine strip, and a **`TX-6` Charcoal** dark edition toggle.
- **Interactive 31×7 LED Dot-Matrix Display** — Click it to cycle between **`TEXT`** (`ALLOY AL-01 RDY`), live **`WAVE`** spectrum (auto-activates while converting!), **`CLOCK`**, and **`SCAN`** mode.
- **4 Focused Modules**
  - `01 / CONVERT` — Batch queue with per-file target routing, live progress/ETA, and context-aware `SPEC_PANEL` inspector.
  - `02 / MERGE` — Drag, reorder, and stitch multiple images into a single clean PDF.
  - `03 / PRESETS` — One-click patches (*MP3→MP4 Black Screen*, *MP4→MP3 320k*, *Web-Ready WebP*, *PDF→Crisp PNG 300 DPI*, *Lossless FLAC*, *Compact 720p H.264*).
  - `04 / LOG` — Local conversion history with instant *Open* and *Show in Folder*.
- **Safe Output Handling** — Never overwrites existing files; automatically appends ` (1)`, ` (2)`, etc.
- **Keyboard First** — `Ctrl+1..4` switch modules · `Ctrl+O` add files · `Ctrl+Enter` convert all.

---

## Runs on Older Hardware

Alloy is built to stay lean and snappy even on aging laptops and low-RAM PCs:
- Tiny production bundle (~110 kB gzipped JS) with zero cloud SDKs, trackers, or background daemons.
- Dot-matrix animation is capped at ~12 fps, **auto-pauses when minimized or hidden**, and respects **`prefers-reduced-motion`**.
- **Very old GPU?** Launch in software-rendering mode:
  ```powershell
  $env:ALLOY_LOW_POWER="1"; .\launch-alloy.bat
  ```

---

## Project Structure

```text
alloy/
├── assets/            # Vector banner & branding assets
├── electron/          # Frameless desktop shell & local FFmpeg/pdftoppm/pdf-lib engine
├── src/
│   ├── components/    # TitleBar, Sidebar, DotMatrixDisplay, ConvertView, Inspector, etc.
│   ├── hooks/         # Queue, history, and hardware theme hooks
│   ├── lib/           # Electron / Tauri / Browser bridge + offline Canvas fallback
│   ├── formats.ts     # Format matrix & smart target suggestions
│   └── presets.ts     # Curated one-click conversion patches
├── src-tauri/         # Optional Tauri v2 + Rust backend for native Rust builds
├── setup.bat          # Full one-click Windows installer
├── setup.sh           # Full one-click macOS / Linux installer
└── launch-alloy.bat   # Instant Windows launcher
```

---

## Developer Scripts

```bash
npm run dev          # Vite browser preview (offline Canvas image conversions)
npm run desktop      # Launch Electron desktop app from dist/
npm run electron:dev # Vite HMR + Electron dev mode
npm run typecheck    # TypeScript check (tsc --noEmit)
npm run build        # Production UI build
```

> **Optional Tauri v2 build:** If you have Rust (`rustup`) installed, `src-tauri/` provides a matching Tauri v2 backend (`npm run tauri build`).

---

## Contributing

PRs, format requests, and UI tweaks are always welcome!
1. Fork the repo
2. Create a feature branch (`git checkout -b feat/awesome-feature`)
3. Commit your changes and open a Pull Request

---

<div align="center">

If Alloy saved you from uploading a private file to an ad-filled website, **give it a ⭐ on GitHub**!

Released under the [MIT License](./LICENSE).

</div>
