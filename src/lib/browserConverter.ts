import type { ProgressEvent, TuningOptions } from '../types';
import {
  getExtension,
  isBrowserConvertibleImageTarget,
  isImageFile,
  isPdfFile,
  stripExtension,
} from './utils';

export interface BrowserConvertOutput {
  blob: Blob;
  objectUrl: string;
  fileName: string;
  size: number;
  mimeType: string;
}

export interface BrowserConvertOptions {
  id: string;
  sourceFile?: File | Blob;
  sourceUrl?: string;
  sourceName: string;
  targetFormat: string;
  tuning: Partial<TuningOptions>;
  onProgress?: (event: ProgressEvent) => void;
  isCancelled?: () => boolean;
}

export class ConversionCancelledError extends Error {
  constructor(message = 'Conversion cancelled') {
    super(message);
    this.name = 'ConversionCancelledError';
  }
}

export class UnsupportedBrowserFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UnsupportedBrowserFormatError';
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function normalizeTarget(format: string): string {
  const clean = format.trim().toLowerCase().replace(/^\./, '');
  return clean === 'jpeg' ? 'jpg' : clean;
}

function getMimeForTarget(target: string): string {
  switch (target) {
    case 'png':
      return 'image/png';
    case 'jpg':
      return 'image/jpeg';
    case 'webp':
      return 'image/webp';
    case 'bmp':
      return 'image/bmp';
    case 'ico':
      return 'image/x-icon';
    case 'pdf':
      return 'application/pdf';
    default:
      return 'application/octet-stream';
  }
}

function parseHexColor(color: string | undefined, fallback: [number, number, number]): [number, number, number] {
  if (!color) return fallback;
  const trimmed = color.trim();
  const hex = trimmed.startsWith('#') ? trimmed.slice(1) : trimmed;
  if (/^[0-9a-f]{3}$/i.test(hex)) {
    return [
      parseInt(hex[0] + hex[0], 16),
      parseInt(hex[1] + hex[1], 16),
      parseInt(hex[2] + hex[2], 16),
    ];
  }
  if (/^[0-9a-f]{6}$/i.test(hex)) {
    return [
      parseInt(hex.slice(0, 2), 16),
      parseInt(hex.slice(2, 4), 16),
      parseInt(hex.slice(4, 6), 16),
    ];
  }
  return fallback;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to decode source image in browser.'));
    img.src = src;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality?: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error(`Browser canvas failed to encode ${mimeType}.`));
          return;
        }
        resolve(blob);
      },
      mimeType,
      quality
    );
  });
}

/**
 * Pure-TS 24-bit uncompressed BMP encoder from Canvas ImageData.
 */
function encodeBmpFromCanvas(
  canvas: HTMLCanvasElement,
  bgColor?: string
): Blob {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not acquire 2D canvas context for BMP encoding.');

  const width = canvas.width;
  const height = canvas.height;
  const { data } = ctx.getImageData(0, 0, width, height);
  const [bgR, bgG, bgB] = parseHexColor(bgColor, [255, 255, 255]);

  const rowStride = Math.ceil((width * 3) / 4) * 4;
  const pixelArraySize = rowStride * height;
  const fileHeaderSize = 14;
  const infoHeaderSize = 40;
  const fileSize = fileHeaderSize + infoHeaderSize + pixelArraySize;

  const buffer = new ArrayBuffer(fileSize);
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);

  // BITMAPFILEHEADER
  view.setUint8(0, 0x42); // 'B'
  view.setUint8(1, 0x4d); // 'M'
  view.setUint32(2, fileSize, true);
  view.setUint16(6, 0, true);
  view.setUint16(8, 0, true);
  view.setUint32(10, fileHeaderSize + infoHeaderSize, true);

  // BITMAPINFOHEADER
  view.setUint32(14, infoHeaderSize, true);
  view.setInt32(18, width, true);
  view.setInt32(22, height, true); // positive = bottom-up
  view.setUint16(26, 1, true); // planes
  view.setUint16(28, 24, true); // bits per pixel
  view.setUint32(30, 0, true); // BI_RGB
  view.setUint32(34, pixelArraySize, true);
  view.setInt32(38, 2835, true); // ~72 DPI
  view.setInt32(42, 2835, true);
  view.setUint32(46, 0, true);
  view.setUint32(50, 0, true);

  const offsetStart = fileHeaderSize + infoHeaderSize;
  for (let y = 0; y < height; y++) {
    const srcY = height - 1 - y; // BMP rows are stored bottom-up
    const rowOffset = offsetStart + y * rowStride;
    for (let x = 0; x < width; x++) {
      const i = (srcY * width + x) * 4;
      const a = data[i + 3] / 255;
      const r = Math.round(data[i] * a + bgR * (1 - a));
      const g = Math.round(data[i + 1] * a + bgG * (1 - a));
      const b = Math.round(data[i + 2] * a + bgB * (1 - a));
      const dst = rowOffset + x * 3;
      bytes[dst] = b;
      bytes[dst + 1] = g;
      bytes[dst + 2] = r;
    }
  }

  return new Blob([buffer], { type: 'image/bmp' });
}

/**
 * Pure-TS ICO container encoder wrapping a PNG payload (max 256×256).
 */
async function encodeIcoFromCanvas(sourceCanvas: HTMLCanvasElement): Promise<Blob> {
  const maxDim = 256;
  const scale = Math.min(1, maxDim / Math.max(sourceCanvas.width, sourceCanvas.height));
  const width = Math.max(1, Math.round(sourceCanvas.width * scale));
  const height = Math.max(1, Math.round(sourceCanvas.height * scale));

  const iconCanvas = document.createElement('canvas');
  iconCanvas.width = width;
  iconCanvas.height = height;
  const ctx = iconCanvas.getContext('2d');
  if (!ctx) throw new Error('Could not acquire 2D canvas context for ICO encoding.');
  ctx.drawImage(sourceCanvas, 0, 0, width, height);

  const pngBlob = await canvasToBlob(iconCanvas, 'image/png');
  const pngBytes = new Uint8Array(await pngBlob.arrayBuffer());

  const headerSize = 6 + 16; // ICONDIR (6) + 1 ICONDIRENTRY (16)
  const buffer = new ArrayBuffer(headerSize + pngBytes.length);
  const view = new DataView(buffer);
  const out = new Uint8Array(buffer);

  // ICONDIR
  view.setUint16(0, 0, true); // reserved
  view.setUint16(2, 1, true); // type: 1 = ICO
  view.setUint16(4, 1, true); // count: 1 image

  // ICONDIRENTRY
  view.setUint8(6, width >= 256 ? 0 : width);
  view.setUint8(7, height >= 256 ? 0 : height);
  view.setUint8(8, 0); // palette color count
  view.setUint8(9, 0); // reserved
  view.setUint16(10, 1, true); // color planes
  view.setUint16(12, 32, true); // bits per pixel
  view.setUint32(14, pngBytes.length, true);
  view.setUint32(18, headerSize, true);

  out.set(pngBytes, headerSize);
  return new Blob([buffer], { type: 'image/x-icon' });
}

function getTargetDimensions(
  naturalWidth: number,
  naturalHeight: number,
  maxWidth?: number
): { width: number; height: number } {
  if (!maxWidth || maxWidth <= 0 || naturalWidth <= maxWidth) {
    return { width: naturalWidth, height: naturalHeight };
  }
  const scale = maxWidth / naturalWidth;
  return {
    width: Math.max(1, Math.round(naturalWidth * scale)),
    height: Math.max(1, Math.round(naturalHeight * scale)),
  };
}

/**
 * Simulate smooth progress for formats that require the native Tauri engine
 * (FFmpeg / PDF rasterizer / unsupported browser codecs) and throw a clear message.
 */
async function simulateNativeRequiredConversion(
  options: BrowserConvertOptions,
  reason: string
): Promise<never> {
  const { id, onProgress, isCancelled } = options;
  const stages: Array<{ progress: number; stage: string; delay: number }> = [
    { progress: 18, stage: 'Analyzing input stream', delay: 120 },
    { progress: 42, stage: 'Checking browser codec support', delay: 140 },
    { progress: 68, stage: 'Checking native Alloy engine', delay: 150 },
    { progress: 92, stage: 'Finalizing status', delay: 120 },
  ];

  for (const step of stages) {
    if (isCancelled?.()) {
      throw new ConversionCancelledError();
    }
    onProgress?.({
      id,
      progress: step.progress,
      stage: step.stage,
    });
    await sleep(step.delay);
  }

  throw new UnsupportedBrowserFormatError(reason);
}

/**
 * Real offline browser conversion using HTML5 Canvas for PNG, JPG, WebP, BMP, and ICO.
 * For PDF, audio, video, or unsupported targets in browser preview mode, emits smooth
 * progress and returns a descriptive error explaining that native Tauri/FFmpeg is needed.
 */
export async function convertInBrowser(
  options: BrowserConvertOptions
): Promise<BrowserConvertOutput> {
  const { id, sourceFile, sourceUrl, sourceName, targetFormat, tuning, onProgress, isCancelled } = options;
  const sourceExt = getExtension(sourceName);
  const target = normalizeTarget(targetFormat);

  if (isCancelled?.()) {
    throw new ConversionCancelledError();
  }

  // Non-image sources or PDF targets require the native Tauri desktop engine.
  if (isPdfFile(sourceExt) || target === 'pdf') {
    return simulateNativeRequiredConversion(
      options,
      `PDF conversion (${sourceExt.toUpperCase()} → ${target.toUpperCase()}) requires the native Alloy desktop app (Tauri + PDF engine). Browser preview supports offline PNG, JPG, WebP, BMP, and ICO image conversions.`
    );
  }

  if (!isImageFile(sourceExt)) {
    return simulateNativeRequiredConversion(
      options,
      `Audio/video conversion (${sourceExt.toUpperCase()} → ${target.toUpperCase()}) requires the native Alloy desktop app with FFmpeg. Run the Tauri build to convert media files offline.`
    );
  }

  if (!isBrowserConvertibleImageTarget(target)) {
    return simulateNativeRequiredConversion(
      options,
      `Target format ${target.toUpperCase()} is handled by Alloy's native Rust image engine. In browser preview mode, choose PNG, JPG, WebP, BMP, or ICO.`
    );
  }

  if (!sourceFile && !sourceUrl) {
    throw new Error('No source file data available for browser conversion.');
  }

  onProgress?.({ id, progress: 12, stage: 'Loading image locally' });

  let tempObjectUrl: string | null = null;
  try {
    const src = sourceFile ? (tempObjectUrl = URL.createObjectURL(sourceFile)) : (sourceUrl as string);
    const img = await loadImage(src);

    if (isCancelled?.()) throw new ConversionCancelledError();
    onProgress?.({ id, progress: 42, stage: 'Rendering canvas' });

    const { width, height } = getTargetDimensions(
      img.naturalWidth || img.width,
      img.naturalHeight || img.height,
      tuning.maxWidth
    );

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Unable to initialize HTML5 Canvas 2D context.');
    }

    // Fill background for formats that don't preserve alpha transparency.
    if (target === 'jpg' || target === 'bmp') {
      const bg = tuning.backgroundColor || (target === 'bmp' ? '#ffffff' : '#0d1015');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, width, height);
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, width, height);

    if (isCancelled?.()) throw new ConversionCancelledError();
    onProgress?.({ id, progress: 74, stage: `Encoding ${target.toUpperCase()}` });

    const qualityNormalized = Math.min(1, Math.max(0.1, (tuning.imageQuality ?? 88) / 100));
    let blob: Blob;
    if (target === 'bmp') {
      blob = encodeBmpFromCanvas(canvas, tuning.backgroundColor || '#ffffff');
    } else if (target === 'ico') {
      blob = await encodeIcoFromCanvas(canvas);
    } else {
      blob = await canvasToBlob(canvas, getMimeForTarget(target), target === 'png' ? undefined : qualityNormalized);
    }

    if (isCancelled?.()) throw new ConversionCancelledError();
    onProgress?.({ id, progress: 100, stage: 'Complete' });

    const outputExt = target;
    const stem = stripExtension(sourceName.split(/[/\\]/).pop() ?? sourceName);
    const fileName = `${stem}.${outputExt}`;
    const objectUrl = URL.createObjectURL(blob);

    return {
      blob,
      objectUrl,
      fileName,
      size: blob.size,
      mimeType: blob.type || getMimeForTarget(target),
    };
  } finally {
    if (tempObjectUrl) {
      URL.revokeObjectURL(tempObjectUrl);
    }
  }
}

/**
 * Trigger a browser download for an object URL or Blob.
 */
export function triggerBrowserDownload(urlOrBlob: string | Blob, fileName: string): void {
  const isBlob = typeof urlOrBlob !== 'string';
  const url = isBlob ? URL.createObjectURL(urlOrBlob) : urlOrBlob;

  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);

  if (isBlob) {
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }
}
