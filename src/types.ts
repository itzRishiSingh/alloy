export type FormatCategory = 'image' | 'audio' | 'video' | 'pdf';

export type QueueStatus =
  | 'idle'
  | 'queued'
  | 'converting'
  | 'done'
  | 'error'
  | 'cancelled';

export type Mp3ToMp4Mode = 'black' | 'cover';

export type ThemeMode = 'dark' | 'light';

export type OutputMode = 'same' | 'custom';

export interface FormatDefinition {
  ext: string;
  label: string;
  category: FormatCategory;
  mime: string;
  description: string;
  supportsQuality?: boolean;
  lossless?: boolean;
}

export interface TuningOptions {
  imageQuality: number;
  maxWidth?: number;
  audioBitrate: string;
  videoCrf: number;
  videoResolution: string;
  mp3ToMp4Mode: Mp3ToMp4Mode;
  coverArtPath?: string;
  backgroundColor: string;
  pdfDpi: number;
  pdfPageRange: string;
  mergeToPdf: boolean;
}

export const DEFAULT_TUNING_OPTIONS: TuningOptions = {
  imageQuality: 90,
  maxWidth: undefined,
  audioBitrate: '192k',
  videoCrf: 23,
  videoResolution: 'original',
  mp3ToMp4Mode: 'black',
  coverArtPath: undefined,
  backgroundColor: '#000000',
  pdfDpi: 200,
  pdfPageRange: 'all',
  mergeToPdf: false,
};

export interface FileItem {
  id: string;
  name: string;
  path?: string;
  file?: File;
  size: number;
  sourceFormat: string;
  targetFormat: string;
  category: FormatCategory;
  status: QueueStatus;
  progress: number;
  stage?: string;
  etaSeconds?: number;
  outputPath?: string;
  outputUrl?: string;
  outputName?: string;
  outputSize?: number;
  thumbnailUrl?: string;
  error?: string;
  notice?: string;
}

export interface ConvertRequest {
  id: string;
  inputPath: string;
  targetFormat: string;
  outputDir?: string;
  options: TuningOptions;
}

export interface ConvertResult {
  id: string;
  success: boolean;
  outputPath?: string;
  outputPaths?: string[];
  outputSize?: number;
  durationMs?: number;
  error?: string;
  message?: string;
  /** Browser-preview download metadata */
  blobUrl?: string;
  outputName?: string;
}

export interface EnvironmentStatus {
  isTauri: boolean;
  isElectron?: boolean;
  ffmpegFound: boolean;
  ffmpegPath: string | null;
  ffmpegVersion: string | null;
  pdfEngineFound: boolean;
  pdfEnginePath?: string | null;
}

export interface ProgressEvent {
  id: string;
  progress: number;
  stage: string;
  etaSeconds?: number;
}

export interface HistoryEntry {
  id: string;
  inputName: string;
  outputName: string;
  sourceFormat: string;
  targetFormat: string;
  outputPath?: string;
  outputPaths?: string[];
  outputSize?: number;
  createdAt: number;
  status: 'done' | 'error';
  error?: string;
}

export interface PresetDefinition {
  id: string;
  name: string;
  description: string;
  badge: string;
  category: FormatCategory;
  targetFormat: string;
  sourceHint: string;
  tuning: Partial<TuningOptions>;
}

export type AppView = 'convert' | 'merge' | 'presets' | 'history';
