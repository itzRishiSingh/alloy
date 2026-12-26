import React, { useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  FileStack,
  FolderOpen,
  Image as ImageIcon,
  Loader2,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type { ConvertResult, FileItem } from '../types';
import { getPathForFile, pickFiles, revealInFolder } from '../lib/bridge';

interface MergePdfViewProps {
  queuedImages: FileItem[];
  isDesktop: boolean;
  onAddNativePaths: (paths: string[]) => void;
  onAddBrowserFiles: (files: FileList | File[]) => void;
  onMerge: (
    imagePaths: string[],
    quality: number,
    outputName?: string
  ) => Promise<ConvertResult>;
}

interface OrderedImage {
  key: string;
  name: string;
  path?: string;
  previewUrl?: string;
}

export const MergePdfView: React.FC<MergePdfViewProps> = ({
  queuedImages,
  isDesktop,
  onAddNativePaths,
  onAddBrowserFiles,
  onMerge,
}) => {
  const [localImages, setLocalImages] = useState<OrderedImage[]>([]);
  const [orderKeys, setOrderKeys] = useState<string[]>([]);
  const [quality, setQuality] = useState(90);
  const [outputName, setOutputName] = useState('merged-document.pdf');
  const [isMerging, setIsMerging] = useState(false);
  const [lastOutput, setLastOutput] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const combined = useMemo(() => {
    const map = new Map<string, OrderedImage>();
    for (const img of queuedImages) {
      map.set(img.id, {
        key: img.id,
        name: img.name,
        path: img.path,
        previewUrl: img.thumbnailUrl,
      });
    }
    for (const img of localImages) {
      map.set(img.key, img);
    }

    const ordered: OrderedImage[] = [];
    for (const key of orderKeys) {
      const found = map.get(key);
      if (found) {
        ordered.push(found);
        map.delete(key);
      }
    }
    for (const leftover of map.values()) {
      ordered.push(leftover);
    }
    return ordered;
  }, [queuedImages, localImages, orderKeys]);

  const handleAddImages = async () => {
    if (isDesktop) {
      const paths = await pickFiles({
        multi: true,
        filters: [
          {
            name: 'Images',
            extensions: ['png', 'jpg', 'jpeg', 'webp', 'bmp', 'gif', 'tiff', 'tif'],
          },
        ],
      });
      if (paths.length > 0) onAddNativePaths(paths);
      return;
    }
    inputRef.current?.click();
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const files = Array.from(e.dataTransfer.files || []).filter(
      (f) => f.type.startsWith('image/') || /\.(png|jpe?g|webp|bmp|gif|tiff?)$/i.test(f.name)
    );
    if (files.length === 0) return;

    if (isDesktop) {
      const paths = files.map((f) => getPathForFile(f)).filter(Boolean);
      if (paths.length > 0) {
        onAddNativePaths(paths);
        return;
      }
    }
    onAddBrowserFiles(files);
  };

  const moveItem = (index: number, delta: -1 | 1) => {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= combined.length) return;
    const keys = combined.map((c) => c.key);
    const [moved] = keys.splice(index, 1);
    keys.splice(nextIdx, 0, moved);
    setOrderKeys(keys);
  };

  const removeLocal = (key: string) => {
    setLocalImages((prev) => prev.filter((i) => i.key !== key));
    setOrderKeys((prev) => prev.filter((k) => k !== key));
  };

  const handleBuildPdf = async () => {
    if (combined.length < 1 || isMerging) return;
    const paths = combined.map((c) => c.path ?? c.name);
    setIsMerging(true);
    setLastOutput(null);
    try {
      const cleanName = outputName.trim()
        ? outputName.trim().toLowerCase().endsWith('.pdf')
          ? outputName.trim()
          : `${outputName.trim()}.pdf`
        : undefined;
      const result = await onMerge(paths, quality, cleanName);
      if (result.success && result.outputPath) {
        setLastOutput(result.outputPath);
      }
    } finally {
      setIsMerging(false);
    }
  };

  return (
    <div
      className="flex-1 min-w-0 h-full flex flex-col overflow-hidden bg-[var(--bg-chassis)]"
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleDrop}
    >
      <input
        ref={inputRef}
        type="file"
        multiple
        accept="image/png,image/jpeg,image/webp,image/bmp,image/gif,image/tiff"
        className="sr-only"
        onChange={(e) => {
          if (e.target.files?.length) {
            onAddBrowserFiles(e.target.files);
            e.target.value = '';
          }
        }}
      />

      {/* Toolbar */}
      <div className="h-10 px-4 border-b border-[var(--border)] bg-[var(--bg-panel)]/70 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5">
          <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[var(--ink)]">
            02 / PDF BINDER
          </span>
          <span className="tabular font-mono text-[10px] px-1.5 py-0.5 rounded-[3px] bg-[var(--bg-recessed)] border border-[var(--border)] text-[var(--ink-muted)]">
            {String(combined.length).padStart(2, '0')} PG
          </span>
        </div>

        <button
          type="button"
          onClick={() => void handleAddImages()}
          className="hw-key h-[26px] px-2.5 rounded-[4px] font-mono text-[10px] font-medium uppercase tracking-wider inline-flex items-center gap-1"
        >
          <Plus className="w-3 h-3" />
          Add Pages
        </button>
      </div>

      {/* Content */}
      {combined.length === 0 ? (
        <div className="flex-1 p-5 flex items-center justify-center">
          <div className="relative w-full h-full rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-recessed)]/55 shadow-[inset_0_2px_6px_rgba(0,0,0,0.06)] flex flex-col items-center justify-center p-8 text-center">
            <span className="pointer-events-none absolute top-3 left-3 w-4 h-4 border-t-2 border-l-2 border-[var(--ink-dim)]" />
            <span className="pointer-events-none absolute top-3 right-3 w-4 h-4 border-t-2 border-r-2 border-[var(--ink-dim)]" />
            <span className="pointer-events-none absolute bottom-3 left-3 w-4 h-4 border-b-2 border-l-2 border-[var(--ink-dim)]" />
            <span className="pointer-events-none absolute bottom-3 right-3 w-4 h-4 border-b-2 border-r-2 border-[var(--ink-dim)]" />

            <div className="w-12 h-12 rounded-[6px] bg-[var(--bg-panel)] border border-[var(--border-strong)] shadow-[0_3px_0_var(--border)] flex items-center justify-center mb-4">
              <FileStack className="w-5 h-5 text-[var(--signal)]" />
            </div>
            <h2 className="text-[18px] font-bold tracking-[-0.02em] text-[var(--ink)]">
              Bind images into a single PDF
            </h2>
            <p className="mt-1.5 font-mono text-[11px] uppercase tracking-[0.06em] text-[var(--ink-muted)] max-w-sm">
              PNG · JPG · WebP · BMP · GIF · TIFF
            </p>
            <button
              type="button"
              onClick={() => void handleAddImages()}
              className="mt-5 hw-key-signal h-9 px-5 rounded-[5px] font-mono text-[11px] font-semibold uppercase tracking-[0.1em] inline-flex items-center gap-2"
            >
              <Plus className="w-3.5 h-3.5" />
              Select Images
            </button>
          </div>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto p-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
            <AnimatePresence mode="popLayout">
              {combined.map((img, idx) => (
                <motion.div
                  key={img.key}
                  layout
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  transition={{ type: 'spring', stiffness: 520, damping: 34 }}
                  className="group relative rounded-[5px] bg-[var(--bg-panel)] border border-[var(--border-strong)] shadow-[0_2px_0_var(--border)] overflow-hidden flex flex-col"
                >
                  <span className="absolute top-2 left-2 z-10 hw-lcd h-5 min-w-[26px] px-1.5 rounded-[3px] text-[10px] font-semibold inline-flex items-center justify-center tabular">
                    P.{String(idx + 1).padStart(2, '0')}
                  </span>

                  {localImages.some((l) => l.key === img.key) && (
                    <button
                      type="button"
                      onClick={() => removeLocal(img.key)}
                      className="hw-key absolute top-2 right-2 z-10 w-5 h-5 rounded-[3px] inline-flex items-center justify-center text-[var(--led-red)] opacity-0 group-hover:opacity-100 transition-opacity"
                      title="Remove page"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}

                  <div className="aspect-[3/4] bg-[var(--bg-recessed)] flex items-center justify-center overflow-hidden">
                    {img.previewUrl ? (
                      <img src={img.previewUrl} alt={img.name} className="w-full h-full object-cover" />
                    ) : (
                      <ImageIcon className="w-7 h-7 text-[var(--ink-dim)]" />
                    )}
                  </div>

                  <div className="p-2 flex flex-col gap-1.5 border-t border-[var(--border)]">
                    <p className="font-mono text-[10px] font-medium text-[var(--ink)] truncate" title={img.name}>
                      {img.name}
                    </p>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveItem(idx, -1)}
                        className="hw-key flex-1 h-6 rounded-[3px] inline-flex items-center justify-center"
                        title="Move earlier"
                      >
                        <ArrowLeft className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === combined.length - 1}
                        onClick={() => moveItem(idx, 1)}
                        className="hw-key flex-1 h-6 rounded-[3px] inline-flex items-center justify-center"
                        title="Move later"
                      >
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        </div>
      )}

      {/* Bottom Console Build Bar */}
      <div className="h-[52px] px-4 border-t border-[var(--border-strong)] bg-[var(--bg-panel)] flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-4 min-w-0">
          <div className="flex items-center gap-2">
            <label htmlFor="merge-filename" className="font-mono text-[9.5px] uppercase tracking-[0.12em] text-[var(--ink-dim)]">
              FILE
            </label>
            <input
              id="merge-filename"
              type="text"
              value={outputName}
              onChange={(e) => setOutputName(e.target.value)}
              placeholder="merged.pdf"
              className="w-44 h-8 px-2.5 rounded-[4px] bg-[var(--bg-recessed)] border border-[var(--border)] font-mono text-[11px] text-[var(--ink)] focus:outline-none focus:border-[var(--signal)] shadow-[inset_0_1px_2px_rgba(0,0,0,0.08)]"
            />
          </div>

          <div className="hidden sm:flex items-center gap-2.5">
            <span className="font-mono text-[9.5px] uppercase tracking-[0.12em] text-[var(--ink-dim)]">
              QUAL
            </span>
            <input
              type="range"
              min={30}
              max={100}
              value={quality}
              onChange={(e) => setQuality(Number(e.target.value))}
              className="w-24 hw-slider"
            />
            <span className="tabular font-mono text-[10.5px] font-semibold text-[var(--signal)] w-9">
              {quality}%
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {lastOutput && isDesktop && (
            <button
              type="button"
              onClick={() => void revealInFolder(lastOutput)}
              className="hw-key h-8 px-2.5 rounded-[4px] font-mono text-[10px] font-medium uppercase text-[var(--led-green)] inline-flex items-center gap-1.5"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              Show PDF
            </button>
          )}

          {localImages.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setLocalImages([]);
                setOrderKeys([]);
              }}
              className="hw-key h-8 w-8 rounded-[4px] inline-flex items-center justify-center text-[var(--ink-muted)]"
              title="Clear added images"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleBuildPdf()}
            disabled={isMerging || combined.length === 0}
            className="hw-key-signal h-8 px-4 rounded-[4px] font-mono text-[11px] font-semibold uppercase tracking-[0.1em] inline-flex items-center gap-1.5"
          >
            {isMerging ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Binding…
              </>
            ) : (
              <>
                <FileStack className="w-3.5 h-3.5" />
                Build PDF
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
