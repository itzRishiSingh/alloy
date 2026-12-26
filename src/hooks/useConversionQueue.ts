import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_TUNING_OPTIONS,
  type EnvironmentStatus,
  type FileItem,
  type HistoryEntry,
  type OutputMode,
  type TuningOptions,
} from '../types';
import {
  getDefaultTarget,
  getFormatCategory,
  getSuggestedTargets,
  normalizeFormat,
} from '../formats';
import {
  cancelConversion,
  checkEnvironment,
  convertFile,
  getFileInfo,
  getPathForFile,
  getRuntimeName,
  isElectronRuntime,
  isTauriRuntime,
  mergeImagesToPdf,
  onProgress,
  openFile,
  pickFolder,
  revealInFolder,
  triggerBrowserDownload,
} from '../lib/bridge';
import { generateId, getExtension, isImageFile } from '../lib/utils';

export type ToastVariant = 'info' | 'success' | 'warning' | 'error';

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant: ToastVariant;
}

function getBaseName(filePath: string): string {
  const parts = filePath.split(/[/\\]/);
  return parts[parts.length - 1] || filePath;
}

export interface UseConversionQueueOptions {
  onHistoryAdd?: (entry: Omit<HistoryEntry, 'id' | 'createdAt'>) => void;
}

export function useConversionQueue(options?: UseConversionQueueOptions) {
  const [items, setItems] = useState<FileItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tuning, setTuning] = useState<TuningOptions>(DEFAULT_TUNING_OPTIONS);
  const [outputMode, setOutputMode] = useState<OutputMode>('same');
  const [customOutputDir, setCustomOutputDir] = useState<string>('');
  const [isConverting, setIsConverting] = useState(false);
  const [env, setEnv] = useState<EnvironmentStatus>(() => ({
    isTauri: isTauriRuntime(),
    isElectron: isElectronRuntime(),
    ffmpegFound: false,
    ffmpegPath: null,
    ffmpegVersion: null,
    pdfEngineFound: false,
    pdfEnginePath: null,
  }));
  const [checkingEnv, setCheckingEnv] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const itemsRef = useRef<FileItem[]>(items);
  itemsRef.current = items;

  const historyCbRef = useRef(options?.onHistoryAdd);
  historyCbRef.current = options?.onHistoryAdd;

  const thumbnailUrlsRef = useRef<Map<string, string>>(new Map());
  const outputUrlsRef = useRef<Map<string, string>>(new Map());

  const runtime = getRuntimeName();
  const isDesktop = runtime === 'electron' || runtime === 'tauri';

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (title: string, variant: ToastVariant = 'info', description?: string) => {
      const id = generateId('toast');
      setToasts((prev) => [...prev.slice(-3), { id, title, description, variant }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3800);
    },
    []
  );

  const refreshEnvironment = useCallback(async () => {
    setCheckingEnv(true);
    try {
      const status = await checkEnvironment();
      setEnv(status);
      return status;
    } finally {
      setCheckingEnv(false);
    }
  }, []);

  useEffect(() => {
    void refreshEnvironment();
  }, [refreshEnvironment]);

  useEffect(() => {
    let mounted = true;
    let unlisten: (() => void) | undefined;

    void onProgress((event) => {
      if (!mounted) return;
      setItems((prev) =>
        prev.map((item) => {
          if (item.id !== event.id) return item;
          if (
            item.status === 'done' ||
            item.status === 'error' ||
            item.status === 'cancelled'
          ) {
            return item;
          }
          return {
            ...item,
            status: 'converting',
            progress: Math.max(0, Math.min(100, event.progress)),
            stage: event.stage,
            etaSeconds: event.etaSeconds,
          };
        })
      );
    }).then((fn) => {
      if (mounted) unlisten = fn;
      else fn();
    });

    return () => {
      mounted = false;
      unlisten?.();
    };
  }, []);

  useEffect(() => {
    const thumbs = thumbnailUrlsRef.current;
    const outputs = outputUrlsRef.current;
    return () => {
      thumbs.forEach((url) => URL.revokeObjectURL(url));
      thumbs.clear();
      outputs.forEach((url) => URL.revokeObjectURL(url));
      outputs.clear();
    };
  }, []);

  const addBrowserFiles = useCallback(
    (fileList: FileList | File[]) => {
      const incoming = Array.from(fileList);
      if (incoming.length === 0) return;

      const added: FileItem[] = [];
      let unsupportedCount = 0;

      for (const file of incoming) {
        const rawExt = getExtension(file.name);
        const sourceFormat = normalizeFormat(rawExt);
        const category = getFormatCategory(sourceFormat);
        if (!category) {
          unsupportedCount += 1;
          continue;
        }

        const id = generateId('file');
        let thumbnailUrl: string | undefined;
        if (isImageFile(sourceFormat) && file.type.startsWith('image/')) {
          thumbnailUrl = URL.createObjectURL(file);
          thumbnailUrlsRef.current.set(id, thumbnailUrl);
        }

        // Resolve real disk path in Electron via webUtils.getPathForFile
        const electronPath = getPathForFile(file);
        const fallbackPath = (file as File & { path?: string }).path;
        const resolvedPath = electronPath || fallbackPath || undefined;

        added.push({
          id,
          name: file.name,
          path: resolvedPath,
          file,
          size: file.size,
          sourceFormat,
          targetFormat: getDefaultTarget(sourceFormat),
          category,
          status: 'queued',
          progress: 0,
          thumbnailUrl,
        });
      }

      if (added.length > 0) {
        setItems((prev) => [...prev, ...added]);
        setSelectedId((prev) => prev ?? added[0].id);
      }

      if (unsupportedCount > 0) {
        pushToast(
          `${unsupportedCount} unsupported file${unsupportedCount > 1 ? 's' : ''} skipped`,
          'warning',
          'Supports Images, PDF, Audio, and Video.'
        );
      }
    },
    [pushToast]
  );

  const addNativePaths = useCallback(
    async (paths: string[]) => {
      if (paths.length === 0) return;

      const added: FileItem[] = [];
      let unsupportedCount = 0;

      for (const fullPath of paths) {
        const info = await getFileInfo(fullPath);
        const name = info?.name || getBaseName(fullPath);
        const size = info?.size ?? 0;
        const rawExt = getExtension(name);
        const sourceFormat = normalizeFormat(rawExt);
        const category = getFormatCategory(sourceFormat);
        if (!category) {
          unsupportedCount += 1;
          continue;
        }

        added.push({
          id: generateId('file'),
          name,
          path: info?.path || fullPath,
          size,
          sourceFormat,
          targetFormat: getDefaultTarget(sourceFormat),
          category,
          status: 'queued',
          progress: 0,
        });
      }

      if (added.length > 0) {
        setItems((prev) => [...prev, ...added]);
        setSelectedId((prev) => prev ?? added[0].id);
      }

      if (unsupportedCount > 0) {
        pushToast(
          `${unsupportedCount} unsupported file${unsupportedCount > 1 ? 's' : ''} skipped`,
          'warning',
          'Supports Images, PDF, Audio, and Video.'
        );
      }
    },
    [pushToast]
  );

  const chooseCustomOutputFolder = useCallback(async () => {
    const selected = await pickFolder();
    if (selected) {
      setCustomOutputDir(selected);
      setOutputMode('custom');
      pushToast('Output folder updated', 'info', getBaseName(selected));
      return selected;
    }
    return null;
  }, [pushToast]);

  const setTargetFormat = useCallback((id: string, targetFormat: string) => {
    const normalized = normalizeFormat(targetFormat);
    setItems((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              targetFormat: normalized,
              status:
                item.status === 'error' || item.status === 'cancelled'
                  ? 'queued'
                  : item.status,
              error: undefined,
            }
          : item
      )
    );
  }, []);

  const setAllTargetFormat = useCallback((targetFormat: string) => {
    const normalized = normalizeFormat(targetFormat);
    setItems((prev) =>
      prev.map((item) => {
        if (item.status === 'converting') return item;
        if (item.sourceFormat === normalized) return item;
        const allowed = getSuggestedTargets(item.sourceFormat);
        if (!allowed.includes(normalized)) return item;
        return {
          ...item,
          targetFormat: normalized,
          status:
            item.status === 'done' || item.status === 'error'
              ? 'queued'
              : item.status,
          progress:
            item.status === 'done' || item.status === 'error' ? 0 : item.progress,
          error: undefined,
        };
      })
    );
  }, []);

  const updateTuning = useCallback((patch: Partial<TuningOptions>) => {
    setTuning((prev) => ({ ...prev, ...patch }));
  }, []);

  const resetTuning = useCallback(() => {
    setTuning(DEFAULT_TUNING_OPTIONS);
  }, []);

  const revokeItemUrls = useCallback((id: string) => {
    const thumb = thumbnailUrlsRef.current.get(id);
    if (thumb) {
      URL.revokeObjectURL(thumb);
      thumbnailUrlsRef.current.delete(id);
    }
    const out = outputUrlsRef.current.get(id);
    if (out) {
      URL.revokeObjectURL(out);
      outputUrlsRef.current.delete(id);
    }
  }, []);

  const removeItem = useCallback(
    (id: string) => {
      const target = itemsRef.current.find((item) => item.id === id);
      if (target?.status === 'converting') {
        void cancelConversion(id);
      }
      revokeItemUrls(id);
      setItems((prev) => prev.filter((item) => item.id !== id));
      setSelectedId((prev) => (prev === id ? null : prev));
    },
    [revokeItemUrls]
  );

  const clearCompleted = useCallback(() => {
    setItems((prev) => {
      const remaining: FileItem[] = [];
      for (const item of prev) {
        if (item.status === 'done') {
          revokeItemUrls(item.id);
        } else {
          remaining.push(item);
        }
      }
      return remaining;
    });
  }, [revokeItemUrls]);

  const cancelItem = useCallback(async (id: string) => {
    await cancelConversion(id);
    setItems((prev) =>
      prev.map((item) =>
        item.id === id && item.status === 'converting'
          ? {
              ...item,
              status: 'cancelled',
              stage: 'Cancelled',
              etaSeconds: undefined,
            }
          : item
      )
    );
  }, []);

  const runSingleConversion = useCallback(
    async (item: FileItem, activeTuning: TuningOptions, outputDir?: string) => {
      setItems((prev) =>
        prev.map((it) =>
          it.id === item.id
            ? {
                ...it,
                status: 'converting',
                progress: 2,
                stage: 'Starting',
                error: undefined,
                notice: undefined,
              }
            : it
        )
      );

      const inputPath = item.path ?? item.name;
      const result = await convertFile(
        {
          id: item.id,
          inputPath,
          targetFormat: item.targetFormat,
          outputDir,
          options: activeTuning,
        },
        {
          file: item.file,
          sourceUrl: item.thumbnailUrl,
        }
      );

      if (result.success) {
        if (result.blobUrl) {
          const prevUrl = outputUrlsRef.current.get(item.id);
          if (prevUrl) URL.revokeObjectURL(prevUrl);
          outputUrlsRef.current.set(item.id, result.blobUrl);
        }

        const outName =
          result.outputName ||
          (result.outputPath ? getBaseName(result.outputPath) : `${item.name}.${item.targetFormat}`);

        setItems((prev) =>
          prev.map((it) =>
            it.id === item.id
              ? {
                  ...it,
                  status: 'done',
                  progress: 100,
                  stage: 'Done',
                  etaSeconds: undefined,
                  outputPath: result.outputPath,
                  outputUrl: result.blobUrl,
                  outputName: outName,
                  outputSize: result.outputSize,
                  notice: result.message,
                  error: undefined,
                }
              : it
          )
        );

        historyCbRef.current?.({
          inputName: item.name,
          outputName: outName,
          sourceFormat: item.sourceFormat,
          targetFormat: item.targetFormat,
          outputPath: result.outputPath,
          outputPaths: result.outputPaths,
          outputSize: result.outputSize,
          status: 'done',
        });
        return true;
      }

      const wasCancelled = result.error?.toLowerCase().includes('cancel');
      setItems((prev) =>
        prev.map((it) =>
          it.id === item.id
            ? {
                ...it,
                status: wasCancelled ? 'cancelled' : 'error',
                stage: wasCancelled ? 'Cancelled' : 'Failed',
                etaSeconds: undefined,
                error: result.error ?? 'Conversion failed',
              }
            : it
        )
      );

      if (!wasCancelled) {
        historyCbRef.current?.({
          inputName: item.name,
          outputName: `${item.name.replace(/\.[^.]+$/, '')}.${item.targetFormat}`,
          sourceFormat: item.sourceFormat,
          targetFormat: item.targetFormat,
          status: 'error',
          error: result.error ?? 'Conversion failed',
        });
      }
      return false;
    },
    []
  );

  const convertSingle = useCallback(
    async (id: string) => {
      const target = itemsRef.current.find((i) => i.id === id);
      if (!target || target.status === 'converting') return;
      const outDir =
        outputMode === 'custom' && customOutputDir.trim()
          ? customOutputDir.trim()
          : undefined;
      const ok = await runSingleConversion(target, tuning, outDir);
      if (ok) {
        pushToast(
          `Converted ${target.name}`,
          'success',
          `Saved as .${target.targetFormat.toUpperCase()}`
        );
      }
    },
    [customOutputDir, outputMode, pushToast, runSingleConversion, tuning]
  );

  const convertAll = useCallback(async () => {
    if (isConverting) return;
    const outDir =
      outputMode === 'custom' && customOutputDir.trim()
        ? customOutputDir.trim()
        : undefined;
    const currentItems = itemsRef.current;
    const candidates = currentItems.filter(
      (i) =>
        i.status === 'queued' ||
        i.status === 'error' ||
        i.status === 'cancelled' ||
        i.status === 'idle'
    );
    if (candidates.length === 0) {
      pushToast('Queue up to date', 'info', 'All files are already converted.');
      return;
    }

    setIsConverting(true);
    let successCount = 0;
    let failCount = 0;
    try {
      for (const item of candidates) {
        const ok = await runSingleConversion(item, tuning, outDir);
        if (ok) successCount += 1;
        else failCount += 1;
      }

      if (successCount > 0 && failCount === 0) {
        pushToast(
          `Converted ${successCount} file${successCount > 1 ? 's' : ''}`,
          'success',
          isDesktop ? 'Saved locally on disk.' : 'Ready to download.'
        );
      } else if (successCount > 0 && failCount > 0) {
        pushToast(`${successCount} done · ${failCount} failed`, 'warning');
      } else if (failCount > 0) {
        pushToast(`${failCount} conversion${failCount > 1 ? 's' : ''} failed`, 'error');
      }
    } finally {
      setIsConverting(false);
    }
  }, [customOutputDir, isConverting, isDesktop, outputMode, pushToast, runSingleConversion, tuning]);

  const revealItem = useCallback(
    async (item: FileItem) => {
      if (isDesktop && item.outputPath) {
        await revealInFolder(item.outputPath);
        return;
      }
      if (item.outputUrl) {
        const fallback = `${item.name.replace(/\.[^.]+$/, '')}.${item.targetFormat}`;
        triggerBrowserDownload(item.outputUrl, item.outputName ?? fallback);
      }
    },
    [isDesktop]
  );

  const openItem = useCallback(
    async (item: FileItem) => {
      if (isDesktop && item.outputPath) {
        await openFile(item.outputPath);
        return;
      }
      await revealItem(item);
    },
    [isDesktop, revealItem]
  );

  const mergePdf = useCallback(
    async (imagePaths: string[], quality: number, outputName?: string) => {
      const outDir =
        outputMode === 'custom' && customOutputDir.trim()
          ? customOutputDir.trim()
          : undefined;
      const result = await mergeImagesToPdf({
        imagePaths,
        outputDir: outDir,
        quality,
        outputName,
      });

      if (result.success) {
        const name =
          result.outputName ||
          (result.outputPath ? getBaseName(result.outputPath) : 'merged.pdf');
        historyCbRef.current?.({
          inputName: `${imagePaths.length} images`,
          outputName: name,
          sourceFormat: 'img',
          targetFormat: 'pdf',
          outputPath: result.outputPath,
          outputPaths: result.outputPaths,
          outputSize: result.outputSize,
          status: 'done',
        });
        pushToast('PDF created', 'success', name);
      } else {
        pushToast('PDF merge failed', 'error', result.error);
      }
      return result;
    },
    [customOutputDir, outputMode, pushToast]
  );

  const selectedItem = useMemo(
    () => items.find((i) => i.id === selectedId) ?? null,
    [items, selectedId]
  );

  const stats = useMemo(() => {
    const total = items.length;
    const queued = items.filter(
      (i) =>
        i.status === 'queued' ||
        i.status === 'idle' ||
        i.status === 'error' ||
        i.status === 'cancelled'
    ).length;
    const converting = items.filter((i) => i.status === 'converting').length;
    const done = items.filter((i) => i.status === 'done').length;
    const imageCount = items.filter((i) => i.category === 'image').length;
    return { total, queued, converting, done, imageCount };
  }, [items]);

  return {
    items,
    selectedId,
    setSelectedId,
    selectedItem,
    tuning,
    outputMode,
    setOutputMode,
    customOutputDir,
    setCustomOutputDir,
    chooseCustomOutputFolder,
    env,
    runtime,
    isDesktop,
    checkingEnv,
    refreshEnvironment,
    isConverting,
    stats,
    toasts,
    pushToast,
    dismissToast,
    addBrowserFiles,
    addNativePaths,
    setTargetFormat,
    setAllTargetFormat,
    updateTuning,
    resetTuning,
    removeItem,
    clearCompleted,
    cancelItem,
    convertSingle,
    convertAll,
    revealItem,
    openItem,
    mergePdf,
  };
}
