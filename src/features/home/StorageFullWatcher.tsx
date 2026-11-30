'use client';

import { useEffect } from 'react';
import { showToast } from '@/features/shell/undoStore';
import { onStorageFull } from '@/lib/storage';
import { STORAGE_KEYS } from '@/lib/constants';
import { readStorage } from '@/lib/storage';
import type { SavedGame } from '@/lib/savedGames';
import { deleteWithUndo } from './clearReviews';

/** When a save fails for lack of space, offers to clear saved reviews instead of failing silently. */
export function StorageFullWatcher() {
  useEffect(
    () =>
      onStorageFull(() =>
        showToast({
          message: "Your browser's storage is full, so this wasn't saved.",
          actionLabel: 'Clear saved reviews',
          action: () => deleteWithUndo((readStorage<SavedGame[]>(STORAGE_KEYS.saved) ?? []).map((s) => s.g.url)),
          duration: null,
        }),
      ),
    [],
  );
  return null;
}
