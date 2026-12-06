'use client';

import { useState, type ReactNode } from 'react';
import { showToast, UNDO_MS } from '@/features/shell/undoStore';
import { notifyStorageChanged, useStoredState } from '@/hooks/useStoredState';
import { STORAGE_KEYS } from '@/lib/constants';
import { plural } from '@/lib/format';
import type { SavedGame } from '@/lib/savedGames';
import { formatBytes, plybackEntries, removeReviews, restoreReviews, reviewBytes } from '@/lib/storageUsage';
import styles from './ClearReviews.module.css';

const NONE: SavedGame[] = [];

/** Deletes reviews (and their cached analysis) and offers Undo for five seconds. */
export function deleteWithUndo(urls: string[]) {
  if (!urls.length) return;
  const removed = removeReviews(urls);
  notifyStorageChanged();
  showToast({
    message: urls.length === 1 ? 'Review deleted' : `${urls.length} saved reviews cleared`,
    actionLabel: 'Undo',
    duration: UNDO_MS,
    action: () => {
      restoreReviews(removed);
      notifyStorageChanged();
    },
  });
}

function useSavedReviews() {
  const [saved] = useStoredState<SavedGame[]>(STORAGE_KEYS.saved, NONE);
  if (!saved.length) return { saved, bytes: 0 };
  const sizes = plybackEntries();
  return { saved, bytes: saved.reduce((sum, entry) => sum + reviewBytes(entry, sizes), 0) };
}

/** "Clear saved reviews (1.4 MB)", with a confirm step and Undo. Nothing when there are none. */
export function ClearSavedReviews({ variant, onDone, icon }: { variant: 'menu' | 'footer'; onDone?: () => void; icon?: ReactNode }) {
  const { saved, bytes } = useSavedReviews();
  const [confirming, setConfirming] = useState(false);
  if (!saved.length) return null;
  if (!confirming)
    return (
      <button type="button" className={styles[variant]} onClick={() => setConfirming(true)}>
        {icon}
        Clear saved reviews ({formatBytes(bytes)})
      </button>
    );
  return (
    <span className={`${styles.confirm} ${styles[`${variant}Confirm`]}`} role="group" aria-label="Confirm clearing saved reviews">
      <span>Clear {plural(saved.length, 'saved review')}?</span>
      <button
        type="button"
        className={styles.danger}
        onClick={() => {
          deleteWithUndo(saved.map((s) => s.g.url));
          setConfirming(false);
          onDone?.();
        }}
      >
        Clear
      </button>
      <button type="button" className={styles.cancel} onClick={() => setConfirming(false)}>
        Cancel
      </button>
    </span>
  );
}
