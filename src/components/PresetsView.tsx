import React from 'react';
import { motion } from 'framer-motion';
import {
  ArrowUpRight,
  FileText,
  Film,
  Image as ImageIcon,
  Music,
} from 'lucide-react';
import type { FormatCategory, PresetDefinition } from '../types';
import { ALLOY_PRESETS } from '../presets';

interface PresetsViewProps {
  onApplyPreset: (preset: PresetDefinition) => void;
}

const CATEGORY_ICON: Record<FormatCategory, React.FC<{ className?: string }>> = {
  image: ImageIcon,
  pdf: FileText,
  audio: Music,
  video: Film,
};

export const PresetsView: React.FC<PresetsViewProps> = ({ onApplyPreset }) => {
  return (
    <div className="flex-1 min-w-0 h-full flex flex-col overflow-hidden bg-[var(--bg-chassis)]">
      <div className="h-10 px-4 border-b border-[var(--border)] bg-[var(--bg-panel)]/70 flex items-center justify-between shrink-0">
        <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[var(--ink)]">
          03 / PRESET BANK
        </span>
        <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--ink-dim)]">
          {String(ALLOY_PRESETS.length).padStart(2, '0')} PATCHES
        </span>
      </div>

      <div className="flex-1 overflow-y-auto p-5">
        <div className="max-w-4xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {ALLOY_PRESETS.map((preset, idx) => {
            const Icon = CATEGORY_ICON[preset.category];
            return (
              <motion.button
                key={preset.id}
                type="button"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.025, type: 'spring', stiffness: 520, damping: 34 }}
                onClick={() => onApplyPreset(preset)}
                className="hw-key group text-left rounded-[6px] p-4 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2">
                      <span className="hw-led hw-led-signal" />
                      <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--ink-dim)]">
                        P.{String(idx + 1).padStart(2, '0')}
                      </span>
                    </span>
                    <span className="hw-lcd h-5 px-2 rounded-[3px] text-[9.5px] font-medium uppercase tracking-wider inline-flex items-center">
                      {preset.badge}
                    </span>
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-[14px] font-bold tracking-[-0.015em] text-[var(--ink)] flex items-center gap-2 truncate">
                        <Icon className="w-3.5 h-3.5 text-[var(--signal)] shrink-0" />
                        <span className="truncate">{preset.name}</span>
                      </h3>
                      <ArrowUpRight className="w-3.5 h-3.5 text-[var(--ink-dim)] group-hover:text-[var(--signal)] transition-colors shrink-0" />
                    </div>
                    <p className="mt-1.5 text-[12px] text-[var(--ink-muted)] leading-relaxed">
                      {preset.description}
                    </p>
                  </div>
                </div>

                <div className="pt-2.5 border-t border-[var(--border)] flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-[var(--ink-dim)]">
                  <span>{preset.sourceHint}</span>
                  <span className="text-[var(--signal)] font-semibold">
                    → {preset.targetFormat}
                  </span>
                </div>
              </motion.button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
