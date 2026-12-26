import React from 'react';
import { Cpu, Globe, ShieldCheck } from 'lucide-react';
import type { EnvironmentStatus } from '../types';

interface FooterStatusProps {
  env: EnvironmentStatus;
}

export const FooterStatus: React.FC<FooterStatusProps> = ({ env }) => {
  return (
    <footer className="relative z-10 mt-auto border-t border-[var(--border-subtle)] bg-[var(--bg-glass)] backdrop-blur-md">
      <div className="max-w-5xl mx-auto px-5 h-10 flex items-center justify-between gap-4 text-[11px] text-[var(--text-secondary)]">
        <div className="flex items-center gap-2 min-w-0">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span className="truncate font-medium">
            100% Local · Zero Network Uploads
          </span>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 text-[10px] font-medium tracking-wide">
            {env.isTauri ? (
              <>
                <Cpu className="w-3 h-3 text-amber-400" />
                <span className="text-[var(--text-primary)]">Native Tauri Engine</span>
              </>
            ) : (
              <>
                <Globe className="w-3 h-3 text-sky-400" />
                <span className="text-[var(--text-primary)]">Browser Preview</span>
              </>
            )}
          </span>
        </div>
      </div>
    </footer>
  );
};
