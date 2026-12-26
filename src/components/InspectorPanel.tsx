import React, { useRef } from 'react';
import { motion } from 'framer-motion';
import {
  FileText,
  Film,
  FolderOpen,
  Image as ImageIcon,
  Music,
  RotateCcw,
  Upload,
} from 'lucide-react';
import type { FileItem, OutputMode, TuningOptions } from '../types';
import { getSuggestedTargets } from '../formats';
import { pickCoverArt } from '../lib/bridge';

interface InspectorPanelProps {
  selectedItem: FileItem | null;
  items: FileItem[];
  tuning: TuningOptions;
  outputMode: OutputMode;
  customOutputDir: string;
  onChangeTarget: (id: string, format: string) => void;
  onChangeAllTarget: (format: string) => void;
  onUpdateTuning: (patch: Partial<TuningOptions>) => void;
  onResetTuning: () => void;
  onChooseOutputFolder: () => void;
}

const AUDIO_BITRATES = ['128k', '192k', '256k', '320k'];
const VIDEO_RESOLUTIONS = [
  { value: 'original', label: 'ORIG' },
  { value: '1080p', label: '1080' },
  { value: '720p', label: '720' },
  { value: '480p', label: '480' },
];
const PDF_DPIS = [150, 200, 300];
const SWATCHES = ['#000000', '#181816', '#333731', '#1E3A5F', '#D94412', '#ECEAE4'];

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  selectedItem,
  items,
  tuning,
  outputMode,
  customOutputDir,
  onChangeTarget,
  onChangeAllTarget,
  onUpdateTuning,
  onResetTuning,
  onChooseOutputFolder,
}) => {
  const coverFallbackRef = useRef<HTMLInputElement>(null);

  const hasImages = selectedItem
    ? selectedItem.category === 'image'
    : items.some((i) => i.category === 'image');
  const hasAudioOrVideo = selectedItem
    ? selectedItem.category === 'audio' || selectedItem.category === 'video'
    : items.some((i) => i.category === 'audio' || i.category === 'video');
  const hasPdf = selectedItem
    ? selectedItem.category === 'pdf'
    : items.some((i) => i.category === 'pdf');
  const hasMp3ToMp4 = selectedItem
    ? selectedItem.sourceFormat === 'mp3' && selectedItem.targetFormat === 'mp4'
    : items.some((i) => i.sourceFormat === 'mp3' && i.targetFormat === 'mp4');

  const showAll = !selectedItem && items.length === 0;

  const targetOptions = selectedItem
    ? getSuggestedTargets(selectedItem.sourceFormat)
    : ['mp4', 'mp3', 'png', 'jpg', 'webp', 'pdf'];

  const handlePickCover = async () => {
    const picked = await pickCoverArt();
    if (picked) {
      onUpdateTuning({ coverArtPath: picked, mp3ToMp4Mode: 'cover' });
      return;
    }
    coverFallbackRef.current?.click();
  };

  const coverLabel = tuning.coverArtPath
    ? tuning.coverArtPath.split(/[/\\]/).pop() ?? tuning.coverArtPath
    : 'LOAD COVER ART…';

  const outputLabel =
    outputMode === 'custom' && customOutputDir
      ? customOutputDir.split(/[/\\]/).filter(Boolean).pop() ?? customOutputDir
      : 'SAME AS SOURCE';

  return (
    <motion.aside
      initial={{ opacity: 0, x: 14 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 14 }}
      transition={{ type: 'spring', stiffness: 520, damping: 34 }}
      className="w-[274px] shrink-0 h-full bg-[var(--bg-panel)] border-l border-[var(--border-strong)] flex flex-col overflow-hidden"
    >
      {/* Header */}
      <div className="h-10 px-3.5 border-b border-[var(--border)] flex items-center justify-between shrink-0 bg-[var(--bg-chassis)]/45">
        <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[var(--ink)]">
          SPEC_PANEL
        </span>
        <button
          type="button"
          onClick={onResetTuning}
          className="hw-key h-6 px-2 rounded-[3px] font-mono text-[9.5px] uppercase tracking-wider inline-flex items-center gap-1"
          title="Reset parameters"
        >
          <RotateCcw className="w-2.5 h-2.5" />
          RST
        </button>
      </div>

      {/* Scrollable controls */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-5">
        {selectedItem && (
          <div className="hw-lcd rounded-[4px] px-2.5 py-2">
            <p className="font-mono text-[10.5px] font-medium text-[var(--lcd-text)] truncate" title={selectedItem.name}>
              {selectedItem.name}
            </p>
            <p className="font-mono text-[9.5px] text-[#F2541B] uppercase mt-0.5 tracking-wider">
              {selectedItem.sourceFormat} → {selectedItem.targetFormat}
            </p>
          </div>
        )}

        {/* Target Format Keys */}
        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[9.5px] font-semibold uppercase tracking-[0.14em] text-[var(--ink-dim)]">
              OUT_FORMAT
            </span>
            <span className="hw-led hw-led-signal" />
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {targetOptions.map((fmt) => {
              const active = selectedItem
                ? selectedItem.targetFormat === fmt
                : items.length > 0 && items.every((i) => i.targetFormat === fmt);
              return (
                <button
                  key={fmt}
                  type="button"
                  onClick={() =>
                    selectedItem
                      ? onChangeTarget(selectedItem.id, fmt)
                      : onChangeAllTarget(fmt)
                  }
                  className={`h-7 rounded-[4px] font-mono text-[10.5px] font-semibold uppercase tracking-wide ${
                    active ? 'hw-key-signal' : 'hw-key text-[var(--ink-muted)]'
                  }`}
                >
                  {fmt}
                </button>
              );
            })}
          </div>
        </section>

        {/* Image Module */}
        {(showAll || hasImages) && (
          <section className="space-y-3 pt-4 border-t border-[var(--border)]">
            <div className="flex items-center gap-1.5 font-mono text-[9.5px] font-semibold uppercase tracking-[0.14em] text-[var(--ink-dim)]">
              <ImageIcon className="w-3 h-3" />
              IMAGE_PROC
            </div>

            <div>
              <div className="flex items-center justify-between font-mono text-[10.5px] mb-2">
                <span className="text-[var(--ink-muted)] uppercase">Quality</span>
                <span className="tabular font-semibold text-[var(--signal)]">
                  {tuning.imageQuality}%
                </span>
              </div>
              <input
                type="range"
                min={10}
                max={100}
                value={tuning.imageQuality}
                onChange={(e) => onUpdateTuning({ imageQuality: Number(e.target.value) })}
                className="w-full hw-slider"
              />
            </div>

            <div>
              <label
                htmlFor="hw-max-width"
                className="block font-mono text-[10px] uppercase text-[var(--ink-muted)] mb-1.5"
              >
                Max Width (PX)
              </label>
              <input
                id="hw-max-width"
                type="number"
                min={16}
                max={16384}
                placeholder="ORIGINAL"
                value={tuning.maxWidth ?? ''}
                onChange={(e) => {
                  const v = e.target.value.trim();
                  onUpdateTuning({ maxWidth: v ? Math.max(16, Number(v)) : undefined });
                }}
                className="w-full h-8 px-2.5 rounded-[4px] bg-[var(--bg-recessed)] border border-[var(--border)] font-mono text-[11px] tabular text-[var(--ink)] placeholder:text-[var(--ink-dim)] focus:outline-none focus:border-[var(--signal)] shadow-[inset_0_1px_2px_rgba(0,0,0,0.08)]"
              />
            </div>
          </section>
        )}

        {/* Audio / Video Module */}
        {(showAll || hasAudioOrVideo) && (
          <section className="space-y-3 pt-4 border-t border-[var(--border)]">
            <div className="flex items-center gap-1.5 font-mono text-[9.5px] font-semibold uppercase tracking-[0.14em] text-[var(--ink-dim)]">
              <Film className="w-3 h-3" />
              AV_ENCODER
            </div>

            <div>
              <span className="block font-mono text-[10px] uppercase text-[var(--ink-muted)] mb-1.5">
                Bitrate
              </span>
              <div className="grid grid-cols-4 gap-1">
                {AUDIO_BITRATES.map((br) => (
                  <button
                    key={br}
                    type="button"
                    onClick={() => onUpdateTuning({ audioBitrate: br })}
                    className={`h-7 rounded-[3px] font-mono text-[10px] font-medium ${
                      tuning.audioBitrate === br
                        ? 'bg-[var(--bg-recessed)] border border-[var(--signal)] text-[var(--signal)] shadow-[inset_0_1px_2px_rgba(0,0,0,0.12)]'
                        : 'hw-key text-[var(--ink-muted)]'
                    }`}
                  >
                    {br}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between font-mono text-[10.5px] mb-2">
                <span className="text-[var(--ink-muted)] uppercase">Video CRF</span>
                <span className="tabular font-semibold text-[var(--signal)]">
                  {tuning.videoCrf}
                </span>
              </div>
              <input
                type="range"
                min={18}
                max={32}
                value={tuning.videoCrf}
                onChange={(e) => onUpdateTuning({ videoCrf: Number(e.target.value) })}
                className="w-full hw-slider"
              />
            </div>

            <div>
              <span className="block font-mono text-[10px] uppercase text-[var(--ink-muted)] mb-1.5">
                Resolution
              </span>
              <div className="grid grid-cols-4 gap-1">
                {VIDEO_RESOLUTIONS.map((res) => (
                  <button
                    key={res.value}
                    type="button"
                    onClick={() => onUpdateTuning({ videoResolution: res.value })}
                    className={`h-7 rounded-[3px] font-mono text-[10px] font-medium ${
                      tuning.videoResolution === res.value
                        ? 'bg-[var(--bg-recessed)] border border-[var(--signal)] text-[var(--signal)] shadow-[inset_0_1px_2px_rgba(0,0,0,0.12)]'
                        : 'hw-key text-[var(--ink-muted)]'
                    }`}
                  >
                    {res.label}
                  </button>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* MP3 -> MP4 Special Module */}
        {(showAll || hasMp3ToMp4) && (
          <section className="rounded-[5px] p-3 bg-[var(--signal-soft)] border border-[var(--signal)]/50 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 font-mono text-[9.5px] font-semibold uppercase tracking-[0.14em] text-[var(--signal)]">
                <Music className="w-3 h-3" />
                MP3→MP4_VID
              </span>
              <span className="hw-led hw-led-signal" />
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => onUpdateTuning({ mp3ToMp4Mode: 'black' })}
                className={`h-7 rounded-[3px] font-mono text-[9.5px] font-semibold uppercase ${
                  tuning.mp3ToMp4Mode === 'black' ? 'hw-key-signal' : 'hw-key text-[var(--ink-muted)]'
                }`}
              >
                Solid BG
              </button>
              <button
                type="button"
                onClick={() => onUpdateTuning({ mp3ToMp4Mode: 'cover' })}
                className={`h-7 rounded-[3px] font-mono text-[9.5px] font-semibold uppercase ${
                  tuning.mp3ToMp4Mode === 'cover' ? 'hw-key-signal' : 'hw-key text-[var(--ink-muted)]'
                }`}
              >
                Cover Art
              </button>
            </div>

            {tuning.mp3ToMp4Mode === 'black' ? (
              <div className="flex items-center gap-1.5 pt-0.5">
                {SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => onUpdateTuning({ backgroundColor: hex })}
                    style={{ backgroundColor: hex }}
                    className={`w-5 h-5 rounded-[3px] border transition-transform ${
                      tuning.backgroundColor.toLowerCase() === hex.toLowerCase()
                        ? 'scale-110 border-[var(--signal)] ring-1 ring-[var(--signal)]'
                        : 'border-[var(--border-strong)] hover:scale-105'
                    }`}
                    title={hex}
                  />
                ))}
                <input
                  type="color"
                  value={tuning.backgroundColor}
                  onChange={(e) => onUpdateTuning({ backgroundColor: e.target.value })}
                  className="w-5 h-5 rounded-[3px] cursor-pointer border border-[var(--border-strong)] bg-transparent ml-auto"
                  aria-label="Custom color"
                />
              </div>
            ) : (
              <div>
                <input
                  ref={coverFallbackRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      const p = (f as File & { path?: string }).path;
                      onUpdateTuning({ coverArtPath: p ?? f.name, mp3ToMp4Mode: 'cover' });
                      e.target.value = '';
                    }
                  }}
                  className="sr-only"
                />
                <button
                  type="button"
                  onClick={() => void handlePickCover()}
                  className="hw-key w-full h-8 px-2.5 rounded-[4px] font-mono text-[10px] inline-flex items-center gap-1.5"
                >
                  <Upload className="w-3 h-3 text-[var(--signal)] shrink-0" />
                  <span className="truncate">{coverLabel}</span>
                </button>
              </div>
            )}
          </section>
        )}

        {/* PDF Module */}
        {(showAll || hasPdf) && (
          <section className="space-y-3 pt-4 border-t border-[var(--border)]">
            <div className="flex items-center gap-1.5 font-mono text-[9.5px] font-semibold uppercase tracking-[0.14em] text-[var(--ink-dim)]">
              <FileText className="w-3 h-3" />
              PDF_RASTER
            </div>

            <div>
              <span className="block font-mono text-[10px] uppercase text-[var(--ink-muted)] mb-1.5">
                DPI
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {PDF_DPIS.map((dpi) => (
                  <button
                    key={dpi}
                    type="button"
                    onClick={() => onUpdateTuning({ pdfDpi: dpi })}
                    className={`h-7 rounded-[3px] font-mono text-[10.5px] font-medium ${
                      tuning.pdfDpi === dpi
                        ? 'bg-[var(--bg-recessed)] border border-[var(--signal)] text-[var(--signal)] shadow-[inset_0_1px_2px_rgba(0,0,0,0.12)]'
                        : 'hw-key text-[var(--ink-muted)]'
                    }`}
                  >
                    {dpi}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="hw-pdf-pages"
                className="block font-mono text-[10px] uppercase text-[var(--ink-muted)] mb-1.5"
              >
                Page Range
              </label>
              <input
                id="hw-pdf-pages"
                type="text"
                placeholder="all or 1-3,5"
                value={tuning.pdfPageRange}
                onChange={(e) => onUpdateTuning({ pdfPageRange: e.target.value })}
                className="w-full h-8 px-2.5 rounded-[4px] bg-[var(--bg-recessed)] border border-[var(--border)] font-mono text-[11px] text-[var(--ink)] placeholder:text-[var(--ink-dim)] focus:outline-none focus:border-[var(--signal)] shadow-[inset_0_1px_2px_rgba(0,0,0,0.08)]"
              />
            </div>
          </section>
        )}

        {/* Output Folder */}
        <section className="space-y-2 pt-4 border-t border-[var(--border)]">
          <span className="block font-mono text-[9.5px] font-semibold uppercase tracking-[0.14em] text-[var(--ink-dim)]">
            OUT_DIR
          </span>
          <button
            type="button"
            onClick={onChooseOutputFolder}
            className="hw-key w-full h-8 px-2.5 rounded-[4px] flex items-center gap-2 font-mono text-[10px]"
            title={customOutputDir || 'Click to choose custom folder'}
          >
            <FolderOpen className="w-3.5 h-3.5 text-[var(--signal)] shrink-0" />
            <span className="truncate">{outputLabel}</span>
          </button>
        </section>
      </div>
    </motion.aside>
  );
};
