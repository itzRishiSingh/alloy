import React, { useMemo } from 'react';
import { motion } from 'framer-motion';
import {
  FileStack,
  Loader2,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { FileItem, TuningOptions } from '../types';
import { getSuggestedTargets } from '../formats';

interface BatchBarProps {
  items: FileItem[];
  tuning: TuningOptions;
  tuningOpen: boolean;
  isConverting: boolean;
  stats: {
    total: number;
    queued: number;
    converting: number;
    done: number;
    imageCount: number;
  };
  onSetAllTarget: (format: string) => void;
  onToggleMergeToPdf: () => void;
  onToggleTuning: () => void;
  onConvertAll: () => void;
  onClearCompleted: () => void;
}

export const BatchBar: React.FC<BatchBarProps> = ({
  items,
  tuning,
  tuningOpen,
  isConverting,
  stats,
  onSetAllTarget,
  onToggleMergeToPdf,
  onToggleTuning,
  onConvertAll,
  onClearCompleted,
}) => {
  // Smart "Convert all to" options based on common/union targets of queued files
  const batchTargetOptions = useMemo(() => {
    if (items.length === 0) return [];
    const counts = new Map<string, number>();
    for (const item of items) {
      const targets = getSuggestedTargets(item.sourceFormat);
      for (const fmt of targets) {
        counts.set(fmt, (counts.get(fmt) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([fmt]) => fmt);
  }, [items]);

  const activeCommonTarget = useMemo(() => {
    if (items.length === 0) return '';
    const first = items[0].targetFormat;
    return items.every((i) => i.targetFormat === first) ? first : '';
  }, [items]);

  const canMerge = stats.imageCount >= 2;
  const hasActionable = canMerge && tuning.mergeToPdf ? true : stats.queued > 0;

  return (
    <motion.div
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ type: 'spring', stiffness: 360, damping: 30 }}
      className="rounded-2xl alloy-glass px-4 py-3 flex flex-wrap items-center justify-between gap-3"
    >
      {/* Left: count + convert-all-to pills */}
      <div className="flex flex-wrap items-center gap-3 min-w-0">
        <div className="flex items-center gap-2 shrink-0">
          <span className="inline-flex items-center justify-center min-w-[24px] h-6 px-1.5 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)]">
            {stats.total}
          </span>
          <span className="text-xs text-[var(--text-secondary)]">
            {stats.total === 1 ? 'file' : 'files'}
            {stats.done > 0 && (
              <span className="text-emerald-400 ml-1.5">· {stats.done} done</span>
            )}
          </span>
        </div>

        {batchTargetOptions.length > 0 && !(canMerge && tuning.mergeToPdf) && (
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[11px] text-[var(--text-tertiary)] mr-0.5 hidden sm:inline">
              Convert all to
            </span>
            {batchTargetOptions.map((fmt) => {
              const isActive = activeCommonTarget === fmt;
              return (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => onSetAllTarget(fmt)}
                  className={`relative h-6 px-2.5 rounded-full text-[11px] font-semibold uppercase tracking-wide border transition-all ${
                    isActive
                      ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent)]'
                      : 'bg-[var(--bg-elevated)]/60 border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  {fmt}
                </button>
              );
            })}
          </div>
        )}

        {canMerge && (
          <button
            type="button"
            onClick={onToggleMergeToPdf}
            className={`h-7 px-2.5 rounded-full inline-flex items-center gap-1.5 text-[11px] font-semibold border transition-all ${
              tuning.mergeToPdf
                ? 'bg-rose-500/15 border-rose-500/40 text-rose-400'
                : 'bg-[var(--bg-elevated)]/60 border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
            }`}
            title="Combine all queued images into a single PDF document"
          >
            <FileStack className="w-3.5 h-3.5" />
            Merge images → PDF
          </button>
        )}
      </div>

      {/* Right: Tuning, Clear Completed, Convert All */}
      <div className="flex items-center gap-2 ml-auto shrink-0">
        <button
          type="button"
          onClick={onToggleTuning}
          className={`h-8 px-3 rounded-xl inline-flex items-center gap-1.5 text-xs font-medium border transition-colors ${
            tuningOpen
              ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent)]'
              : 'bg-[var(--bg-elevated)]/70 border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-[var(--border-strong)]'
          }`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span>Tuning</span>
        </button>

        {stats.done > 0 && (
          <button
            type="button"
            onClick={onClearCompleted}
            className="h-8 px-2.5 rounded-xl inline-flex items-center gap-1.5 text-xs font-medium bg-[var(--bg-elevated)]/60 border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors"
            title="Remove completed files from the queue"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Clear Completed</span>
          </button>
        )}

        <button
          type="button"
          onClick={onConvertAll}
          disabled={isConverting || !hasActionable}
          className="h-8 px-4 rounded-xl alloy-amber-btn inline-flex items-center gap-1.5 text-xs tracking-wide"
        >
          {isConverting ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Converting…</span>
            </>
          ) : canMerge && tuning.mergeToPdf ? (
            <>
              <FileStack className="w-3.5 h-3.5" />
              <span>Merge to PDF</span>
            </>
          ) : (
            <>
              <Sparkles className="w-3.5 h-3.5" />
              <span>Convert All</span>
            </>
          )}
        </button>
      </div>
    </motion.div>
  );
};
