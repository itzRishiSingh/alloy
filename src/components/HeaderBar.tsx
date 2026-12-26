import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  Copy,
  Folder,
  FolderOpen,
  Moon,
  RefreshCw,
  Sun,
  Terminal,
} from 'lucide-react';
import type { EnvironmentStatus, OutputMode } from '../types';
import type { Theme } from '../hooks/useTheme';
import { AlloyLogo } from './AlloyLogo';

interface HeaderBarProps {
  theme: Theme;
  onToggleTheme: () => void;
  env: EnvironmentStatus;
  checkingEnv: boolean;
  onRefreshEnv: () => void;
  outputMode: OutputMode;
  customOutputDir: string;
  onChangeOutputMode: (mode: OutputMode) => void;
  onChangeCustomOutputDir: (dir: string) => void;
}

const FFMPEG_COMMANDS = [
  { label: 'Windows (winget)', cmd: 'winget install Gyan.FFmpeg' },
  { label: 'macOS (Homebrew)', cmd: 'brew install ffmpeg' },
  { label: 'Linux (apt)', cmd: 'sudo apt install ffmpeg' },
];

export const HeaderBar: React.FC<HeaderBarProps> = ({
  theme,
  onToggleTheme,
  env,
  checkingEnv,
  onRefreshEnv,
  outputMode,
  customOutputDir,
  onChangeOutputMode,
  onChangeCustomOutputDir,
}) => {
  const [ffmpegPopoverOpen, setFfmpegPopoverOpen] = useState(false);
  const [folderPopoverOpen, setFolderPopoverOpen] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);

  const ffmpegRef = useRef<HTMLDivElement>(null);
  const folderRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (ffmpegRef.current && !ffmpegRef.current.contains(target)) {
        setFfmpegPopoverOpen(false);
      }
      if (folderRef.current && !folderRef.current.contains(target)) {
        setFolderPopoverOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, []);

  const handleCopyCommand = async (cmd: string) => {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedCmd(cmd);
      window.setTimeout(() => setCopiedCmd(null), 1600);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  };

  const handleSelectCustomFolder = async () => {
    if (env.isTauri) {
      try {
        const { open } = await import('@tauri-apps/plugin-dialog');
        const selected = await open({ directory: true, multiple: false });
        if (typeof selected === 'string' && selected.trim()) {
          onChangeCustomOutputDir(selected);
          onChangeOutputMode('custom');
        }
        return;
      } catch {
        // Fallback to manual popover input
      }
    }
    onChangeOutputMode('custom');
    setFolderPopoverOpen(true);
  };

  const shortDir = customOutputDir
    ? customOutputDir.split(/[/\\]/).filter(Boolean).pop() ?? customOutputDir
    : 'Custom';

  return (
    <header className="relative z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-glass)] backdrop-blur-xl">
      <div className="max-w-5xl mx-auto px-5 h-16 flex items-center justify-between gap-3">
        {/* Brand */}
        <div className="flex items-center gap-3 min-w-0">
          <div className="relative shrink-0">
            <AlloyLogo className="w-9 h-9 drop-shadow-[0_2px_10px_rgba(245,158,11,0.22)]" />
          </div>
          <div className="flex items-center gap-2 min-w-0">
            <h1 className="text-lg font-bold tracking-[0.18em] text-[var(--text-primary)] leading-none select-none">
              ALLOY
            </h1>
            <span className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded-md text-[9px] font-semibold tracking-[0.16em] uppercase border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]">
              Offline
            </span>
          </div>
        </div>

        {/* Right controls */}
        <div className="flex items-center gap-2 shrink-0">
          {/* FFmpeg status pill */}
          <div ref={ffmpegRef} className="relative">
            <button
              type="button"
              onClick={() => setFfmpegPopoverOpen((v) => !v)}
              className="h-8 px-2.5 rounded-full alloy-glass inline-flex items-center gap-2 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors"
              title={
                env.ffmpegFound
                  ? `FFmpeg detected${env.ffmpegVersion ? ` (${env.ffmpegVersion})` : ''}`
                  : 'FFmpeg status & setup'
              }
            >
              <span className="relative flex h-2 w-2">
                {env.ffmpegFound ? (
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.75)]" />
                ) : (
                  <>
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-60" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-400" />
                  </>
                )}
              </span>
              <span className="hidden md:inline">FFmpeg</span>
              <span className="text-[10px] text-[var(--text-secondary)]">
                {env.ffmpegFound ? 'Ready' : env.isTauri ? 'Missing' : 'Desktop'}
              </span>
            </button>

            <AnimatePresence>
              {ffmpegPopoverOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 6, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 4, scale: 0.97 }}
                  transition={{ duration: 0.16, ease: 'easeOut' }}
                  className="absolute right-0 mt-2 w-80 rounded-2xl alloy-panel p-4 z-50"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                        <Terminal className="w-3.5 h-3.5 text-[var(--accent)]" />
                        {env.ffmpegFound ? 'FFmpeg Detected' : 'FFmpeg Setup'}
                      </p>
                      <p className="text-[11px] text-[var(--text-secondary)] mt-1 leading-relaxed">
                        {env.ffmpegFound
                          ? `Audio & video conversions are powered locally by FFmpeg${
                              env.ffmpegVersion ? ` (${env.ffmpegVersion})` : ''
                            }.`
                          : env.isTauri
                            ? 'Install FFmpeg locally to unlock Audio & Video conversions (MP3, MP4, WAV, FLAC, MKV, MOV, WebM).'
                            : 'Browser preview converts images offline via Canvas. Install the native Alloy desktop app with FFmpeg for audio, video & PDF.'}
                      </p>
                    </div>
                  </div>

                  {env.ffmpegFound && env.ffmpegPath && (
                    <div className="mt-3 px-2.5 py-1.5 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] font-mono text-[10px] text-[var(--text-secondary)] truncate">
                      {env.ffmpegPath}
                    </div>
                  )}

                  {!env.ffmpegFound && (
                    <div className="mt-3 space-y-1.5">
                      {FFMPEG_COMMANDS.map((entry) => (
                        <div
                          key={entry.cmd}
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)]"
                        >
                          <div className="min-w-0">
                            <p className="text-[10px] text-[var(--text-tertiary)]">{entry.label}</p>
                            <code className="text-[10.5px] font-mono text-[var(--text-primary)] block truncate">
                              {entry.cmd}
                            </code>
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleCopyCommand(entry.cmd)}
                            className="p-1 rounded-md text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors shrink-0"
                            aria-label={`Copy ${entry.label} command`}
                          >
                            {copiedCmd === entry.cmd ? (
                              <Check className="w-3.5 h-3.5 text-emerald-400" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="mt-3 pt-2.5 border-t border-[var(--border-subtle)] flex items-center justify-between">
                    <span className="text-[10px] text-[var(--text-tertiary)]">
                      PDF Engine: {env.pdfEngineFound ? 'Detected' : 'Image merge built-in'}
                    </span>
                    <button
                      type="button"
                      onClick={() => void onRefreshEnv()}
                      disabled={checkingEnv}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium text-[var(--accent)] hover:bg-[var(--accent-soft)] transition-colors disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3 h-3 ${checkingEnv ? 'animate-spin' : ''}`} />
                      Re-scan
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Output folder toggle pill */}
          <div ref={folderRef} className="relative">
            <div className="h-8 p-0.5 rounded-full alloy-glass inline-flex items-center text-[11px] font-medium">
              <button
                type="button"
                onClick={() => onChangeOutputMode('same')}
                className={`h-full px-2.5 rounded-full inline-flex items-center gap-1.5 transition-all ${
                  outputMode === 'same'
                    ? 'bg-[var(--bg-active)] text-[var(--text-primary)] shadow-sm'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
                title="Save converted files next to original files"
              >
                <Folder className="w-3 h-3" />
                <span className="hidden sm:inline">Original</span>
              </button>
              <button
                type="button"
                onClick={() => void handleSelectCustomFolder()}
                className={`h-full px-2.5 rounded-full inline-flex items-center gap-1.5 transition-all ${
                  outputMode === 'custom'
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
                title={
                  customOutputDir
                    ? `Custom folder: ${customOutputDir}`
                    : 'Choose a custom output folder'
                }
              >
                <FolderOpen className="w-3 h-3" />
                <span className="hidden sm:inline max-w-[90px] truncate">{shortDir}</span>
              </button>
            </div>

            <AnimatePresence>
              {folderPopoverOpen && !env.isTauri && (
                <motion.div
                  initial={{ opacity: 0, y: 6, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 4, scale: 0.97 }}
                  transition={{ duration: 0.16, ease: 'easeOut' }}
                  className="absolute right-0 mt-2 w-72 rounded-2xl alloy-panel p-3.5 z-50"
                >
                  <p className="text-xs font-semibold text-[var(--text-primary)]">
                    Custom Output Folder
                  </p>
                  <p className="text-[11px] text-[var(--text-secondary)] mt-1">
                    In browser preview mode, files download directly to your browser Downloads folder.
                  </p>
                  <input
                    type="text"
                    value={customOutputDir}
                    onChange={(e) => onChangeCustomOutputDir(e.target.value)}
                    placeholder="e.g. C:\Users\you\Converted"
                    className="mt-2.5 w-full h-8 px-2.5 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none focus:border-[var(--accent-border)]"
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Theme toggle */}
          <button
            type="button"
            onClick={onToggleTheme}
            className="h-8 w-8 rounded-full alloy-glass inline-flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors"
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
            title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
          >
            <motion.span
              key={theme}
              initial={{ rotate: -45, scale: 0.7, opacity: 0 }}
              animate={{ rotate: 0, scale: 1, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 450, damping: 24 }}
              className="inline-flex"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </motion.span>
          </button>
        </div>
      </div>
    </header>
  );
};
