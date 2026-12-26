import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import type { ToastMessage, ToastVariant } from '../hooks/useConversionQueue';

interface ToastContainerProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

const LED_CLASS: Record<ToastVariant, string> = {
  info: 'hw-led-signal',
  success: 'hw-led-green',
  warning: 'hw-led-amber',
  error: 'hw-led-red',
};

export const ToastContainer: React.FC<ToastContainerProps> = ({ toasts, onDismiss }) => {
  return (
    <div
      className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 pointer-events-none max-w-xs w-full"
      aria-live="polite"
    >
      <AnimatePresence mode="popLayout">
        {toasts.map((toast) => (
          <motion.div
            key={toast.id}
            layout
            initial={{ opacity: 0, y: 10, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 520, damping: 32 }}
            className="pointer-events-auto hw-lcd rounded-[5px] px-3 py-2 flex items-start gap-2.5 shadow-lg"
          >
            <span className={`hw-led mt-1 ${LED_CLASS[toast.variant]}`} />
            <div className="min-w-0 flex-1">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--lcd-text)] leading-snug">
                {toast.title}
              </p>
              {toast.description && (
                <p className="font-mono text-[10px] text-[var(--lcd-dim)] mt-0.5 leading-snug break-words">
                  {toast.description}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              className="p-0.5 text-[var(--lcd-dim)] hover:text-[var(--lcd-text)] transition-colors"
              aria-label="Dismiss"
            >
              <X className="w-3 h-3" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
};
