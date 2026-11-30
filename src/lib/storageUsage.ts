// How much of the browser's storage Plyback uses, and removing saved reviews with an undo.
import { CACHE_DEPTHS, STORAGE_KEYS } from './constants';
import { evalKey } from './reviewCache';
import type { SavedGame } from './savedGames';
import { readStorage, writeStorage } from './storage';

/** Browsers store localStorage as UTF-16: two bytes per character of key and value. */
export const entryBytes = (key: string, value: string) => (key.length + value.length) * 2;

/** All of Plyback's keys ("cr:…") with their sizes. Other sites' keys are ignored. */
export function plybackEntries(storage?: Pick<Storage, 'length' | 'key' | 'getItem'>): Map<string, number> {
  const sizes = new Map<string, number>();
  try {
    storage ??= localStorage;
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (!key?.startsWith('cr:')) continue;
      sizes.set(key, entryBytes(key, storage.getItem(key) ?? ''));
    }
  } catch {
    // Storage unavailable: nothing used.
  }
  return sizes;
}

export const totalBytes = (sizes: Map<string, number>) => [...sizes.values()].reduce((a, b) => a + b, 0);

/** The keys belonging to one saved review: its engine results at every depth. */
export const reviewKeys = (url: string) => CACHE_DEPTHS.map((depth) => evalKey(url, depth));

/** A review's size: its saved-list entry plus its engine results. */
export function reviewBytes(entry: SavedGame, sizes: Map<string, number>): number {
  const own = entryBytes('', JSON.stringify(entry));
  return own + reviewKeys(entry.g.url).reduce((sum, key) => sum + (sizes.get(key) ?? 0), 0);
}

/** "1.4 MB", "320 KB", "12 bytes". */
export function formatBytes(bytes: number): string {
  if (bytes < 1000) return `${bytes} bytes`;
  if (bytes < 1_000_000) return `${Math.round(bytes / 1000)} KB`;
  if (bytes < 1_000_000_000) return `${(bytes / 1_000_000).toFixed(1)} MB`;
  return `${(bytes / 1_000_000_000).toFixed(1)} GB`;
}

/** What removing reviews took away, so it can be put back. */
export interface RemovedReviews {
  saved: SavedGame[];
  values: [string, string][];
}

/** Removes reviews and their engine results. Returns what was removed, for undo. */
export function removeReviews(urls: string[]): RemovedReviews {
  const gone = new Set(urls);
  const saved = readStorage<SavedGame[]>(STORAGE_KEYS.saved) ?? [];
  const values: [string, string][] = [];
  try {
    for (const url of gone)
      for (const key of reviewKeys(url)) {
        const value = localStorage.getItem(key);
        if (value != null) {
          values.push([key, value]);
          localStorage.removeItem(key);
        }
      }
  } catch {
    // Storage unavailable.
  }
  writeStorage(
    STORAGE_KEYS.saved,
    saved.filter((s) => !gone.has(s.g.url)),
  );
  return { saved, values };
}

/** Puts removed reviews back exactly as they were. */
export function restoreReviews(removed: RemovedReviews) {
  try {
    for (const [key, value] of removed.values) localStorage.setItem(key, value);
  } catch {
    // Storage unavailable.
  }
  writeStorage(STORAGE_KEYS.saved, removed.saved);
}

/** Saved reviews of games that ended more than `days` days ago. */
export const olderThan = (saved: SavedGame[], days: number, now = Date.now()) => saved.filter((s) => s.g.end_time * 1000 < now - days * 86_400_000);
