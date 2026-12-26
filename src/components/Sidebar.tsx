import React from 'react';
import { motion } from 'framer-motion';
import {
  ArrowLeftRight,
  Clock,
  FileStack,
  Folder,
  FolderOpen,
  Sparkles,
} from 'lucide-react';
import type { AppView, EnvironmentStatus, OutputMode } from '../types';
import { DotMatrixDisplay } from './DotMatrixDisplay';

interface SidebarProps {
  activeView: AppView;
  onChangeView: (view: AppView) => void;
  queueCount: number;
  imageCount: number;
  historyCount: number;
  isConverting?: boolean;
  outputMode: OutputMode;
  customOutputDir: string;
  onSelectSameFolder: () => void;
  onSelectCustomFolder: () => void;
  env: EnvironmentStatus;
  runtime: 'electron' | 'tauri' | 'browser';
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeView,
  onChangeView,
  queueCount,
  imageCount,
  historyCount,
  isConverting = false,
  outputMode,
  customOutputDir,
  onSelectSameFolder,
  onSelectCustomFolder,
  env,
  runtime,
}) => {
  const navItems: Array<{
    id: AppView;
    code: string;
    label: string;
    icon: React.FC<{ className?: string }>;
    badge?: number;
  }> = [
    {
      id: 'convert',
      code: '01',
      label: 'CONVERT',
      icon: ArrowLeftRight,
      badge: queueCount > 0 ? queueCount : undefined,
    },
    {
      id: 'merge',
      code: '02',
      label: 'MERGE',
      icon: FileStack,
      badge: imageCount > 0 ? imageCount : undefined,
    },
    {
      id: 'presets',
      code: '03',
      label: 'PRESETS',
      icon: Sparkles,
    },
    {
      id: 'history',
      code: '04',
      label: 'LOG',
      icon: Clock,
      badge: historyCount > 0 ? historyCount : undefined,
    },
  ];

  const customLabel = customOutputDir
    ? customOutputDir.split(/[/\\]/).filter(Boolean).pop() ?? customOutputDir
    : 'SET FOLDER…';

  return (
    <aside className="w-[216px] shrink-0 h-full bg-[var(--bg-panel)] border-r border-[var(--border-strong)] flex flex-col justify-between">
      <div>
        {/* Live interactive LED dot-matrix readout */}
        <div className="px-3 pt-3 pb-2.5 border-b border-[var(--border)]">
          <div className="mb-2">
            <DotMatrixDisplay isConverting={isConverting} queueCount={queueCount} />
          </div>
          <div className="flex items-center justify-between font-mono text-[9.5px] uppercase tracking-[0.14em] text-[var(--ink-dim)]">
            <span>UNIT: AL-01</span>
            <span className="inline-flex items-center gap-1">
              <span className={`hw-led ${isConverting ? 'hw-led-amber animate-pulse' : 'hw-led-green'}`} />
              {isConverting ? 'RUN' : 'PWR'}
            </span>
          </div>
        </div>

        {/* Module selector buttons */}
        <nav className="p-2.5 space-y-1.5" aria-label="Module navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeView(item.id)}
                className={`group relative w-full h-10 px-2.5 rounded-[5px] flex items-center justify-between gap-2 transition-all ${
                  active
                    ? 'bg-[var(--bg-recessed)] border border-[var(--border-strong)] shadow-[inset_0_1px_2px_rgba(0,0,0,0.1)] text-[var(--ink)]'
                    : 'bg-transparent border border-transparent hover:bg-[var(--bg-hover)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="hw-nav-indicator"
                    transition={{ type: 'spring', stiffness: 520, damping: 32 }}
                    className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-[2px] bg-[var(--signal)]"
                  />
                )}

                <span className="flex items-center gap-2 min-w-0 pl-1">
                  <span
                    className={`hw-led ${active ? 'hw-led-signal' : 'hw-led-off'}`}
                  />
                  <Icon className="w-3.5 h-3.5 shrink-0 opacity-80" />
                  <span className="flex flex-col items-start leading-none">
                    <span className="font-mono text-[8.5px] tracking-[0.14em] text-[var(--ink-dim)]">
                      {item.code}
                    </span>
                    <span className="font-mono text-[11px] font-semibold tracking-[0.06em] mt-0.5">
                      {item.label}
                    </span>
                  </span>
                </span>

                {typeof item.badge === 'number' && (
                  <span className="tabular font-mono text-[10px] font-semibold min-w-[20px] h-[18px] px-1 rounded-[3px] bg-[var(--bg-lcd)] text-[var(--lcd-text)] inline-flex items-center justify-center">
                    {String(item.badge).padStart(2, '0')}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Destination & Telemetry Rail */}
      <div className="p-2.5 border-t border-[var(--border)] space-y-2.5 bg-[var(--bg-chassis)]/45">
        <div>
          <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-[var(--ink-dim)] mb-1.5 px-0.5">
            OUT / DESTINATION
          </p>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={onSelectSameFolder}
              className={`h-7 px-2 rounded-[4px] font-mono text-[10px] font-medium uppercase tracking-wider inline-flex items-center justify-center gap-1 transition-all ${
                outputMode === 'same'
                  ? 'bg-[var(--bg-recessed)] border border-[var(--border-strong)] text-[var(--ink)] shadow-[inset_0_1px_2px_rgba(0,0,0,0.12)]'
                  : 'hw-key text-[var(--ink-muted)]'
              }`}
              title="Save next to source file"
            >
              <Folder className="w-3 h-3" />
              Same
            </button>
            <button
              type="button"
              onClick={onSelectCustomFolder}
              className={`h-7 px-2 rounded-[4px] font-mono text-[10px] font-medium uppercase tracking-wider inline-flex items-center justify-center gap-1 transition-all ${
                outputMode === 'custom'
                  ? 'bg-[var(--signal-soft)] border border-[var(--signal)] text-[var(--signal)]'
                  : 'hw-key text-[var(--ink-muted)]'
              }`}
              title={customOutputDir || 'Select custom output directory'}
            >
              <FolderOpen className="w-3 h-3" />
              Dir
            </button>
          </div>

          {outputMode === 'custom' && (
            <button
              type="button"
              onClick={onSelectCustomFolder}
              className="mt-1.5 w-full h-6 px-2 rounded-[3px] bg-[var(--bg-recessed)] border border-[var(--border)] text-left font-mono text-[9.5px] text-[var(--ink-muted)] hover:text-[var(--ink)] truncate"
              title={customOutputDir}
            >
              /{customLabel}
            </button>
          )}
        </div>

        <div className="pt-2 border-t border-[var(--border)] flex items-center justify-between font-mono text-[9.5px] text-[var(--ink-dim)]">
          <span className="inline-flex items-center gap-1.5 uppercase">
            <span className={`hw-led ${env.ffmpegFound ? 'hw-led-green' : 'hw-led-amber'}`} />
            {runtime === 'electron' ? 'PC.EXE' : runtime.toUpperCase()}
          </span>
          <span className="uppercase tracking-wider">100% LOCAL</span>
        </div>
      </div>
    </aside>
  );
};
