import React, { useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  FileText,
  Film,
  Image as ImageIcon,
  Music,
  RotateCcw,
  Upload,
} from 'lucide-react';
import type { TuningOptions } from '../types';

interface TuningDrawerProps {
  open: boolean;
  tuning: TuningOptions;
  isTauri: boolean;
  hasImages: boolean;
  hasAudioOrVideo: boolean;
  hasPdf: boolean;
  hasMp3ToMp4: boolean;
  onUpdate: (patch: Partial<TuningOptions>) => void;
  onReset: () => void;
}

const AUDIO_BITRATES = ['128k', '192k', '256k', '320k'];
const VIDEO_RESOLUTIONS = [
  { value: 'original', label: 'Original' },
  { value: '1080p', label: '1080p' },
  { value: '720p', label: '720p' },
  { value: '480p', label: '480p' },
];
const PDF_DPIS = [150, 200, 300];
const BG_SWATCHES = ['#000000', '#0d1015', '#1e293b', '#312e81', '#7c2d12', '#ffffff'];

function crfQualityLabel(crf: number): string {
  if (crf <= 20) return 'High';
  if (crf <= 25) return 'Balanced';
  return 'Compact';
}

export const TuningDrawer: React.FC<TuningDrawerProps> = ({
  open,
  tuning,
  isTauri,
  hasImages,
  hasAudioOrVideo,
  hasPdf,
  hasMp3ToMp4,
  onUpdate,
  onReset,
}) => {
  const coverInputRef = useRef<HTMLInputElement>(null);

  const showAll = !hasImages && !hasAudioOrVideo && !hasPdf;

  const handlePickCoverArt = async () => {
    if (isTauri) {
      try {
        const { open: openDialog } = await import('@tauri-apps/plugin-dialog');
        const selected = await openDialog({
          multiple: false,
          filters: [{ name: 'Image', extensions: ['png', 'jpg', 'jpeg', 'webp'] }],
        });
        if (typeof selected === 'string' && selected.trim()) {
          onUpdate({ coverArtPath: selected, mp3ToMp4Mode: 'cover' });
        }
        return;
      } catch {
        // Fall through
      }
    }
    coverInputRef.current?.click();
  };

  const handleCoverInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const nativePath = (file as File & { path?: string }).path;
      onUpdate({ coverArtPath: nativePath ?? file.name, mp3ToMp4Mode: 'cover' });
      e.target.value = '';
    }
  };

  const coverLabel = tuning.coverArtPath
    ? tuning.coverArtPath.split(/[/\\]/).pop() ?? tuning.coverArtPath
    : 'Choose cover image…';

  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.section
          key="tuning-drawer"
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          exit={{ opacity: 0, height: 0 }}
          transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
          className="overflow-hidden"
        >
          <div className="rounded-2xl alloy-panel p-5 space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--text-primary)]">
                  Precision Tuning
                </h3>
                <p className="text-[11px] text-[var(--text-tertiary)] mt-0.5">
                  Context-aware parameters applied to queued conversions
                </p>
              </div>
              <button
                type="button"
                onClick={onReset}
                className="h-7 px-2.5 rounded-lg inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
              >
                <RotateCcw className="w-3 h-3" />
                Reset
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {/* Images card */}
              {(showAll || hasImages) && (
                <div className="rounded-xl p-4 bg-[var(--bg-elevated)]/65 border border-[var(--border-subtle)] space-y-3.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                    <ImageIcon className="w-3.5 h-3.5 text-sky-400" />
                    Images
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-[11px] mb-1.5">
                      <span className="text-[var(--text-secondary)]">Quality</span>
                      <span className="font-mono font-semibold text-[var(--accent)]">
                        {tuning.imageQuality}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={100}
                      step={1}
                      value={tuning.imageQuality}
                      onChange={(e) => onUpdate({ imageQuality: Number(e.target.value) })}
                      className="w-full alloy-slider"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="tuning-max-width"
                      className="block text-[11px] text-[var(--text-secondary)] mb-1.5"
                    >
                      Max Width (px)
                    </label>
                    <input
                      id="tuning-max-width"
                      type="number"
                      min={16}
                      max={16384}
                      placeholder="Original width"
                      value={tuning.maxWidth ?? ''}
                      onChange={(e) => {
                        const val = e.target.value.trim();
                        onUpdate({ maxWidth: val ? Math.max(16, Number(val)) : undefined });
                      }}
                      className="w-full h-8 px-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none focus:border-[var(--accent-border)]"
                    />
                  </div>
                </div>
              )}

              {/* Audio / Video card */}
              {(showAll || hasAudioOrVideo) && (
                <div className="rounded-xl p-4 bg-[var(--bg-elevated)]/65 border border-[var(--border-subtle)] space-y-3.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                    <Film className="w-3.5 h-3.5 text-violet-400" />
                    Audio & Video
                  </div>

                  <div>
                    <span className="block text-[11px] text-[var(--text-secondary)] mb-1.5">
                      Audio Bitrate
                    </span>
                    <div className="grid grid-cols-4 gap-1">
                      {AUDIO_BITRATES.map((br) => (
                        <button
                          key={br}
                          type="button"
                          onClick={() => onUpdate({ audioBitrate: br })}
                          className={`h-7 rounded-lg text-[11px] font-mono font-medium border transition-colors ${
                            tuning.audioBitrate === br
                              ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent)]'
                              : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {br}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-[11px] mb-1.5">
                      <span className="text-[var(--text-secondary)]">Video CRF</span>
                      <span className="font-mono font-semibold text-[var(--accent)]">
                        {tuning.videoCrf} · {crfQualityLabel(tuning.videoCrf)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={18}
                      max={32}
                      step={1}
                      value={tuning.videoCrf}
                      onChange={(e) => onUpdate({ videoCrf: Number(e.target.value) })}
                      className="w-full alloy-slider"
                    />
                  </div>

                  <div>
                    <span className="block text-[11px] text-[var(--text-secondary)] mb-1.5">
                      Video Resolution
                    </span>
                    <div className="grid grid-cols-4 gap-1">
                      {VIDEO_RESOLUTIONS.map((res) => (
                        <button
                          key={res.value}
                          type="button"
                          onClick={() => onUpdate({ videoResolution: res.value })}
                          className={`h-7 rounded-lg text-[10.5px] font-medium border transition-colors ${
                            tuning.videoResolution === res.value
                              ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent)]'
                              : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {res.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* PDF card */}
              {(showAll || hasPdf) && (
                <div className="rounded-xl p-4 bg-[var(--bg-elevated)]/65 border border-[var(--border-subtle)] space-y-3.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                    <FileText className="w-3.5 h-3.5 text-rose-400" />
                    PDF
                  </div>

                  <div>
                    <span className="block text-[11px] text-[var(--text-secondary)] mb-1.5">
                      Render DPI
                    </span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {PDF_DPIS.map((dpi) => (
                        <button
                          key={dpi}
                          type="button"
                          onClick={() => onUpdate({ pdfDpi: dpi })}
                          className={`h-7 rounded-lg text-[11px] font-mono font-medium border transition-colors ${
                            tuning.pdfDpi === dpi
                              ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent)]'
                              : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {dpi} DPI
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="tuning-pdf-pages"
                      className="block text-[11px] text-[var(--text-secondary)] mb-1.5"
                    >
                      Page Range
                    </label>
                    <input
                      id="tuning-pdf-pages"
                      type="text"
                      placeholder="all or 1-3,5"
                      value={tuning.pdfPageRange}
                      onChange={(e) => onUpdate({ pdfPageRange: e.target.value })}
                      className="w-full h-8 px-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-mono text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none focus:border-[var(--accent-border)]"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* MP3 -> MP4 special card */}
            {(showAll || hasMp3ToMp4) && (
              <div className="rounded-xl p-4 border border-[var(--accent-border)] bg-[var(--accent-soft)]/50 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                    <Music className="w-3.5 h-3.5 text-[var(--accent)]" />
                    MP3 → MP4 Visual Mode
                  </div>

                  <div className="inline-flex p-0.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                    <button
                      type="button"
                      onClick={() => onUpdate({ mp3ToMp4Mode: 'black' })}
                      className={`h-6 px-2.5 rounded-md text-[11px] font-medium transition-colors ${
                        tuning.mp3ToMp4Mode === 'black'
                          ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      Black Screen
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdate({ mp3ToMp4Mode: 'cover' })}
                      className={`h-6 px-2.5 rounded-md text-[11px] font-medium transition-colors ${
                        tuning.mp3ToMp4Mode === 'cover'
                          ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      Cover Art
                    </button>
                  </div>
                </div>

                {tuning.mp3ToMp4Mode === 'black' ? (
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="text-[11px] text-[var(--text-secondary)]">
                      Background
                    </span>
                    <div className="flex items-center gap-1.5">
                      {BG_SWATCHES.map((swatch) => (
                        <button
                          key={swatch}
                          type="button"
                          onClick={() => onUpdate({ backgroundColor: swatch })}
                          style={{ backgroundColor: swatch }}
                          className={`w-6 h-6 rounded-full border transition-transform ${
                            tuning.backgroundColor.toLowerCase() === swatch.toLowerCase()
                              ? 'scale-110 border-[var(--accent)] ring-2 ring-[var(--accent-soft)]'
                              : 'border-[var(--border-strong)] hover:scale-105'
                          }`}
                          aria-label={`Set background color ${swatch}`}
                          title={swatch}
                        />
                      ))}
                      <input
                        type="color"
                        value={tuning.backgroundColor}
                        onChange={(e) => onUpdate({ backgroundColor: e.target.value })}
                        className="w-6 h-6 rounded-md cursor-pointer bg-transparent border border-[var(--border-strong)]"
                        aria-label="Pick custom background color"
                      />
                    </div>
                    <span className="text-[11px] font-mono text-[var(--text-tertiary)] uppercase">
                      {tuning.backgroundColor}
                    </span>
                  </div>
                ) : (
                  <div className="flex items-center gap-2.5">
                    <input
                      ref={coverInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleCoverInputChange}
                      className="sr-only"
                    />
                    <button
                      type="button"
                      onClick={() => void handlePickCoverArt()}
                      className="h-8 px-3 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-strong)] text-xs font-medium text-[var(--text-primary)] inline-flex items-center gap-2 hover:border-[var(--accent-border)] transition-colors"
                    >
                      <Upload className="w-3.5 h-3.5 text-[var(--accent)]" />
                      <span className="max-w-[220px] truncate">{coverLabel}</span>
                    </button>
                    {tuning.coverArtPath && (
                      <button
                        type="button"
                        onClick={() => onUpdate({ coverArtPath: undefined })}
                        className="text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </motion.section>
      )}
    </AnimatePresence>
  );
};
