import { useCallback, useEffect, useState } from 'react';
import type { HistoryEntry } from '../types';

const STORAGE_KEY = 'alloy-history-v1';
const MAX_ENTRIES = 120;

function loadHistory(): HistoryEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as HistoryEntry[]) : [];
  } catch {
    return [];
  }
}

export function useHistory() {
  const [entries, setEntries] = useState<HistoryEntry[]>(loadHistory);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(entries.slice(0, MAX_ENTRIES))
      );
    } catch {
      // Ignore quota errors
    }
  }, [entries]);

  const addEntry = useCallback(
    (entry: Omit<HistoryEntry, 'id' | 'createdAt'>) => {
      const record: HistoryEntry = {
        ...entry,
        id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        createdAt: Date.now(),
      };
      setEntries((prev) => [record, ...prev].slice(0, MAX_ENTRIES));
    },
    []
  );

  const removeEntry = useCallback((id: string) => {
    setEntries((prev) => prev.filter((e) => e.id !== id));
  }, []);

  const clearHistory = useCallback(() => {
    setEntries([]);
  }, []);

  return { entries, addEntry, removeEntry, clearHistory };
}
