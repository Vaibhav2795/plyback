import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SavedGame } from '@/lib/savedGames';
import { entryBytes, formatBytes, olderThan, plybackEntries, removeReviews, restoreReviews, reviewBytes, totalBytes } from '@/lib/storageUsage';
import { onStorageFull, writeStorage } from '@/lib/storage';

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    get length() {
      return data.size;
    },
    key: (i: number) => [...data.keys()][i] ?? null,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
    data,
  };
}

const entry = (url: string, endDaysAgo: number): SavedGame =>
  ({
    g: { url, end_time: Math.floor((Date.now() - endDaysAgo * 86_400_000) / 1000), white: { username: 'a' }, black: { username: 'b' } },
    user: 'a',
    at: 0,
  }) as unknown as SavedGame;

describe('storage size', () => {
  it('counts two bytes per character of key and value', () => {
    expect(entryBytes('cr:x', 'abc')).toBe(14);
  });

  it("adds up only Plyback's keys", () => {
    const storage = memoryStorage({ 'cr:saved': '[]', 'cr:g:u:12': 'x'.repeat(100), 'other-site': 'y'.repeat(5000) });
    const sizes = plybackEntries(storage);
    expect([...sizes.keys()].sort()).toEqual(['cr:g:u:12', 'cr:saved']);
    expect(totalBytes(sizes)).toBe(entryBytes('cr:saved', '[]') + entryBytes('cr:g:u:12', 'x'.repeat(100)));
  });

  it("counts a review's engine results at every depth", () => {
    const saved = entry('u', 1);
    const storage = memoryStorage({ 'cr:g:u:12': 'x'.repeat(100), 'cr:g:u:20': 'x'.repeat(300), 'cr:g:other:12': 'x'.repeat(999) });
    const bytes = reviewBytes(saved, plybackEntries(storage));
    expect(bytes).toBe(JSON.stringify(saved).length * 2 + entryBytes('cr:g:u:12', 'x'.repeat(100)) + entryBytes('cr:g:u:20', 'x'.repeat(300)));
  });

  it('formats sizes', () => {
    expect(formatBytes(12)).toBe('12 bytes');
    expect(formatBytes(320_400)).toBe('320 KB');
    expect(formatBytes(1_420_000)).toBe('1.4 MB');
  });

  it('finds reviews older than a number of days', () => {
    expect(olderThan([entry('new', 5), entry('old', 40), entry('older', 100)], 30).map((s) => s.g.url)).toEqual(['old', 'older']);
  });
});

describe('removing reviews', () => {
  let storage: ReturnType<typeof memoryStorage>;
  beforeEach(() => {
    storage = memoryStorage();
    vi.stubGlobal('localStorage', storage);
  });

  it('removes the entries and their engine results, and undo puts all back', () => {
    writeStorage('cr:saved', [entry('a', 1), entry('b', 2)]);
    storage.setItem('cr:g:a:12', 'A');
    storage.setItem('cr:g:a:20', 'A20');
    storage.setItem('cr:g:b:12', 'B');
    const removed = removeReviews(['a']);
    expect(JSON.parse(storage.getItem('cr:saved')!).map((s: SavedGame) => s.g.url)).toEqual(['b']);
    expect(storage.getItem('cr:g:a:12')).toBeNull();
    expect(storage.getItem('cr:g:a:20')).toBeNull();
    expect(storage.getItem('cr:g:b:12')).toBe('B');
    restoreReviews(removed);
    expect(JSON.parse(storage.getItem('cr:saved')!).map((s: SavedGame) => s.g.url)).toEqual(['a', 'b']);
    expect(storage.getItem('cr:g:a:20')).toBe('A20');
  });

  it('reports a full storage instead of deleting anything', () => {
    storage.setItem('cr:g:keep:12', 'K');
    vi.stubGlobal('localStorage', {
      ...storage,
      setItem: () => {
        throw new DOMException('full', 'QuotaExceededError');
      },
    });
    const full = vi.fn();
    const stop = onStorageFull(full);
    expect(writeStorage('cr:saved', [])).toBe(false);
    expect(full).toHaveBeenCalledTimes(1);
    expect(storage.getItem('cr:g:keep:12')).toBe('K');
    stop();
  });
});
