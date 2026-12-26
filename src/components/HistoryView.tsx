import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  Clock,
  ExternalLink,
  FolderOpen,
  Trash2,
} from 'lucide-react';
import type { HistoryEntry } from '../types';
import { openFile, revealInFolder } from '../lib/bridge';
import { formatBytes } from '../lib/utils';

interface HistoryViewProps {
  entries: HistoryEntry[];
  isDesktop: boolean;
  onClearHistory: () => void;
}

function formatRelativeTime(timestamp: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 60) return 'NOW';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}M AGO`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}H AGO`;
  return new Date(timestamp).toLocaleDateString();
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  entries,
  isDesktop,
  onClearHistory,
}) => {
  return (
    <div className="flex-1 min-w-0 h-full flex flex-col overflow-hidden bg-[var(--bg-chassis)]">
      <div className="h-10 px-4 border-b border-[var(--border)] bg-[var(--bg-panel)]/70 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5">
          <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[var(--ink)]">
            04 / EVENT LOG
          </span>
          <span className="tabular font-mono text-[10px] px-1.5 py-0.5 rounded-[3px] bg-[var(--bg-recessed)] border border-[var(--border)] text-[var(--ink-muted)]">
            {String(entries.length).padStart(2, '0')}
          </span>
        </div>

        {entries.length > 0 && (
          <button
            type="button"
            onClick={onClearHistory}
            className="hw-key h-[26px] px-2.5 rounded-[4px] font-mono text-[10px] uppercase tracking-wider text-[var(--led-red)] inline-flex items-center gap-1"
          >
            <Trash2 className="w-3 h-3" />
            Purge
          </button>
        )}
      </div>

      {entries.length === 0 ? (
        <div className="flex-1 p-5 flex items-center justify-center">
          <div className="w-full h-full rounded-[8px] border border-[var(--border)] bg-[var(--bg-recessed)]/45 flex flex-col items-center justify-center text-center p-8">
            <div className="w-11 h-11 rounded-[6px] bg-[var(--bg-panel)] border border-[var(--border-strong)] shadow-[0_2px_0_var(--border)] flex items-center justify-center mb-3.5">
              <Clock className="w-5 h-5 text-[var(--ink-dim)]" />
            </div>
            <h2 className="text-[16px] font-bold text-[var(--ink)]">Log empty</h2>
            <p className="mt-1 font-mono text-[10.5px] uppercase tracking-[0.08em] text-[var(--ink-muted)]">
              Completed jobs are stored locally on device
            </p>
          </div>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
          <AnimatePresence initial={false}>
            {entries.map((entry) => {
              const isDone = entry.status === 'done';
              return (
                <motion.div
                  key={entry.id}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="rounded-[5px] bg-[var(--bg-panel)] border border-[var(--border)] px-3 py-2.5 flex items-center gap-3"
                >
                  <span className={`hw-led ${isDone ? 'hw-led-green' : 'hw-led-red'}`} />

                  <div className="min-w-0 flex-1">
                    <p className="text-[12.5px] font-semibold text-[var(--ink)] truncate">
                      {entry.outputName}
                    </p>
                    <div className="flex items-center gap-2 font-mono text-[10px] text-[var(--ink-muted)] tabular mt-0.5">
                      <span className="truncate max-w-[180px]">{entry.inputName}</span>
                      <span>·</span>
                      <span>{formatRelativeTime(entry.createdAt)}</span>
                      {entry.outputSize && entry.outputSize > 0 && (
                        <>
                          <span>·</span>
                          <span>{formatBytes(entry.outputSize)}</span>
                        </>
                      )}
                      {!isDone && entry.error && (
                        <span className="text-[var(--led-red)] truncate max-w-[200px]">
                          ERR: {entry.error}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="hidden sm:flex items-center gap-1 shrink-0 font-mono text-[10px] uppercase">
                    <span className="px-2 py-0.5 rounded-[3px] bg-[var(--bg-recessed)] border border-[var(--border)] text-[var(--ink-muted)]">
                      {entry.sourceFormat}
                    </span>
                    <ArrowRight className="w-3 h-3 text-[var(--ink-dim)]" />
                    <span className="px-2 py-0.5 rounded-[3px] bg-[var(--signal-soft)] border border-[var(--signal)]/50 text-[var(--signal)] font-semibold">
                      {entry.targetFormat}
                    </span>
                  </div>

                  {isDone && entry.outputPath && isDesktop && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => void openFile(entry.outputPath!)}
                        className="hw-key h-7 px-2 rounded-[3px] font-mono text-[9.5px] uppercase inline-flex items-center gap-1"
                        title="Open file"
                      >
                        <ExternalLink className="w-3 h-3" />
                        Open
                      </button>
                      <button
                        type="button"
                        onClick={() => void revealInFolder(entry.outputPath!)}
                        className="hw-key h-7 w-7 rounded-[3px] inline-flex items-center justify-center text-[var(--led-green)]"
                        title="Show in folder"
                      >
                        <FolderOpen className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
};
