import React, { useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  FileText,
  Film,
  Image as ImageIcon,
  Music,
  Plus,
  UploadCloud,
} from 'lucide-react';
import {
  ACCEPT_STRING,
  CATEGORY_COLORS,
  SUPPORTED_EXTENSIONS,
} from '../formats';

interface DropZoneProps {
  compact: boolean;
  isTauri: boolean;
  onAddBrowserFiles: (files: FileList | File[]) => void;
  onAddNativePaths: (paths: string[]) => void;
}

const CATEGORY_PREVIEW = [
  {
    key: 'image' as const,
    title: 'Images',
    formats: 'PNG · JPG · WebP · GIF · BMP · TIFF · ICO',
    icon: ImageIcon,
  },
  {
    key: 'pdf' as const,
    title: 'PDF',
    formats: 'PDF ↔ Images & Batch Merge',
    icon: FileText,
  },
  {
    key: 'audio' as const,
    title: 'Audio',
    formats: 'MP3 · WAV · FLAC · M4A',
    icon: Music,
  },
  {
    key: 'video' as const,
    title: 'Video',
    formats: 'MP4 · MKV · MOV · WebM',
    icon: Film,
  },
];

export const DropZone: React.FC<DropZoneProps> = ({
  compact,
  isTauri,
  onAddBrowserFiles,
  onAddNativePaths,
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const dragDepthRef = useRef(0);

  const handleBrowse = async () => {
    if (isTauri) {
      try {
        const { open } = await import('@tauri-apps/plugin-dialog');
        const selected = await open({
          multiple: true,
          filters: [
            {
              name: 'Supported Media',
              extensions: SUPPORTED_EXTENSIONS,
            },
          ],
        });
        if (Array.isArray(selected)) {
          onAddNativePaths(selected);
        } else if (typeof selected === 'string') {
          onAddNativePaths([selected]);
        }
        return;
      } catch {
        // Fall through to browser file picker
      }
    }
    inputRef.current?.click();
  };

  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current += 1;
    setIsDragging(true);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragging) setIsDragging(true);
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

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onAddBrowserFiles(e.dataTransfer.files);
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      onAddBrowserFiles(e.target.files);
      e.target.value = '';
    }
  };

  return (
    <motion.div
      layout
      transition={{ type: 'spring', stiffness: 320, damping: 30 }}
      className="relative"
    >
      <input
        ref={inputRef}
        type="file"
        multiple
        accept={ACCEPT_STRING}
        onChange={handleFileInputChange}
        className="sr-only"
        aria-hidden="true"
        tabIndex={-1}
      />

      <motion.button
        layout
        type="button"
        onClick={() => void handleBrowse()}
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`group relative w-full text-left overflow-hidden alloy-panel alloy-sheen transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
          compact
            ? 'rounded-2xl px-5 py-3.5 flex items-center justify-between gap-4'
            : 'rounded-3xl px-6 py-12 sm:py-16 flex flex-col items-center justify-center text-center'
        } ${
          isDragging
            ? 'border-[var(--accent)] shadow-[0_0_0_1px_rgba(245,158,11,0.45),0_18px_48px_-16px_rgba(245,158,11,0.35)]'
            : 'border-dashed border-[var(--border-strong)] hover:border-[var(--accent-border)]'
        }`}
      >
        {/* Animated molten glow backdrop */}
        <motion.div
          aria-hidden="true"
          animate={{
            opacity: isDragging ? 0.9 : 0.25,
            scale: isDragging ? 1.06 : 1,
          }}
          transition={{ duration: 0.35 }}
          className="pointer-events-none absolute inset-0"
          style={{
            background: isDragging
              ? 'radial-gradient(ellipse 65% 55% at 50% 50%, rgba(245,158,11,0.22), rgba(251,146,60,0.08) 55%, transparent 80%)'
              : 'radial-gradient(ellipse 55% 45% at 50% 0%, rgba(245,158,11,0.1), transparent 70%)',
          }}
        />

        {compact ? (
          <>
            <div className="relative z-10 flex items-center gap-3 min-w-0">
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center border transition-colors ${
                  isDragging
                    ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent)]'
                    : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)] group-hover:text-[var(--accent)] group-hover:border-[var(--accent-border)]'
                }`}
              >
                <Plus className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[var(--text-primary)] truncate">
                  {isDragging ? 'Drop files to add to queue' : 'Drop more files or click to browse'}
                </p>
                <p className="text-[11px] text-[var(--text-secondary)] truncate">
                  Images, PDF, Audio & Video · Processed locally
                </p>
              </div>
            </div>

            <div className="relative z-10 hidden sm:flex items-center gap-1.5 shrink-0">
              {CATEGORY_PREVIEW.map((cat) => {
                const theme = CATEGORY_COLORS[cat.key];
                return (
                  <span
                    key={cat.key}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium border ${theme.bgClass} ${theme.borderClass} ${theme.textClass}`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${theme.dotClass}`} />
                    {cat.title}
                  </span>
                );
              })}
            </div>
          </>
        ) : (
          <div className="relative z-10 flex flex-col items-center max-w-xl mx-auto">
            <motion.div
              animate={{ y: isDragging ? -6 : 0, scale: isDragging ? 1.08 : 1 }}
              transition={{ type: 'spring', stiffness: 360, damping: 24 }}
              className={`w-16 h-16 rounded-2xl flex items-center justify-center border transition-colors mb-5 ${
                isDragging
                  ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent)] shadow-[0_0_28px_rgba(245,158,11,0.3)]'
                  : 'bg-[var(--bg-elevated)] border-[var(--border-strong)] text-[var(--accent)] group-hover:border-[var(--accent-border)]'
              }`}
            >
              <UploadCloud className="w-7 h-7" />
            </motion.div>

            <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
              {isDragging ? 'Release to forge your files' : 'Drop files to convert'}
            </h2>
            <p className="mt-2 text-sm text-[var(--text-secondary)] max-w-md leading-relaxed">
              Drag & drop anywhere here or{' '}
              <span className="text-[var(--accent)] font-medium underline underline-offset-4 decoration-[var(--accent-border)]">
                browse locally
              </span>
              . Nothing ever leaves your device.
            </p>

            {/* Supported format categories */}
            <div className="mt-8 grid grid-cols-2 sm:grid-cols-4 gap-2.5 w-full">
              {CATEGORY_PREVIEW.map((cat) => {
                const Icon = cat.icon;
                const theme = CATEGORY_COLORS[cat.key];
                return (
                  <div
                    key={cat.key}
                    className="rounded-xl px-3 py-2.5 bg-[var(--bg-elevated)]/70 border border-[var(--border-subtle)] text-left"
                  >
                    <div className="flex items-center gap-1.5 mb-1">
                      <Icon className={`w-3.5 h-3.5 ${theme.textClass}`} />
                      <span className="text-[11px] font-semibold text-[var(--text-primary)]">
                        {cat.title}
                      </span>
                    </div>
                    <p className="text-[10px] text-[var(--text-tertiary)] leading-snug">
                      {cat.formats}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </motion.button>
    </motion.div>
  );
};
