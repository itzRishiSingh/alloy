import type { PresetDefinition } from './types';

export const ALLOY_PRESETS: PresetDefinition[] = [
  {
    id: 'mp3-to-mp4-black',
    name: 'MP3 → MP4 (Black Screen)',
    description:
      'Wrap audio tracks in a clean 1080p H.264 MP4 container ready for YouTube or social upload.',
    badge: 'Popular',
    category: 'audio',
    targetFormat: 'mp4',
    sourceHint: 'MP3 / WAV / FLAC',
    tuning: {
      mp3ToMp4Mode: 'black',
      backgroundColor: '#000000',
      videoResolution: '1080p',
      audioBitrate: '192k',
      videoCrf: 23,
    },
  },
  {
    id: 'mp4-to-mp3-320k',
    name: 'MP4 → MP3 (320k Studio)',
    description:
      'Extract high-bitrate stereo audio from any video file at maximum MP3 fidelity.',
    badge: '320 kbps',
    category: 'video',
    targetFormat: 'mp3',
    sourceHint: 'MP4 / MKV / MOV',
    tuning: {
      audioBitrate: '320k',
    },
  },
  {
    id: 'web-ready-webp',
    name: 'Web-Ready WebP (85%)',
    description:
      'Compress PNG and JPG assets to crisp modern WebP with a 1920px max width cap.',
    badge: 'Web',
    category: 'image',
    targetFormat: 'webp',
    sourceHint: 'PNG / JPG / TIFF',
    tuning: {
      imageQuality: 85,
      maxWidth: 1920,
    },
  },
  {
    id: 'pdf-to-crisp-png',
    name: 'PDF → Crisp PNG (300 DPI)',
    description:
      'Rasterize every page of a PDF document into sharp print-grade lossless PNGs.',
    badge: '300 DPI',
    category: 'pdf',
    targetFormat: 'png',
    sourceHint: 'PDF Documents',
    tuning: {
      pdfDpi: 300,
      pdfPageRange: 'all',
    },
  },
  {
    id: 'lossless-flac-extract',
    name: 'Lossless FLAC Extract',
    description:
      'Archive audio streams or convert uncompressed WAV masters to compact lossless FLAC.',
    badge: 'Lossless',
    category: 'audio',
    targetFormat: 'flac',
    sourceHint: 'WAV / MP4 / MKV',
    tuning: {
      audioBitrate: '320k',
    },
  },
  {
    id: 'compact-video-720p',
    name: 'Compact Video (720p H.264)',
    description:
      'Shrink large recordings into fast-sharing 720p MP4 files with balanced CRF 26 encoding.',
    badge: 'Compact',
    category: 'video',
    targetFormat: 'mp4',
    sourceHint: 'MOV / MKV / WebM',
    tuning: {
      videoResolution: '720p',
      videoCrf: 26,
      audioBitrate: '128k',
    },
  },
];
