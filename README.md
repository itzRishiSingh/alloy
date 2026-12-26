# Alloy

**Open-source, lightweight, offline, privacy-first file format converter.**

Alloy is a tactile, analog-hardware-inspired desktop converter (Teenage Engineering / Braun aesthetic) built to replace sketchy online converter websites. Drop images, PDFs, audio, or video files and convert them 100% locally — zero uploads, zero watermarks, zero accounts.

---

## Quick Setup (1 Command / 1 Click)

### Windows
Double-click **`setup.bat`** — it automatically:
1. Checks Node.js 18+
2. Installs dependencies & verifies the Electron desktop binary
3. Builds the lightweight production bundle (`dist/`)
4. Checks for local `ffmpeg` & `pdftoppm`
5. Launches **Alloy**

After setup, open Alloy anytime with **`launch-alloy.bat`**.

### macOS / Linux
```bash
chmod +x setup.sh && ./setup.sh
```

---

## Supported Formats

| Category | Formats | Local Engine |
| --- | --- | --- |
| **Images** | `PNG`, `JPG`, `WebP`, `GIF`, `BMP`, `TIFF`, `ICO` | FFmpeg (or pure Canvas in browser preview) |
| **PDF** | `PDF → JPG / PNG` (DPI + page ranges) | `pdftoppm` (Poppler / MiKTeX) |
| **Merge PDF** | Multiple images (`PNG`, `JPG`, `WebP`, etc.) → single `PDF` | `pdf-lib` (pure JS, zero native deps) |
| **Audio** | `MP3`, `WAV`, `FLAC`, `M4A` | FFmpeg |
| **Video** | `MP4`, `MKV`, `MOV`, `WebM` | FFmpeg |
| **MP3 → MP4** | Audio → shareable video (**Black Screen**, custom color, or **Cover Art**) | FFmpeg |

### Optional Local Engines (for full offline power)
- **Windows:** `winget install Gyan.FFmpeg` (audio/video/image conversions) & Poppler or MiKTeX (`pdftoppm` for PDF → image)
- **macOS:** `brew install ffmpeg poppler`
- **Linux (Debian/Ubuntu):** `sudo apt install ffmpeg poppler-utils`

---

## Highlights

- **Warm Analog Hardware UI** — Stone cream chassis (`#ECEAE4`), physical keycap buttons, live interactive **31×7 LED dot-matrix display** (`TEXT` / `WAVE` / `CLOCK` / `SCAN`), recessed LCD engine telemetry strip, console fader sliders, and a **`TX-6` Charcoal** dark edition toggle.
- **4 Focused Modules**
  - `01 / CONVERT` — Batch queue with per-file target routing, live progress/ETA, and context-aware `SPEC_PANEL` inspector
  - `02 / MERGE` — Drag, reorder, and merge images into a single PDF
  - `03 / PRESETS` — One-click patches (*MP3→MP4 Black Screen*, *MP4→MP3 320k*, *Web-Ready WebP*, *PDF→Crisp PNG*, *Lossless FLAC*, *Compact 720p*)
  - `04 / LOG` — Local conversion history with quick open / show-in-folder
- **Safe Output Handling** — Never overwrites existing files; auto-appends ` (1)`, ` (2)`, etc.
- **Keyboard Shortcuts** — `Ctrl+1..4` switch modules · `Ctrl+O` add files · `Ctrl+Enter` convert all.

---

## Lightweight & Old Hardware Mode

Alloy is built to stay fast and responsive even on older PCs:
- No cloud SDKs, telemetry, or heavy runtime databases (~357 kB gzipped frontend bundle).
- The dot-matrix display caps frame rate at ~12 fps, automatically **pauses when hidden/minimized**, and respects **`prefers-reduced-motion`**.
- **Very old GPU / low-RAM PC?** Launch with software rendering:
  ```powershell
  $env:ALLOY_LOW_POWER="1"; .\launch-alloy.bat
  ```

---

## Project Structure

```text
alloy/
├── electron/          # Native PC desktop shell & real local converter engine
│   ├── main.cjs       # Frameless window, IPC handlers, low-power mode
│   ├── preload.cjs    # Secure contextBridge API (window.alloyDesktop)
│   ├── converter.cjs  # FFmpeg, pdftoppm, and pdf-lib conversion pipeline
│   └── utils.cjs      # Binary auto-detection & safe non-overwriting paths
├── src/
│   ├── components/    # TitleBar, Sidebar, DotMatrixDisplay, ConvertView, Inspector, etc.
│   ├── hooks/         # useConversionQueue, useHistory, useTheme
│   ├── lib/           # Unified Electron/Tauri/Browser IPC bridge & Canvas fallback
│   ├── formats.ts     # Complete format registry & smart target suggestions
│   ├── presets.ts     # Curated one-click conversion patches
│   └── types.ts       # Shared TypeScript contracts
├── src-tauri/         # Optional Tauri v2 + Rust backend (for ultra-tiny Rust builds)
├── setup.bat          # One-click Windows setup & launcher
├── setup.sh           # One-click macOS/Linux setup & launcher
└── launch-alloy.bat   # Quick Windows launcher after setup
```

---

## Developer Scripts

```bash
npm run dev          # Vite browser preview (Canvas image conversions)
npm run desktop      # Launch Electron desktop app from dist/
npm run electron:dev # Vite HMR + Electron dev mode
npm run typecheck    # TypeScript check (tsc --noEmit)
npm run build        # Production UI build
```

> **Optional Tauri v2 build:** If you have Rust (`rustup`) installed, `src-tauri/` holds a matching Tauri v2 backend (`npm run tauri build`).

---

## Privacy Guarantee

Alloy makes **zero outbound network requests** during normal operation. Every conversion runs strictly on your own machine.

## License

Released under the [MIT License](./LICENSE).
