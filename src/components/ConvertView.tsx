import React, { useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  Ban,
  ChevronDown,
  Download,
  ExternalLink,
  FileText,
  Film,
  FolderOpen,
  Image as ImageIcon,
  Loader2,
  Music,
  PanelRight,
  Play,
  Plus,
  RotateCw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { FileItem, FormatCategory } from '../types';
import { ACCEPT_STRING, getSuggestedTargets } from '../formats';
import { formatBytes, formatDuration } from '../lib/utils';

interface ConvertViewProps {
  items: FileItem[];
  selectedId: string | null;
  onSelectItem: (id: string) => void;
  inspectorOpen: boolean;
  onToggleInspector: () => void;
  isDesktop: boolean;
  isConverting: boolean;
  onBrowseFiles: () => void;
  onDropFiles: (files: FileList | File[]) => void;
  onChangeTarget: (id: string, format: string) => void;
  onChangeAllTarget: (format: string) => void;
  onConvertSingle: (id: string) => void;
  onConvertAll: () => void;
  onCancelItem: (id: string) => void;
  onRevealItem: (item: FileItem) => void;
  onOpenItem: (item: FileItem) => void;
  onRemoveItem: (id: string) => void;
  onClearDone: () => void;
  onApplyQuickPair: (targetFormat: string) => void;
}

const QUICK_PAIRS = [
  { label: 'MP4 → MP3', target: 'mp3' },
  { label: 'MP3 → MP4', target: 'mp4' },
  { label: 'PDF → PNG', target: 'png' },
  { label: 'PNG → WEBP', target: 'webp' },
];

const CATEGORY_ICON: Record<FormatCategory, React.FC<{ className?: string }>> = {
  image: ImageIcon,
  pdf: FileText,
  audio: Music,
  video: Film,
};

export const ConvertView: React.FC<ConvertViewProps> = ({
  items,
  selectedId,
  onSelectItem,
  inspectorOpen,
  onToggleInspector,
  isDesktop,
  isConverting,
  onBrowseFiles,
  onDropFiles,
  onChangeTarget,
  onChangeAllTarget,
  onConvertSingle,
  onConvertAll,
  onCancelItem,
  onRevealItem,
  onOpenItem,
  onRemoveItem,
  onClearDone,
  onApplyQuickPair,
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const dragDepthRef = useRef(0);
  const hiddenInputRef = useRef<HTMLInputElement>(null);

  const batchTargets = useMemo(() => {
    if (items.length === 0) return [];
    const counts = new Map<string, number>();
    for (const item of items) {
      for (const fmt of getSuggestedTargets(item.sourceFormat)) {
        counts.set(fmt, (counts.get(fmt) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([fmt]) => fmt);
  }, [items]);

  const queuedCount = items.filter(
    (i) =>
      i.status === 'queued' ||
      i.status === 'idle' ||
      i.status === 'error' ||
      i.status === 'cancelled'
  ).length;
  const doneCount = items.filter((i) => i.status === 'done').length;

  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current += 1;
    setIsDragging(true);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current -= 1;
    if (dragDepthRef.current <= 0) {
      dragDepthRef.current = 0;
      setIsDragging(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = 0;
    setIsDragging(false);
    if (e.dataTransfer.files?.length) {
      onDropFiles(e.dataTransfer.files);
    }
  };

  return (
    <div
      className="flex-1 min-w-0 h-full flex flex-col relative overflow-hidden bg-[var(--bg-chassis)]"
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <input
        ref={hiddenInputRef}
        type="file"
        multiple
        accept={ACCEPT_STRING}
        className="sr-only"
        onChange={(e) => {
          if (e.target.files?.length) {
            onDropFiles(e.target.files);
            e.target.value = '';
          }
        }}
      />

      {/* Top machined section toolbar */}
      <div className="h-10 px-4 border-b border-[var(--border)] bg-[var(--bg-panel)]/70 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5">
          <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[var(--ink)]">
            01 / INPUT QUEUE
          </span>
          <span className="tabular font-mono text-[10px] px-1.5 py-0.5 rounded-[3px] bg-[var(--bg-recessed)] border border-[var(--border)] text-[var(--ink-muted)]">
            {String(items.length).padStart(2, '0')}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {items.length > 0 && (
            <button
              type="button"
              onClick={onBrowseFiles}
              className="hw-key h-[26px] px-2.5 rounded-[4px] font-mono text-[10px] font-medium uppercase tracking-wider inline-flex items-center gap-1"
            >
              <Plus className="w-3 h-3" />
              Load
            </button>
          )}
          <button
            type="button"
            onClick={onToggleInspector}
            className={`h-[26px] px-2 rounded-[4px] inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider transition-all ${
              inspectorOpen
                ? 'bg-[var(--bg-recessed)] border border-[var(--border-strong)] text-[var(--ink)] shadow-[inset_0_1px_2px_rgba(0,0,0,0.12)]'
                : 'hw-key text-[var(--ink-muted)]'
            }`}
            title="Toggle SPEC panel"
          >
            <PanelRight className="w-3 h-3" />
            <span className="hidden sm:inline">Spec</span>
          </button>
        </div>
      </div>

      {/* Main Content */}
      {items.length === 0 ? (
        <div className="flex-1 p-5 flex items-center justify-center">
          <motion.div
            animate={{ scale: isDragging ? 0.992 : 1 }}
            transition={{ type: 'spring', stiffness: 520, damping: 32 }}
            className={`relative w-full h-full rounded-[8px] border flex flex-col items-center justify-center text-center p-8 transition-colors ${
              isDragging
                ? 'bg-[var(--signal-soft)] border-[var(--signal)]'
                : 'bg-[var(--bg-recessed)]/55 border-[var(--border-strong)] shadow-[inset_0_2px_6px_rgba(0,0,0,0.06)]'
            }`}
          >
            {/* Corner machined tick marks */}
            <span className="pointer-events-none absolute top-3 left-3 w-4 h-4 border-t-2 border-l-2 border-[var(--ink-dim)]" />
            <span className="pointer-events-none absolute top-3 right-3 w-4 h-4 border-t-2 border-r-2 border-[var(--ink-dim)]" />
            <span className="pointer-events-none absolute bottom-3 left-3 w-4 h-4 border-b-2 border-l-2 border-[var(--ink-dim)]" />
            <span className="pointer-events-none absolute bottom-3 right-3 w-4 h-4 border-b-2 border-r-2 border-[var(--ink-dim)]" />

            {/* Subtle top-left grille accent */}
            <div className="pointer-events-none absolute top-3 left-10 hw-grille w-16 h-3 rounded-[2px] opacity-60" />
            <span className="pointer-events-none absolute top-3 right-10 font-mono text-[9.5px] uppercase tracking-[0.16em] text-[var(--ink-dim)]">
              BAY.A // DROP
            </span>

            <div className="relative z-10 flex flex-col items-center max-w-md">
              <div
                className={`w-14 h-14 rounded-[8px] border flex items-center justify-center mb-5 transition-colors ${
                  isDragging
                    ? 'bg-[var(--signal)] border-[var(--signal-lip)] text-white shadow-[0_3px_0_var(--signal-lip)]'
                    : 'bg-[var(--bg-panel)] border-[var(--border-strong)] text-[var(--ink)] shadow-[0_3px_0_var(--border)]'
                }`}
              >
                <Upload className="w-6 h-6" />
              </div>

              <h2 className="text-[20px] font-bold tracking-[-0.02em] text-[var(--ink)]">
                {isDragging ? 'Release to load bay' : 'Load media into converter'}
              </h2>
              <p className="mt-1.5 font-mono text-[11px] uppercase tracking-[0.06em] text-[var(--ink-muted)]">
                Images · PDF · Audio · Video — Local Hardware Only
              </p>

              <div className="mt-6 flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={onBrowseFiles}
                  className="hw-key-signal h-9 px-5 rounded-[5px] font-mono text-[11.5px] font-semibold uppercase tracking-[0.1em] inline-flex items-center gap-2"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Browse Files
                </button>
              </div>

              {/* Quick patch keycaps */}
              <div className="mt-8 flex flex-wrap items-center justify-center gap-2">
                {QUICK_PAIRS.map((pair) => (
                  <button
                    key={pair.label}
                    type="button"
                    onClick={() => {
                      onApplyQuickPair(pair.target);
                      onBrowseFiles();
                    }}
                    className="hw-key h-7 px-3 rounded-[4px] font-mono text-[10px] font-medium tracking-[0.08em] text-[var(--ink-muted)] hover:text-[var(--ink)]"
                  >
                    {pair.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="pointer-events-none absolute bottom-3 left-10 font-mono text-[9.5px] uppercase tracking-[0.14em] text-[var(--ink-dim)]">
              CTRL+O OPEN · CTRL+↵ CONVERT
            </div>
          </motion.div>
        </div>
      ) : (
        <>
          {/* Mixing Console Channel Strip Queue */}
          <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
            <AnimatePresence initial={false} mode="popLayout">
              {items.map((item, idx) => {
                const Icon = CATEGORY_ICON[item.category];
                const isSelected = selectedId === item.id;
                const isConvertingItem = item.status === 'converting';
                const isDone = item.status === 'done';
                const isError = item.status === 'error';
                const targets = getSuggestedTargets(item.sourceFormat);
                const pct = Math.round(item.progress);

                const ledClass = isDone
                  ? 'hw-led-green'
                  : isError
                    ? 'hw-led-red'
                    : isConvertingItem
                      ? 'hw-led-amber animate-pulse'
                      : isSelected
                        ? 'hw-led-signal'
                        : 'hw-led-off';

                return (
                  <motion.div
                    key={item.id}
                    layout
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, x: -12 }}
                    transition={{ type: 'spring', stiffness: 520, damping: 34 }}
                    onClick={() => onSelectItem(item.id)}
                    className={`group relative rounded-[5px] px-3 py-2.5 flex items-center gap-3 cursor-pointer border transition-colors overflow-hidden ${
                      isSelected
                        ? 'bg-[var(--bg-panel)] border-[var(--signal)] shadow-[inset_3px_0_0_var(--signal)]'
                        : 'bg-[var(--bg-panel)] border-[var(--border)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    {/* Channel index + LED */}
                    <div className="flex flex-col items-center gap-1 shrink-0 w-9">
                      <span className={`hw-led ${ledClass}`} />
                      <span className="tabular font-mono text-[9px] tracking-[0.08em] text-[var(--ink-dim)]">
                        CH.{String(idx + 1).padStart(2, '0')}
                      </span>
                    </div>

                    {/* Thumbnail / module icon */}
                    <div className="w-9 h-9 rounded-[4px] shrink-0 bg-[var(--bg-recessed)] border border-[var(--border)] flex items-center justify-center overflow-hidden">
                      {item.thumbnailUrl ? (
                        <img
                          src={item.thumbnailUrl}
                          alt=""
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Icon className="w-4 h-4 text-[var(--ink-muted)]" />
                      )}
                    </div>

                    {/* Filename + telemetry */}
                    <div className="min-w-0 flex-1">
                      <p className="text-[12.5px] font-semibold text-[var(--ink)] truncate">
                        {item.name}
                      </p>
                      <div className="flex items-center gap-2 font-mono text-[10px] text-[var(--ink-muted)] tabular mt-0.5">
                        {item.size > 0 && <span>{formatBytes(item.size)}</span>}
                        {isDone && item.outputSize && item.outputSize > 0 && (
                          <span className="text-[var(--led-green)] font-medium">
                            → {formatBytes(item.outputSize)}
                          </span>
                        )}
                        {isConvertingItem && (
                          <span className="text-[var(--signal)] font-semibold">
                            {pct}%{item.etaSeconds ? ` · ETA ${formatDuration(item.etaSeconds)}` : ''}
                          </span>
                        )}
                        {isError && item.error && (
                          <span className="text-[var(--led-red)] truncate max-w-[260px]" title={item.error}>
                            ERR: {item.error}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Patch route SRC -> DST */}
                    <div
                      className="flex items-center gap-1.5 shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <span className="h-7 px-2 rounded-[3px] inline-flex items-center bg-[var(--bg-recessed)] border border-[var(--border)] font-mono text-[10px] font-medium uppercase text-[var(--ink-muted)]">
                        {item.sourceFormat}
                      </span>
                      <ArrowRight className="w-3 h-3 text-[var(--ink-dim)]" />
                      <div className="relative">
                        <select
                          value={item.targetFormat}
                          disabled={isConvertingItem}
                          onChange={(e) => onChangeTarget(item.id, e.target.value)}
                          className="hw-key appearance-none h-7 pl-2.5 pr-6 rounded-[3px] font-mono text-[10px] font-semibold uppercase text-[var(--signal)] focus:outline-none cursor-pointer"
                        >
                          {targets.map((fmt) => (
                            <option
                              key={fmt}
                              value={fmt}
                              className="bg-[var(--bg-panel)] text-[var(--ink)]"
                            >
                              {fmt.toUpperCase()}
                            </option>
                          ))}
                        </select>
                        <ChevronDown className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 w-2.5 h-2.5 text-[var(--signal)]" />
                      </div>
                    </div>

                    {/* Tactile keycap actions */}
                    <div
                      className="flex items-center gap-1 shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {isDone && (item.outputPath || item.outputUrl) && (
                        <>
                          {isDesktop && (
                            <button
                              type="button"
                              onClick={() => onOpenItem(item)}
                              className="hw-key h-7 w-7 rounded-[3px] inline-flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink)]"
                              title="Open output"
                            >
                              <ExternalLink className="w-3 h-3" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onRevealItem(item)}
                            className="hw-key h-7 w-7 rounded-[3px] inline-flex items-center justify-center text-[var(--led-green)]"
                            title={isDesktop ? 'Reveal in folder' : 'Download'}
                          >
                            {isDesktop ? (
                              <FolderOpen className="w-3 h-3" />
                            ) : (
                              <Download className="w-3 h-3" />
                            )}
                          </button>
                        </>
                      )}

                      {isConvertingItem && (
                        <button
                          type="button"
                          onClick={() => onCancelItem(item.id)}
                          className="hw-key h-7 w-7 rounded-[3px] inline-flex items-center justify-center text-[var(--led-red)]"
                          title="Abort"
                        >
                          <Ban className="w-3 h-3" />
                        </button>
                      )}

                      {!isConvertingItem && !isDone && (
                        <button
                          type="button"
                          onClick={() => onConvertSingle(item.id)}
                          className="hw-key h-7 w-7 rounded-[3px] inline-flex items-center justify-center text-[var(--ink)] hover:text-[var(--signal)]"
                          title={isError ? 'Retry' : 'Run channel'}
                        >
                          {isError ? (
                            <RotateCw className="w-3 h-3" />
                          ) : (
                            <Play className="w-3 h-3" />
                          )}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => onRemoveItem(item.id)}
                        className="hw-key h-7 w-7 rounded-[3px] inline-flex items-center justify-center text-[var(--ink-dim)] hover:text-[var(--led-red)]"
                        title="Eject"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>

                    {/* Recessed bottom LED progress meter */}
                    {(isConvertingItem || isDone) && (
                      <div className="absolute bottom-0 left-0 right-0 h-[3px] bg-[var(--bg-recessed)]">
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${Math.max(isConvertingItem ? 4 : 0, pct)}%` }}
                          transition={{ duration: 0.18 }}
                          className="h-full"
                          style={{
                            backgroundColor: isDone ? 'var(--led-green)' : 'var(--signal)',
                          }}
                        />
                      </div>
                    )}
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>

          {/* Bottom Console Transport Bar */}
          <div className="h-[52px] px-4 border-t border-[var(--border-strong)] bg-[var(--bg-panel)] flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-1.5 min-w-0 overflow-x-auto">
              <span className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-[var(--ink-dim)] mr-1 shrink-0">
                PATCH ALL
              </span>
              {batchTargets.map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => onChangeAllTarget(fmt)}
                  className="hw-key h-6 px-2 rounded-[3px] font-mono text-[10px] font-medium uppercase text-[var(--ink-muted)] hover:text-[var(--signal)] shrink-0"
                >
                  {fmt}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {doneCount > 0 && (
                <button
                  type="button"
                  onClick={onClearDone}
                  className="hw-key h-8 px-2.5 rounded-[4px] font-mono text-[10px] font-medium uppercase tracking-wider text-[var(--ink-muted)] inline-flex items-center gap-1.5"
                >
                  <Trash2 className="w-3 h-3" />
                  Clear Done
                </button>
              )}

              <button
                type="button"
                onClick={onConvertAll}
                disabled={isConverting || queuedCount === 0}
                className="hw-key-signal h-8 px-4 rounded-[4px] font-mono text-[11px] font-semibold uppercase tracking-[0.1em] inline-flex items-center gap-1.5"
              >
                {isConverting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Processing…
                  </>
                ) : (
                  <>
                    Convert All
                    {queuedCount > 0 && (
                      <span className="tabular opacity-85">
                        [{String(queuedCount).padStart(2, '0')}]
                      </span>
                    )}
                  </>
                )}
              </button>
            </div>
          </div>
        </>
      )}

      {/* Drag-over overlay when queue already has items */}
      <AnimatePresence>
        {isDragging && items.length > 0 && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="pointer-events-none absolute inset-3 rounded-[6px] border-2 border-dashed border-[var(--signal)] bg-[var(--signal-soft)] flex items-center justify-center z-30"
          >
            <div className="hw-lcd px-4 py-2 rounded-[4px] font-mono text-[11px] font-semibold uppercase tracking-[0.12em]">
              + DROP TO LOAD BAY
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
