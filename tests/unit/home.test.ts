import { beforeEach, describe, expect, it, vi } from 'vitest';
import { dayKey, dayLabel, relativeDay } from '@/lib/format';
import { forgetPlayer, removeSavedGame, restorePlayer, restoreSavedGame, savedGames, type SavedGame } from '@/lib/savedGames';
import { readStorage, writeStorage } from '@/lib/storage';

describe('relativeDay', () => {
  const now = new Date(2026, 10, 30, 15, 0).getTime();
  const at = (y: number, m: number, d: number, h = 9) => new Date(y, m, d, h).getTime();
  it('uses Today, Yesterday and days ago within a week', () => {
    expect(relativeDay(at(2026, 10, 30, 1), now)).toBe('Today');
    expect(relativeDay(at(2026, 10, 29, 23), now)).toBe('Yesterday');
    expect(relativeDay(at(2026, 10, 27), now)).toBe('3d ago');
    expect(relativeDay(at(2026, 10, 24), now)).toBe('6d ago');
  });
  it('shows the date after a week, with the year only for earlier years', () => {
    expect(relativeDay(at(2026, 10, 23), now)).not.toMatch(/2026/);
    expect(relativeDay(at(2026, 10, 23), now)).toMatch(/23/);
    expect(relativeDay(at(2025, 0, 29), now)).toMatch(/2025/);
  });
});

describe('dayLabel', () => {
  const now = new Date(2026, 10, 30, 15, 0).getTime();
  const at = (y: number, m: number, d: number, h = 9) => new Date(y, m, d, h).getTime();
  it('says Today and Yesterday, then the date, with the year only for earlier years', () => {
    expect(dayLabel(at(2026, 10, 30, 0), now)).toBe('Today');
    expect(dayLabel(at(2026, 10, 29, 23), now)).toBe('Yesterday');
    expect(dayLabel(at(2026, 10, 27), now)).toMatch(/27/);
    expect(dayLabel(at(2026, 10, 27), now)).not.toMatch(/2026/);
    expect(dayLabel(at(2025, 10, 27), now)).toMatch(/2025/);
  });
  it('groups times on the same local day together', () => {
    expect(dayKey(at(2026, 10, 30, 0))).toBe(dayKey(at(2026, 10, 30, 23)));
    expect(dayKey(at(2026, 10, 30, 0))).not.toBe(dayKey(at(2026, 10, 29, 23)));
  });
});

describe('undo helpers', () => {
  beforeEach(() => {
    const data = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
    });
  });

  it('puts a removed saved game back in its place', () => {
    const game = (url: string) => ({ g: { url }, user: 'me', at: 0 }) as unknown as SavedGame;
    writeStorage('cr:saved', [game('a'), game('b'), game('c')]);
    const [, b] = savedGames();
    removeSavedGame('b');
    expect(savedGames().map((s) => s.g.url)).toEqual(['a', 'c']);
    restoreSavedGame(b, 1);
    expect(savedGames().map((s) => s.g.url)).toEqual(['a', 'b', 'c']);
  });

  it('puts a forgotten player back in its place', () => {
    writeStorage('cr:recent', ['x', 'lichess:y', 'z']);
    const index = forgetPlayer('lichess:y');
    expect(readStorage<string[]>('cr:recent')).toEqual(['x', 'z']);
    restorePlayer('lichess:y', index);
    expect(readStorage<string[]>('cr:recent')).toEqual(['x', 'lichess:y', 'z']);
  });
});
