import type {
  ConvertRequest,
  ConvertResult,
  EnvironmentStatus,
  ProgressEvent,
} from '../types';
import {
  ConversionCancelledError,
  convertInBrowser,
  triggerBrowserDownload,
} from './browserConverter';

export { triggerBrowserDownload };

export const PROGRESS_EVENT_NAME = 'alloy://progress';

export type RuntimeName = 'electron' | 'tauri' | 'browser';

export interface FileFilter {
  name: string;
  extensions: string[];
}

export interface PickFilesOptions {
  filters?: FileFilter[];
  multi?: boolean;
}

export interface NativeFileInfo {
  name: string;
  path: string;
  size: number;
}

export interface MergeImagesToPdfParams {
  imagePaths: string[];
  outputDir?: string;
  quality: number;
  outputName?: string;
}

export interface AlloyDesktopAPI {
  isElectron: boolean;
  checkEnvironment(): Promise<{
    isTauri: false;
    isElectron: true;
    ffmpegFound: boolean;
    ffmpegPath: string | null;
    ffmpegVersion: string | null;
    pdfEngineFound: boolean;
    pdfEnginePath: string | null;
  }>;
  convertFile(request: ConvertRequest): Promise<ConvertResult>;
  mergeImagesToPdf(args: MergeImagesToPdfParams): Promise<ConvertResult>;
  revealInFolder(filePath: string): Promise<void>;
  openFile(filePath: string): Promise<void>;
  cancelConversion(id: string): Promise<void>;
  pickFiles(options?: PickFilesOptions): Promise<string[]>;
  pickFolder(): Promise<string | null>;
  pickCoverArt(): Promise<string | null>;
  getFileInfo(filePath: string): Promise<NativeFileInfo | null>;
  getPathForFile(file: File): string;
  onProgress(cb: (event: ProgressEvent) => void): () => void;
  windowMinimize(): void;
  windowMaximize(): Promise<boolean>;
  windowClose(): void;
  windowIsMaximized(): Promise<boolean>;
  onWindowMaximizedChange(cb: (isMax: boolean) => void): () => void;
}

declare global {
  interface Window {
    alloyDesktop?: AlloyDesktopAPI;
  }
}

type ProgressListener = (event: ProgressEvent) => void;

const browserListeners = new Set<ProgressListener>();
const cancelledBrowserIds = new Set<string>();

function emitBrowserProgress(event: ProgressEvent): void {
  for (const listener of browserListeners) {
    try {
      listener(event);
    } catch {
      // Never let a UI subscriber error break the conversion loop.
    }
  }
}

function getElectronAPI(): AlloyDesktopAPI | null {
  if (typeof window === 'undefined') return null;
  const api = window.alloyDesktop;
  return api && api.isElectron ? api : null;
}

/**
 * Detect whether Alloy is running inside the native Electron desktop shell.
 */
export function isElectronRuntime(): boolean {
  return Boolean(getElectronAPI());
}

/**
 * Detect whether Alloy is running inside the native Tauri v2 webview runtime.
 */
export function isTauriRuntime(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as unknown as Record<string, unknown>;
  return Boolean(w.__TAURI_INTERNALS__ || w.__TAURI__);
}

/**
 * Return the active Alloy runtime name.
 */
export function getRuntimeName(): RuntimeName {
  if (isElectronRuntime()) return 'electron';
  if (isTauriRuntime()) return 'tauri';
  return 'browser';
}

/**
 * Dynamically invoke a Tauri command only when running in the Tauri runtime.
 */
async function tauriInvoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<T>(cmd, args);
}

/**
 * Inspect the local runtime environment for FFmpeg and PDF rasterizer availability.
 * Routes to Electron preload -> Tauri `check_environment` -> browser defaults.
 */
export async function checkEnvironment(): Promise<EnvironmentStatus> {
  const electron = getElectronAPI();
  if (electron) {
    try {
      const status = await electron.checkEnvironment();
      return {
        ...status,
        isTauri: false,
        isElectron: true,
      };
    } catch (err) {
      console.warn('[alloy] electron checkEnvironment failed:', err);
      return {
        isTauri: false,
        isElectron: true,
        ffmpegFound: false,
        ffmpegPath: null,
        ffmpegVersion: null,
        pdfEngineFound: false,
        pdfEnginePath: null,
      };
    }
  }

  if (isTauriRuntime()) {
    try {
      const status = await tauriInvoke<EnvironmentStatus>('check_environment');
      return { ...status, isTauri: true, isElectron: false };
    } catch (err) {
      console.warn('[alloy] tauri check_environment failed:', err);
      return {
        isTauri: true,
        isElectron: false,
        ffmpegFound: false,
        ffmpegPath: null,
        ffmpegVersion: null,
        pdfEngineFound: false,
        pdfEnginePath: null,
      };
    }
  }

  return {
    isTauri: false,
    isElectron: false,
    ffmpegFound: false,
    ffmpegPath: null,
    ffmpegVersion: null,
    pdfEngineFound: false,
    pdfEnginePath: null,
  };
}

export interface BrowserConvertExtras {
  /** Original File/Blob for offline browser Canvas conversion. */
  file?: File | Blob;
  /** Optional object URL fallback when File is unavailable. */
  sourceUrl?: string;
  /** Optional direct progress hook in addition to `onProgress`. */
  onProgress?: ProgressListener;
}

/**
 * Convert a single file via Electron desktop, Tauri Rust backend, or offline browser Canvas.
 */
export async function convertFile(
  request: ConvertRequest,
  extras?: BrowserConvertExtras
): Promise<ConvertResult> {
  const electron = getElectronAPI();
  if (electron) {
    return electron.convertFile(request);
  }

  if (isTauriRuntime()) {
    return tauriInvoke<ConvertResult>('convert_file', { request });
  }

  cancelledBrowserIds.delete(request.id);
  const startedAt = performance.now();

  const forwardProgress: ProgressListener = (event) => {
    emitBrowserProgress(event);
    extras?.onProgress?.(event);
  };

  try {
    const output = await convertInBrowser({
      id: request.id,
      sourceFile: extras?.file,
      sourceUrl: extras?.sourceUrl ?? (request.inputPath.startsWith('blob:') ? request.inputPath : undefined),
      sourceName: request.inputPath,
      targetFormat: request.targetFormat,
      tuning: request.options,
      onProgress: forwardProgress,
      isCancelled: () => cancelledBrowserIds.has(request.id),
    });

    return {
      id: request.id,
      success: true,
      outputPath: output.objectUrl,
      outputPaths: [output.objectUrl],
      outputSize: output.size,
      durationMs: Math.round(performance.now() - startedAt),
      blobUrl: output.objectUrl,
      outputName: output.fileName,
      message: `Converted offline in browser (${output.fileName})`,
    };
  } catch (err) {
    const isCancelled = err instanceof ConversionCancelledError;
    const message = err instanceof Error ? err.message : String(err);
    return {
      id: request.id,
      success: false,
      outputPaths: [],
      durationMs: Math.round(performance.now() - startedAt),
      error: isCancelled ? 'Conversion cancelled' : message,
    };
  } finally {
    cancelledBrowserIds.delete(request.id);
  }
}

/**
 * Merge multiple images into a single PDF document.
 * Routes to Electron (`pdf-lib` + FFmpeg) -> Tauri -> descriptive browser error.
 */
export async function mergeImagesToPdf(
  params: MergeImagesToPdfParams
): Promise<ConvertResult> {
  const electron = getElectronAPI();
  if (electron) {
    return electron.mergeImagesToPdf(params);
  }

  if (isTauriRuntime()) {
    return tauriInvoke<ConvertResult>('merge_images_to_pdf', {
      imagePaths: params.imagePaths,
      outputDir: params.outputDir,
      quality: params.quality,
    });
  }

  return {
    id: `merge-pdf-${Date.now()}`,
    success: false,
    outputPaths: [],
    error:
      'Merging images into a PDF requires the native Alloy desktop app (Electron or Tauri). Run the desktop build to merge offline.',
  };
}

/**
 * Reveal a converted file in the system file explorer.
 */
export async function revealInFolder(path: string): Promise<void> {
  const electron = getElectronAPI();
  if (electron) {
    await electron.revealInFolder(path);
    return;
  }
  if (isTauriRuntime()) {
    await tauriInvoke<void>('reveal_in_folder', { path });
  }
}

/**
 * Open a converted file with the OS default application (Electron only).
 */
export async function openFile(path: string): Promise<void> {
  const electron = getElectronAPI();
  if (electron) {
    await electron.openFile(path);
    return;
  }
  if (isTauriRuntime()) {
    await tauriInvoke<void>('reveal_in_folder', { path });
  }
}

/**
 * Request cancellation of an in-flight conversion job.
 */
export async function cancelConversion(id: string): Promise<void> {
  const electron = getElectronAPI();
  if (electron) {
    await electron.cancelConversion(id);
    return;
  }
  if (isTauriRuntime()) {
    await tauriInvoke<void>('cancel_conversion', { id });
    return;
  }
  cancelledBrowserIds.add(id);
}

/**
 * Open a native file picker dialog (Electron). Returns selected absolute paths.
 */
export async function pickFiles(options?: PickFilesOptions): Promise<string[]> {
  const electron = getElectronAPI();
  if (electron) {
    return electron.pickFiles(options);
  }
  return [];
}

/**
 * Open a native folder picker dialog (Electron). Returns absolute path or null.
 */
export async function pickFolder(): Promise<string | null> {
  const electron = getElectronAPI();
  if (electron) {
    return electron.pickFolder();
  }
  return null;
}

/**
 * Open a native image picker dialog for MP3 -> MP4 cover art (Electron).
 */
export async function pickCoverArt(): Promise<string | null> {
  const electron = getElectronAPI();
  if (electron) {
    return electron.pickCoverArt();
  }
  return null;
}

/**
 * Query basic metadata (name, path, size) for a local disk path (Electron).
 */
export async function getFileInfo(filePath: string): Promise<NativeFileInfo | null> {
  const electron = getElectronAPI();
  if (electron) {
    return electron.getFileInfo(filePath);
  }
  return null;
}

/**
 * Resolve the absolute disk path for a dropped `File` object in Electron.
 * Returns empty string in browser mode.
 */
export function getPathForFile(file: File): string {
  const electron = getElectronAPI();
  if (electron) {
    try {
      return electron.getPathForFile(file);
    } catch {
      return '';
    }
  }
  const maybePath = (file as File & { path?: string }).path;
  return typeof maybePath === 'string' ? maybePath : '';
}

/**
 * Subscribe to live conversion progress events (`alloy://progress`).
 * Works seamlessly across Electron, Tauri, and browser preview mode.
 */
export async function onProgress(listener: ProgressListener): Promise<() => void> {
  const electron = getElectronAPI();
  if (electron) {
    return electron.onProgress(listener);
  }

  if (isTauriRuntime()) {
    const { listen } = await import('@tauri-apps/api/event');
    const unlisten = await listen<ProgressEvent>(PROGRESS_EVENT_NAME, (event) => {
      listener(event.payload);
    });
    return unlisten;
  }

  browserListeners.add(listener);
  return () => {
    browserListeners.delete(listener);
  };
}

/**
 * Frameless Electron window controls (safe no-ops outside Electron).
 */
export function windowMinimize(): void {
  getElectronAPI()?.windowMinimize();
}

export async function windowMaximize(): Promise<boolean> {
  const electron = getElectronAPI();
  if (!electron) return false;
  return electron.windowMaximize();
}

export function windowClose(): void {
  getElectronAPI()?.windowClose();
}

export async function windowIsMaximized(): Promise<boolean> {
  const electron = getElectronAPI();
  if (!electron) return false;
  return electron.windowIsMaximized();
}

export function onWindowMaximizedChange(cb: (isMax: boolean) => void): () => void {
  const electron = getElectronAPI();
  if (!electron) return () => {};
  return electron.onWindowMaximizedChange(cb);
}
