import React from 'react';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowRight,
  Ban,
  CheckCircle2,
  ChevronDown,
  Download,
  FileText,
  Film,
  FolderOpen,
  Image as ImageIcon,
  Loader2,
  Music,
  Play,
  RotateCw,
  X,
} from 'lucide-react';
import type { FileItem, FormatCategory } from '../types';
import { CATEGORY_COLORS, getSuggestedTargets } from '../formats';
import { formatBytes, formatDuration } from '../lib/utils';

interface FileCardProps {
  item: FileItem;
  isTauri: boolean;
  onChangeTarget: (id: string, format: string) => void;
  onConvertSingle: (id: string) => void;
  onCancel: (id: string) => void;
  onRevealOrDownload: (item: FileItem) => void;
  onRemove: (id: string) => void;
}

const CATEGORY_ICON: Record<FormatCategory, React.FC<{ className?: string }>> = {
  image: ImageIcon,
  pdf: FileText,
  audio: Music,
  video: Film,
};

export const FileCard: React.FC<FileCardProps> = ({
  item,
  isTauri,
  onChangeTarget,
  onConvertSingle,
  onCancel,
  onRevealOrDownload,
  onRemove,
}) => {
  const catTheme = CATEGORY_COLORS[item.category];
  const Icon = CATEGORY_ICON[item.category];
  const targets = getSuggestedTargets(item.sourceFormat);
  const progressPct = Math.round(item.progress);

  const isConverting = item.status === 'converting';
  const isDone = item.status === 'done';
  const isError = item.status === 'error';
  const isCancelled = item.status === 'cancelled';

  const statusBadge = (() => {
    if (isConverting) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)]">
          <Loader2 className="w-2.5 h-2.5 animate-spin" />
          {progressPct}%
        </span>
      );
    }
    if (isDone) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/12 text-emerald-400 border border-emerald-500/30">
          <CheckCircle2 className="w-2.5 h-2.5" />
          Done
        </span>
      );
    }
    if (isError) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-500/12 text-rose-400 border border-rose-500/30">
          <AlertCircle className="w-2.5 h-2.5" />
          Error
        </span>
      );
    }
    if (isCancelled) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--bg-elevated)] text-[var(--text-tertiary)] border border-[var(--border-subtle)]">
          <Ban className="w-2.5 h-2.5" />
          Cancelled
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-[var(--bg-elevated)] text-[var(--text-secondary)] border border-[var(--border-subtle)]">
        Queued
      </span>
    );
  })();

  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 12, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, x: -16, scale: 0.97 }}
      transition={{ type: 'spring', stiffness: 380, damping: 32 }}
      className={`relative rounded-2xl alloy-glass px-3.5 py-3 overflow-hidden transition-colors ${
        isError ? 'border-rose-500/35' : isDone ? 'border-emerald-500/25' : ''
      }`}
    >
      <div className="flex flex-wrap sm:flex-nowrap items-center gap-3">
        {/* Thumbnail / icon */}
        <div
          className={`relative w-11 h-11 rounded-xl shrink-0 overflow-hidden flex items-center justify-center border ${catTheme.bgClass} ${catTheme.borderClass}`}
        >
          {item.thumbnailUrl ? (
            <img
              src={item.thumbnailUrl}
              alt=""
              className="w-full h-full object-cover"
              loading="lazy"
            />
          ) : (
            <Icon className={`w-5 h-5 ${catTheme.textClass}`} />
          )}
        </div>

        {/* File info */}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 min-w-0">
            <p className="text-sm font-medium text-[var(--text-primary)] truncate">
              {item.name}
            </p>
            {statusBadge}
          </div>

          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[var(--text-secondary)]">
            {item.size > 0 && <span>{formatBytes(item.size)}</span>}
            {isDone && item.outputSize && item.outputSize > 0 && (
              <span className="text-emerald-400">
                → {formatBytes(item.outputSize)}
              </span>
            )}
            {isConverting && (
              <span className="text-[var(--accent)]">
                {item.stage || 'Converting…'}
                {typeof item.etaSeconds === 'number' && item.etaSeconds > 0
                  ? ` · ETA ${formatDuration(item.etaSeconds)}`
                  : ''}
              </span>
            )}
            {isError && item.error && (
              <span className="text-rose-400 truncate max-w-md" title={item.error}>
                {item.error}
              </span>
            )}
          </div>
        </div>

        {/* Format conversion selector */}
        <div className="flex items-center gap-1.5 shrink-0 ml-auto sm:ml-0">
          <span className="inline-flex items-center h-7 px-2 rounded-lg text-[10.5px] font-mono font-semibold uppercase tracking-wide bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
            {item.sourceFormat}
          </span>

          <motion.span
            animate={isConverting ? { x: [0, 3, 0] } : { x: 0 }}
            transition={isConverting ? { repeat: Infinity, duration: 0.9 } : { duration: 0.2 }}
            className="inline-flex text-[var(--text-tertiary)]"
          >
            <ArrowRight className="w-3.5 h-3.5" />
          </motion.span>

          <div className="relative">
            <select
              value={item.targetFormat}
              disabled={isConverting}
              onChange={(e) => onChangeTarget(item.id, e.target.value)}
              aria-label={`Target format for ${item.name}`}
              className="appearance-none h-7 pl-2.5 pr-6 rounded-lg text-[10.5px] font-mono font-semibold uppercase tracking-wide bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)] disabled:opacity-50 cursor-pointer"
            >
              {targets.map((fmt) => (
                <option
                  key={fmt}
                  value={fmt}
                  className="bg-[#141922] text-[#e2e8f0] uppercase"
                >
                  {fmt.toUpperCase()}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 w-3 h-3 text-[var(--accent)]" />
          </div>
        </div>

        {/* Action buttons */}
        <div className="flex items-center gap-1 shrink-0">
          {isDone && (item.outputPath || item.outputUrl) && (
            <button
              type="button"
              onClick={() => onRevealOrDownload(item)}
              className="h-7 px-2.5 rounded-lg inline-flex items-center gap-1.5 text-[11px] font-semibold bg-emerald-500/12 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/20 transition-colors"
              title={isTauri ? 'Reveal converted file in folder' : 'Download converted file'}
            >
              {isTauri ? (
                <>
                  <FolderOpen className="w-3 h-3" />
                  <span className="hidden md:inline">Reveal</span>
                </>
              ) : (
                <>
                  <Download className="w-3 h-3" />
                  <span className="hidden md:inline">Download</span>
                </>
              )}
            </button>
          )}

          {isConverting && (
            <button
              type="button"
              onClick={() => onCancel(item.id)}
              className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-[var(--text-secondary)] hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
              title="Cancel conversion"
              aria-label={`Cancel ${item.name}`}
            >
              <Ban className="w-3.5 h-3.5" />
            </button>
          )}

          {!isConverting && !isDone && (
            <button
              type="button"
              onClick={() => onConvertSingle(item.id)}
              className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--accent)] hover:bg-[var(--accent-soft)] transition-colors"
              title={isError ? 'Retry conversion' : 'Convert this file'}
              aria-label={`${isError ? 'Retry' : 'Convert'} ${item.name}`}
            >
              {isError ? (
                <RotateCw className="w-3.5 h-3.5" />
              ) : (
                <Play className="w-3.5 h-3.5" />
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => onRemove(item.id)}
            className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-[var(--text-tertiary)] hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
            title="Remove from queue"
            aria-label={`Remove ${item.name}`}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Bottom progress bar */}
      {(isConverting || isDone) && (
        <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-[var(--bg-elevated)]">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${Math.max(isConverting ? 4 : 0, progressPct)}%` }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
            className="h-full"
            style={{
              background: isDone
                ? 'linear-gradient(90deg, #10b981, #34d399)'
                : 'linear-gradient(90deg, #f59e0b, #fb923c)',
            }}
          />
        </div>
      )}
    </motion.article>
  );
};
