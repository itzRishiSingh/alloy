import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type { FileItem } from '../types';
import { FileCard } from './FileCard';

interface QueueListProps {
  items: FileItem[];
  isTauri: boolean;
  onChangeTarget: (id: string, format: string) => void;
  onConvertSingle: (id: string) => void;
  onCancel: (id: string) => void;
  onRevealOrDownload: (item: FileItem) => void;
  onRemove: (id: string) => void;
}

export const QueueList: React.FC<QueueListProps> = ({
  items,
  isTauri,
  onChangeTarget,
  onConvertSingle,
  onCancel,
  onRevealOrDownload,
  onRemove,
}) => {
  if (items.length === 0) return null;

  return (
    <motion.section layout aria-label="Conversion queue" className="space-y-2.5">
      <AnimatePresence initial={false} mode="popLayout">
        {items.map((item) => (
          <FileCard
            key={item.id}
            item={item}
            isTauri={isTauri}
            onChangeTarget={onChangeTarget}
            onConvertSingle={onConvertSingle}
            onCancel={onCancel}
            onRevealOrDownload={onRevealOrDownload}
            onRemove={onRemove}
          />
        ))}
      </AnimatePresence>
    </motion.section>
  );
};
