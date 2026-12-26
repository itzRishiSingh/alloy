import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Minus, Moon, RefreshCw, Square, Sun, X } from 'lucide-react';
import type { AppView, EnvironmentStatus } from '../types';
import type { Theme } from '../hooks/useTheme';
import {
  onWindowMaximizedChange,
  windowClose,
  windowIsMaximized,
  windowMaximize,
  windowMinimize,
} from '../lib/bridge';
import { AlloyLogo } from './AlloyLogo';

interface TitleBarProps {
  activeView: AppView;
  queueCount: number;
  theme: Theme;
  onToggleTheme: () => void;
  env: EnvironmentStatus;
  runtime: 'electron' | 'tauri' | 'browser';
  checkingEnv: boolean;
  onRefreshEnv: () => void;
}

const VIEW_CODES: Record<AppView, string> = {
  convert: '01 / CONVERT',
  merge: '02 / MERGE',
  presets: '03 / PRESETS',
  history: '04 / LOG',
};

export const TitleBar: React.FC<TitleBarProps> = ({
  activeView,
  queueCount,
  theme,
  onToggleTheme,
  env,
  runtime,
  checkingEnv,
  onRefreshEnv,
}) => {
  const [isMaximized, setIsMaximized] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  const statusRef = useRef<HTMLDivElement>(null);

  const isElectron = runtime === 'electron';

  useEffect(() => {
    if (!isElectron) return;
    let active = true;
    void windowIsMaximized().then((max) => {
      if (active) setIsMaximized(max);
    });
    const unsub = onWindowMaximizedChange((max) => setIsMaximized(max));
    return () => {
      active = false;
      unsub();
    };
  }, [isElectron]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (statusRef.current && !statusRef.current.contains(e.target as Node)) {
        setStatusOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  const ffmpegShort = env.ffmpegVersion
    ? env.ffmpegVersion.split('-')[0].slice(0, 6)
    : env.ffmpegFound
      ? 'ON'
      : 'OFF';
  const qFormatted = String(queueCount).padStart(2, '0');

  return (
    <header className="app-drag h-[42px] shrink-0 flex items-center justify-between pl-3 pr-0 bg-[var(--bg-panel)] border-b border-[var(--border-strong)] select-none relative z-40">
      {/* Left: Hardware Brand Mark + Model Label */}
      <div className="flex items-center gap-2.5 min-w-0">
        <AlloyLogo className="w-5 h-5 shrink-0" />
        <span className="text-[13px] font-bold tracking-[0.06em] uppercase text-[var(--ink)]">
          Alloy
        </span>
        <span className="hidden sm:inline font-mono text-[10px] tracking-[0.14em] text-[var(--ink-dim)] border-l border-[var(--border)] pl-2.5">
          {VIEW_CODES[activeView]}
        </span>
      </div>

      {/* Center: Authentic Recessed OLED/LCD Dot-Matrix Status Readout */}
      <div
        ref={statusRef}
        className="app-no-drag relative flex items-center"
      >
        <button
          type="button"
          onClick={() => setStatusOpen((v) => !v)}
          className="hw-lcd h-[27px] px-3 rounded-[4px] inline-flex items-center gap-2.5 text-[10px] font-medium tracking-[0.09em] uppercase hover:brightness-110 transition-[filter] cursor-pointer"
          title="Inspect local engine status"
        >
          {/* Mini live LCD signal matrix */}
          <span className="inline-flex items-end gap-[2px] h-[11px] pr-1 border-r border-[var(--lcd-dim)]/40" aria-hidden="true">
            <span className="w-[2px] h-[5px] bg-[var(--lcd-text)] hw-lcd-bar" style={{ animationDelay: '0ms' }} />
            <span className="w-[2px] h-[9px] bg-[var(--lcd-text)] hw-lcd-bar" style={{ animationDelay: '220ms' }} />
            <span className="w-[2px] h-[7px] bg-[#F2541B] hw-lcd-bar" style={{ animationDelay: '440ms' }} />
            <span className="w-[2px] h-[11px] bg-[var(--lcd-text)] hw-lcd-bar" style={{ animationDelay: '660ms' }} />
          </span>

          <span className="inline-flex items-center gap-1.5">
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                env.ffmpegFound
                  ? 'bg-[#4ADE80] shadow-[0_0_6px_rgba(74,222,128,0.8)]'
                  : 'bg-[#F2541B] shadow-[0_0_6px_rgba(242,84,27,0.8)]'
              }`}
            />
            <span className="text-[var(--lcd-dim)]">FFM:</span>
            <span className="tabular text-[var(--lcd-text)]">{ffmpegShort}</span>
          </span>

          <span className="text-[var(--lcd-dim)] opacity-45">·</span>

          <span>
            <span className="text-[var(--lcd-dim)]">PDF:</span>
            <span
              className={
                env.pdfEngineFound ? 'text-[var(--lcd-text)]' : 'text-[#F2541B]'
              }
            >
              {env.pdfEngineFound ? 'RDY' : 'N/A'}
            </span>
          </span>

          <span className="text-[var(--lcd-dim)] opacity-45">·</span>

          <span>
            <span className="text-[var(--lcd-dim)]">Q:</span>
            <span className="tabular text-[#F2541B] font-semibold" style={{ textShadow: '0 0 6px rgba(242,84,27,0.55)' }}>
              {qFormatted}
            </span>
          </span>

          <span className="hidden lg:inline text-[var(--lcd-dim)] opacity-45">·</span>

          <span className="hidden lg:inline text-[var(--lcd-text)]">OFFLINE</span>
        </button>

        <AnimatePresence>
          {statusOpen && (
            <motion.div
              initial={{ opacity: 0, y: 4, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 2, scale: 0.98 }}
              transition={{ type: 'spring', stiffness: 540, damping: 34 }}
              className="absolute left-1/2 -translate-x-1/2 top-[34px] w-72 rounded-[6px] hw-popover p-3.5 z-50"
            >
              <div className="flex items-center justify-between mb-2.5">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--ink-muted)]">
                  DIAG / ENGINE
                </span>
                <button
                  type="button"
                  onClick={() => void onRefreshEnv()}
                  disabled={checkingEnv}
                  className="hw-key h-6 px-2 rounded-[3px] font-mono text-[9.5px] uppercase tracking-wider inline-flex items-center gap-1"
                >
                  <RefreshCw className={`w-2.5 h-2.5 ${checkingEnv ? 'animate-spin' : ''}`} />
                  Scan
                </button>
              </div>

              <div className="space-y-1.5 font-mono text-[10.5px]">
                <div className="flex items-center justify-between px-2.5 py-1.5 rounded-[3px] bg-[var(--bg-recessed)] border border-[var(--border)]">
                  <span className="text-[var(--ink-muted)]">RUNTIME</span>
                  <span className="text-[var(--ink)] uppercase font-medium">
                    {runtime}
                  </span>
                </div>
                <div className="flex items-center justify-between px-2.5 py-1.5 rounded-[3px] bg-[var(--bg-recessed)] border border-[var(--border)]">
                  <span className="text-[var(--ink-muted)]">FFMPEG</span>
                  <span className="inline-flex items-center gap-1.5 text-[var(--ink)]">
                    <span
                      className={`hw-led ${env.ffmpegFound ? 'hw-led-green' : 'hw-led-red'}`}
                    />
                    {env.ffmpegFound ? ffmpegShort : 'MISSING'}
                  </span>
                </div>
                <div className="flex items-center justify-between px-2.5 py-1.5 rounded-[3px] bg-[var(--bg-recessed)] border border-[var(--border)]">
                  <span className="text-[var(--ink-muted)]">PDFTOPPM</span>
                  <span className="inline-flex items-center gap-1.5 text-[var(--ink)]">
                    <span
                      className={`hw-led ${env.pdfEngineFound ? 'hw-led-green' : 'hw-led-off'}`}
                    />
                    {env.pdfEngineFound ? 'READY' : 'N/A'}
                  </span>
                </div>
              </div>

              <p className="mt-2.5 text-[10.5px] text-[var(--ink-muted)] leading-snug">
                Zero network calls. All signal processing runs strictly on local hardware.
              </p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Right: Chassis Theme Switch + Window Controls */}
      <div className="app-no-drag flex items-center h-full">
        <button
          type="button"
          onClick={onToggleTheme}
          className="hw-key h-[26px] px-2 mr-2 rounded-[4px] inline-flex items-center gap-1.5 font-mono text-[9.5px] font-medium uppercase tracking-[0.08em]"
          aria-label={`Switch to ${theme === 'light' ? 'Charcoal TX-6 dark' : 'Cream Stone light'} chassis`}
          title={theme === 'light' ? 'TX-6 Charcoal Edition' : 'Stone Cream Edition'}
        >
          {theme === 'light' ? (
            <>
              <Moon className="w-3 h-3" />
              <span className="hidden sm:inline">TX-6</span>
            </>
          ) : (
            <>
              <Sun className="w-3 h-3" />
              <span className="hidden sm:inline">Cream</span>
            </>
          )}
        </button>

        {isElectron && (
          <div className="flex items-center h-full border-l border-[var(--border)]">
            <button
              type="button"
              onClick={() => windowMinimize()}
              className="w-10 h-full inline-flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--bg-hover)] transition-colors"
              aria-label="Minimize window"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                void windowMaximize().then((max) => setIsMaximized(max));
              }}
              className="w-10 h-full inline-flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--bg-hover)] transition-colors"
              aria-label={isMaximized ? 'Restore window' : 'Maximize window'}
            >
              {isMaximized ? (
                <span className="relative w-2.5 h-2.5 inline-block">
                  <span className="absolute right-0 top-0 w-2 h-2 border border-current" />
                  <span className="absolute left-0 bottom-0 w-2 h-2 border border-current bg-[var(--bg-panel)]" />
                </span>
              ) : (
                <Square className="w-2.5 h-2.5" />
              )}
            </button>
            <button
              type="button"
              onClick={() => windowClose()}
              className="w-10 h-full inline-flex items-center justify-center text-[var(--ink-muted)] hover:text-white hover:bg-[#F2541B] transition-colors"
              aria-label="Close window"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    </header>
  );
};
