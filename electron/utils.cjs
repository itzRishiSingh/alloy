'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const IMAGE_EXTS = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'tiff', 'tif', 'ico']);
const AUDIO_EXTS = new Set(['mp3', 'wav', 'flac', 'm4a', 'aac', 'ogg', 'opus', 'wma']);
const VIDEO_EXTS = new Set(['mp4', 'mkv', 'mov', 'webm', 'avi', 'wmv', 'm4v', 'flv']);

function getExtension(filePath) {
  if (!filePath || typeof filePath !== 'string') return '';
  const ext = path.extname(filePath).toLowerCase().replace(/^\./, '');
  if (ext === 'jpeg') return 'jpg';
  if (ext === 'tif') return 'tiff';
  return ext;
}

function rawExtension(filePath) {
  if (!filePath || typeof filePath !== 'string') return '';
  return path.extname(filePath).toLowerCase().replace(/^\./, '');
}

function stripExtension(fileName) {
  const base = path.basename(fileName);
  const idx = base.lastIndexOf('.');
  return idx > 0 ? base.slice(0, idx) : base;
}

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function cleanupDir(dirPath) {
  if (!dirPath) return;
  try {
    fs.rmSync(dirPath, { recursive: true, force: true });
  } catch {
    // Best-effort temp cleanup.
  }
}

function uniqueOutputPath(dir, baseName, ext) {
  const cleanExt = String(ext || '').toLowerCase().replace(/^\./, '');
  const cleanBase = String(baseName || 'output').replace(/[<>:"/\\|?*\x00-\x1f]/g, '_');
  const first = path.join(dir, `${cleanBase}.${cleanExt}`);
  if (!fs.existsSync(first)) return first;

  let counter = 1;
  while (counter < 10000) {
    const candidate = path.join(dir, `${cleanBase} (${counter}).${cleanExt}`);
    if (!fs.existsSync(candidate)) return candidate;
    counter += 1;
  }
  return path.join(dir, `${cleanBase}-${Date.now()}.${cleanExt}`);
}

function safeStat(filePath) {
  try {
    const stat = fs.statSync(filePath);
    if (!stat.isFile()) return null;
    return {
      name: path.basename(filePath),
      path: filePath,
      size: stat.size,
    };
  } catch {
    return null;
  }
}

function isImageExt(ext) {
  return IMAGE_EXTS.has(String(ext || '').toLowerCase().replace(/^\./, ''));
}

function isAudioExt(ext) {
  return AUDIO_EXTS.has(String(ext || '').toLowerCase().replace(/^\./, ''));
}

function isVideoExt(ext) {
  return VIDEO_EXTS.has(String(ext || '').toLowerCase().replace(/^\./, ''));
}

function isPdfExt(ext) {
  return String(ext || '').toLowerCase().replace(/^\./, '') === 'pdf';
}

function fileExistsSync(filePath) {
  try {
    return Boolean(filePath) && fs.existsSync(filePath) && fs.statSync(filePath).isFile();
  } catch {
    return false;
  }
}

function findInSubdirs(rootDir, targetFileName, maxDepth = 4) {
  if (!rootDir || !fs.existsSync(rootDir)) return null;
  const targetLower = targetFileName.toLowerCase();

  function walk(currentDir, depth) {
    if (depth > maxDepth) return null;
    let entries;
    try {
      entries = fs.readdirSync(currentDir, { withFileTypes: true });
    } catch {
      return null;
    }

    for (const entry of entries) {
      const fullPath = path.join(currentDir, entry.name);
      if (entry.isFile() && entry.name.toLowerCase() === targetLower) {
        return fullPath;
      }
    }
    for (const entry of entries) {
      if (entry.isDirectory()) {
        const found = walk(path.join(currentDir, entry.name), depth + 1);
        if (found) return found;
      }
    }
    return null;
  }

  return walk(rootDir, 0);
}

function findExecutable(name, extraDirs = []) {
  const isWin = process.platform === 'win32';
  const exeName = isWin && !name.toLowerCase().endsWith('.exe') ? `${name}.exe` : name;

  // 1. Check PATH via system lookup
  try {
    const cmd = isWin ? 'where.exe' : 'which';
    const out = execFileSync(cmd, [isWin ? exeName : name], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      windowsHide: true,
    });
    const firstLine = out
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find((line) => fileExistsSync(line));
    if (firstLine) return firstLine;
  } catch {
    // Not on PATH, fall through to known install locations.
  }

  // 2. Direct candidate paths from PATH env
  const pathDirs = (process.env.PATH || '').split(path.delimiter).filter(Boolean);
  for (const dir of [...pathDirs, ...extraDirs]) {
    const candidate = path.join(dir, exeName);
    if (fileExistsSync(candidate)) return candidate;
  }

  // 3. WinGet / MiKTeX / Poppler common recursive roots on Windows
  if (isWin) {
    const localAppData = process.env.LOCALAPPDATA || '';
    const programFiles = process.env.ProgramFiles || 'C:\\Program Files';
    const programFilesX86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';

    const roots = [];
    if (name.toLowerCase().includes('ffmpeg') || name.toLowerCase().includes('ffprobe')) {
      if (localAppData) {
        roots.push(path.join(localAppData, 'Microsoft', 'WinGet', 'Packages'));
        roots.push(path.join(localAppData, 'Programs'));
      }
      roots.push('C:\\ffmpeg', path.join(programFiles, 'ffmpeg'));
    }
    if (name.toLowerCase().includes('pdftoppm')) {
      roots.push(
        path.join(programFiles, 'MiKTeX'),
        path.join(programFilesX86, 'MiKTeX'),
        'C:\\poppler',
        path.join(programFiles, 'poppler')
      );
      if (localAppData) {
        roots.push(
          path.join(localAppData, 'Programs', 'MiKTeX'),
          path.join(localAppData, 'Microsoft', 'WinGet', 'Packages')
        );
      }
    }

    for (const root of roots) {
      const found = findInSubdirs(root, exeName, 4);
      if (found) return found;
    }
  }

  return null;
}

/**
 * Parse a user-entered PDF page range like "all", "1-3, 5", "2".
 * Returns null to mean "all pages", or a sorted merged array of { from, to }.
 */
function parsePageRanges(rangeStr) {
  const cleaned = String(rangeStr || '').trim().toLowerCase();
  if (!cleaned || cleaned === 'all' || cleaned === '*') return null;

  const ranges = [];
  const parts = cleaned.split(/[,\s]+/).filter(Boolean);
  for (const part of parts) {
    const match = part.match(/^(\d+)(?:-(\d+))?$/);
    if (!match) continue;
    const a = parseInt(match[1], 10);
    const b = match[2] ? parseInt(match[2], 10) : a;
    if (!Number.isFinite(a) || a < 1) continue;
    const from = Math.min(a, Math.max(1, b));
    const to = Math.max(a, Math.max(1, b));
    ranges.push({ from, to });
  }

  if (ranges.length === 0) return null;
  ranges.sort((x, y) => x.from - y.from || x.to - y.to);

  // Merge overlapping/adjacent ranges
  const merged = [ranges[0]];
  for (let i = 1; i < ranges.length; i += 1) {
    const prev = merged[merged.length - 1];
    const curr = ranges[i];
    if (curr.from <= prev.to + 1) {
      prev.to = Math.max(prev.to, curr.to);
    } else {
      merged.push(curr);
    }
  }
  return merged;
}

function resolutionToSize(resolution, fallback = '1920x1080') {
  const res = String(resolution || '').toLowerCase();
  if (res === '2160p' || res === '4k') return '3840x2160';
  if (res === '1440p' || res === '2k') return '2560x1440';
  if (res === '1080p') return '1920x1080';
  if (res === '720p') return '1280x720';
  if (res === '480p') return '854x480';
  return fallback;
}

function resolutionToScaleFilter(resolution) {
  const res = String(resolution || '').toLowerCase();
  if (!res || res === 'original') return null;
  if (res === '2160p' || res === '4k') return "scale='min(3840,iw)':-2";
  if (res === '1440p' || res === '2k') return "scale='min(2560,iw)':-2";
  if (res === '1080p') return "scale='min(1920,iw)':-2";
  if (res === '720p') return "scale='min(1280,iw)':-2";
  if (res === '480p') return "scale='min(854,iw)':-2";
  return null;
}

function qualityToJpegQ(quality) {
  const q = Math.max(10, Math.min(100, Number(quality) || 90));
  // FFmpeg JPEG -q:v scale: 2 (best) to 31 (lowest)
  return Math.round(31 - ((q - 10) / 90) * 29);
}

function hexToFfmpegColor(hex) {
  const clean = String(hex || '#000000').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(clean)) {
    return `0x${clean.slice(1)}`;
  }
  if (/^#[0-9a-fA-F]{3}$/.test(clean)) {
    const [, r, g, b] = clean;
    return `0x${r}${r}${g}${g}${b}${b}`;
  }
  if (/^[a-zA-Z]+$/.test(clean)) {
    return clean.toLowerCase();
  }
  return '0x000000';
}

module.exports = {
  getExtension,
  rawExtension,
  stripExtension,
  ensureDir,
  cleanupDir,
  uniqueOutputPath,
  safeStat,
  isImageExt,
  isAudioExt,
  isVideoExt,
  isPdfExt,
  findExecutable,
  parsePageRanges,
  resolutionToSize,
  resolutionToScaleFilter,
  qualityToJpegQ,
  hexToFfmpegColor,
};
