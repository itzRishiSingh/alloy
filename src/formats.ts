import type { FormatCategory, FormatDefinition } from './types';

export interface CategoryTheme {
  label: string;
  accent: string;
  textClass: string;
  bgClass: string;
  borderClass: string;
  dotClass: string;
}

export const CATEGORY_COLORS: Record<FormatCategory, CategoryTheme> = {
  image: {
    label: 'Image',
    accent: '#38bdf8',
    textClass: 'text-sky-400',
    bgClass: 'bg-sky-500/10',
    borderClass: 'border-sky-500/25',
    dotClass: 'bg-sky-400',
  },
  pdf: {
    label: 'PDF',
    accent: '#f87171',
    textClass: 'text-rose-400',
    bgClass: 'bg-rose-500/10',
    borderClass: 'border-rose-500/25',
    dotClass: 'bg-rose-400',
  },
  audio: {
    label: 'Audio',
    accent: '#f59e0b',
    textClass: 'text-amber-400',
    bgClass: 'bg-amber-500/10',
    borderClass: 'border-amber-500/25',
    dotClass: 'bg-amber-400',
  },
  video: {
    label: 'Video',
    accent: '#a78bfa',
    textClass: 'text-violet-400',
    bgClass: 'bg-violet-500/10',
    borderClass: 'border-violet-500/25',
    dotClass: 'bg-violet-400',
  },
};

export const CATEGORY_LABELS: Record<FormatCategory, string> = {
  image: 'Images',
  pdf: 'PDF',
  audio: 'Audio',
  video: 'Video',
};

export const FORMAT_CATEGORIES: FormatCategory[] = ['image', 'pdf', 'audio', 'video'];

/** Complete v1 format registry for Alloy */
export const FORMATS: Record<string, FormatDefinition> = {
  // Images
  png: {
    ext: 'png',
    label: 'PNG',
    category: 'image',
    mime: 'image/png',
    description: 'Lossless raster with alpha transparency',
    lossless: true,
  },
  jpg: {
    ext: 'jpg',
    label: 'JPG',
    category: 'image',
    mime: 'image/jpeg',
    description: 'Compact lossy image for photos',
    supportsQuality: true,
  },
  webp: {
    ext: 'webp',
    label: 'WebP',
    category: 'image',
    mime: 'image/webp',
    description: 'Modern web image format with small footprint',
    supportsQuality: true,
  },
  gif: {
    ext: 'gif',
    label: 'GIF',
    category: 'image',
    mime: 'image/gif',
    description: 'Indexed palette & animated graphic format',
  },
  bmp: {
    ext: 'bmp',
    label: 'BMP',
    category: 'image',
    mime: 'image/bmp',
    description: 'Uncompressed bitmap image',
    lossless: true,
  },
  tiff: {
    ext: 'tiff',
    label: 'TIFF',
    category: 'image',
    mime: 'image/tiff',
    description: 'High-fidelity print & archival image',
    lossless: true,
  },
  ico: {
    ext: 'ico',
    label: 'ICO',
    category: 'image',
    mime: 'image/x-icon',
    description: 'Windows application & favicon container',
  },

  // Documents
  pdf: {
    ext: 'pdf',
    label: 'PDF',
    category: 'pdf',
    mime: 'application/pdf',
    description: 'Portable document format',
  },

  // Audio
  mp3: {
    ext: 'mp3',
    label: 'MP3',
    category: 'audio',
    mime: 'audio/mpeg',
    description: 'Universal compressed audio',
    supportsQuality: true,
  },
  wav: {
    ext: 'wav',
    label: 'WAV',
    category: 'audio',
    mime: 'audio/wav',
    description: 'Uncompressed PCM studio audio',
    lossless: true,
  },
  flac: {
    ext: 'flac',
    label: 'FLAC',
    category: 'audio',
    mime: 'audio/flac',
    description: 'Lossless compressed audio archive',
    lossless: true,
  },
  m4a: {
    ext: 'm4a',
    label: 'M4A',
    category: 'audio',
    mime: 'audio/mp4',
    description: 'AAC audio in an MPEG-4 container',
    supportsQuality: true,
  },

  // Video
  mp4: {
    ext: 'mp4',
    label: 'MP4',
    category: 'video',
    mime: 'video/mp4',
    description: 'Universal H.264 / AAC video container',
    supportsQuality: true,
  },
  mkv: {
    ext: 'mkv',
    label: 'MKV',
    category: 'video',
    mime: 'video/x-matroska',
    description: 'Flexible Matroska multimedia container',
    supportsQuality: true,
  },
  mov: {
    ext: 'mov',
    label: 'MOV',
    category: 'video',
    mime: 'video/quicktime',
    description: 'Apple QuickTime video container',
    supportsQuality: true,
  },
  webm: {
    ext: 'webm',
    label: 'WebM',
    category: 'video',
    mime: 'video/webm',
    description: 'Open web video format (VP9 / Opus)',
    supportsQuality: true,
  },
};

export const FORMAT_LIST: FormatDefinition[] = Object.values(FORMATS);

export const SUPPORTED_EXTENSIONS: string[] = [
  ...Object.keys(FORMATS),
  'jpeg',
  'tif',
];

const EXTENSION_ALIASES: Record<string, string> = {
  jpeg: 'jpg',
  jpe: 'jpg',
  tif: 'tiff',
  xicon: 'ico',
};

const TARGET_SUGGESTIONS: Record<string, string[]> = {
  png: ['jpg', 'webp', 'pdf', 'ico', 'bmp', 'tiff', 'gif'],
  jpg: ['png', 'webp', 'pdf', 'bmp', 'tiff', 'ico', 'gif'],
  webp: ['png', 'jpg', 'pdf', 'gif', 'bmp', 'tiff', 'ico'],
  gif: ['png', 'webp', 'jpg', 'pdf', 'bmp', 'tiff'],
  bmp: ['png', 'jpg', 'webp', 'pdf', 'tiff', 'ico'],
  tiff: ['png', 'jpg', 'webp', 'pdf', 'bmp'],
  ico: ['png', 'jpg', 'webp', 'bmp'],

  pdf: ['png', 'jpg'],

  mp3: ['mp4', 'wav', 'flac', 'm4a'],
  wav: ['mp3', 'flac', 'm4a', 'mp4'],
  flac: ['mp3', 'wav', 'm4a', 'mp4'],
  m4a: ['mp3', 'wav', 'flac', 'mp4'],

  mp4: ['mp3', 'webm', 'mkv', 'mov', 'wav', 'm4a'],
  mkv: ['mp4', 'mp3', 'webm', 'mov', 'wav'],
  mov: ['mp4', 'mp3', 'webm', 'mkv', 'wav'],
  webm: ['mp4', 'mp3', 'mkv', 'mov', 'wav'],
};

export const ACCEPT_STRING = [
  ...SUPPORTED_EXTENSIONS.map((ext) => `.${ext}`),
  ...FORMAT_LIST.map((f) => f.mime),
].join(',');

export function normalizeFormat(ext: string): string {
  const cleaned = ext.toLowerCase().replace(/^\./, '').trim();
  return EXTENSION_ALIASES[cleaned] ?? cleaned;
}

export function getFormat(ext: string): FormatDefinition | undefined {
  return FORMATS[normalizeFormat(ext)];
}

export function getFormatCategory(ext: string): FormatCategory | undefined {
  return getFormat(ext)?.category;
}

export function getMimeType(ext: string): string {
  return getFormat(ext)?.mime ?? 'application/octet-stream';
}

export function getCategoryColor(category: FormatCategory): CategoryTheme {
  return CATEGORY_COLORS[category];
}

export function isSupportedExtension(ext: string): boolean {
  return Boolean(getFormat(ext));
}

export function getSuggestedTargets(sourceExt: string): string[] {
  const normalized = normalizeFormat(sourceExt);
  const direct = TARGET_SUGGESTIONS[normalized];
  if (direct) return direct;

  const category = getFormatCategory(normalized);
  if (category === 'image') {
    return ['png', 'jpg', 'webp', 'pdf'].filter((f) => f !== normalized);
  }
  if (category === 'audio') {
    return ['mp3', 'wav', 'flac', 'm4a', 'mp4'].filter((f) => f !== normalized);
  }
  if (category === 'video') {
    return ['mp4', 'mp3', 'webm', 'mkv', 'mov'].filter((f) => f !== normalized);
  }
  if (category === 'pdf') {
    return ['png', 'jpg'];
  }
  return ['png', 'jpg', 'pdf'];
}

export function getDefaultTarget(sourceExt: string): string {
  const targets = getSuggestedTargets(sourceExt);
  return targets[0] ?? 'png';
}

export function getFormatsByCategory(category: FormatCategory): FormatDefinition[] {
  return FORMAT_LIST.filter((f) => f.category === category);
}
