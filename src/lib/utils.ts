const IMAGE_EXTENSIONS = new Set([
  'png',
  'jpg',
  'jpeg',
  'webp',
  'gif',
  'bmp',
  'tiff',
  'tif',
  'ico',
  'avif',
  'svg',
]);

const AUDIO_EXTENSIONS = new Set([
  'mp3',
  'wav',
  'flac',
  'm4a',
  'aac',
  'ogg',
  'opus',
  'wma',
]);

const VIDEO_EXTENSIONS = new Set([
  'mp4',
  'mkv',
  'mov',
  'webm',
  'avi',
  'm4v',
  'wmv',
  'flv',
]);

const PDF_EXTENSIONS = new Set(['pdf']);

/**
 * Format a byte count into a human-readable string (e.g. "2.4 MB").
 */
export function formatBytes(bytes: number, decimals = 1): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const k = 1024;
  const dm = Math.max(0, decimals);
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(
    units.length - 1,
    Math.floor(Math.log(bytes) / Math.log(k))
  );
  const value = bytes / Math.pow(k, i);
  const formatted = i === 0 ? Math.round(value).toString() : value.toFixed(dm);
  return `${formatted.replace(/\.0+$/, '')} ${units[i]}`;
}

/**
 * Extract the lowercase file extension without the leading dot.
 * Returns an empty string if there is no extension.
 */
export function getExtension(filename: string): string {
  const base = filename.split(/[/\\]/).pop() ?? filename;
  const lastDot = base.lastIndexOf('.');
  if (lastDot <= 0 || lastDot === base.length - 1) return '';
  return base.slice(lastDot + 1).toLowerCase();
}

/**
 * Strip the file extension from a filename (preserving any directory prefix).
 */
export function stripExtension(filename: string): string {
  const lastSep = Math.max(filename.lastIndexOf('/'), filename.lastIndexOf('\\'));
  const lastDot = filename.lastIndexOf('.');
  if (lastDot <= lastSep + 1) return filename;
  return filename.slice(0, lastDot);
}

/**
 * Return a unique filename that never collides with `existingNames`.
 * Appends ` (1)`, ` (2)`, etc. before the extension when needed.
 */
export function getUniqueFileName(
  desiredName: string,
  existingNames: Iterable<string>
): string {
  const lowerSet = new Set<string>();
  for (const name of existingNames) {
    lowerSet.add(name.toLowerCase());
  }

  if (!lowerSet.has(desiredName.toLowerCase())) {
    return desiredName;
  }

  const ext = getExtension(desiredName);
  const stem = stripExtension(desiredName);
  const suffix = ext ? `.${ext}` : '';

  let counter = 1;
  while (counter < 10_000) {
    const candidate = `${stem} (${counter})${suffix}`;
    if (!lowerSet.has(candidate.toLowerCase())) {
      return candidate;
    }
    counter += 1;
  }

  return `${stem} (${Date.now()})${suffix}`;
}

/**
 * Generate a unique client-side identifier.
 */
export function generateId(prefix = 'alloy'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

/**
 * Format a duration in seconds into a concise human-readable string.
 */
export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0s';
  const total = Math.round(seconds);
  if (total < 60) return `${total}s`;
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
  }
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

function normalizeExt(filenameOrExt: string): string {
  const trimmed = filenameOrExt.trim().toLowerCase();
  if (!trimmed) return '';
  if (trimmed.includes('.') || trimmed.includes('/') || trimmed.includes('\\')) {
    const stripped = trimmed.startsWith('.') ? trimmed.slice(1) : getExtension(trimmed);
    return stripped || trimmed.replace(/^\./, '');
  }
  return trimmed;
}

export function isImageFile(filenameOrExt: string): boolean {
  return IMAGE_EXTENSIONS.has(normalizeExt(filenameOrExt));
}

export function isAudioFile(filenameOrExt: string): boolean {
  return AUDIO_EXTENSIONS.has(normalizeExt(filenameOrExt));
}

export function isVideoFile(filenameOrExt: string): boolean {
  return VIDEO_EXTENSIONS.has(normalizeExt(filenameOrExt));
}

export function isPdfFile(filenameOrExt: string): boolean {
  return PDF_EXTENSIONS.has(normalizeExt(filenameOrExt));
}

export function isBrowserConvertibleImageTarget(format: string): boolean {
  const ext = normalizeExt(format);
  return ext === 'png' || ext === 'jpg' || ext === 'jpeg' || ext === 'webp' || ext === 'bmp' || ext === 'ico';
}

export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}
