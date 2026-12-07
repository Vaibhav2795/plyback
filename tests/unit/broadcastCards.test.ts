// The broadcast page's cards and graph: folded standings, rated phases, the graph's scale.
import { describe, expect, it } from 'vitest';
import { cardsLayout, formatScore, graphLevel, matchScore, missingRuns, notEnoughText, ratedPhases, spentWords, standingsRows, timeWords } from '@/features/live/broadcast/parts';
import type { Standing } from '@/features/live/broadcast/roundStore';
import type { SideAccuracy } from '@/features/live/broadcast/useBroadcastGame';

const table: Standing[] = Array.from({ length: 10 }, (_, i) => ({ rank: i + 1, name: `P${i + 1}`, score: 10 - i, played: 9 }));
const names = (rows: (Standing | 'gap')[]) => rows.map((row) => (row === 'gap' ? '…' : row.name));

describe('folded standings', () => {
  it('show the top six, then this game’s players further down, with gaps marked', () => {
    expect(names(standingsRows(table, ['P8', 'P10']))).toEqual(['P1', 'P2', 'P3', 'P4', 'P5', 'P6', '…', 'P8', '…', 'P10']);
    expect(names(standingsRows(table, ['P7', 'P2']))).toEqual(['P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'P7']);
    expect(names(standingsRows(table, ['P1', 'P3']))).toEqual(['P1', 'P2', 'P3', 'P4', 'P5', 'P6']);
    expect(names(standingsRows(table.slice(0, 4), ['P4']))).toEqual(['P1', 'P2', 'P3', 'P4']);
  });
});

describe('accuracy phases', () => {
  const row = (side: 'w' | 'b', opening: number | null, middlegame: number | null): SideAccuracy => ({
    side,
    overall: 90,
    count: 10,
    phases: { Opening: opening, Middlegame: middlegame, Endgame: null },
  });

  it('hide a phase neither player has a rated move in', () => {
    expect(ratedPhases([row('w', null, 88), row('b', null, 91)])).toEqual(['Middlegame']);
    expect(ratedPhases([row('w', 95, 88), row('b', null, 91)])).toEqual(['Opening', 'Middlegame']);
    expect(ratedPhases([row('w', null, null), row('b', null, null)])).toEqual([]);
  });
});

describe('the eval graph', () => {
  it('is clamped to ±5 on the win% scale, level in the middle', () => {
    expect(graphLevel(0)).toBeCloseTo(0.5);
    expect(graphLevel(500)).toBe(1);
    expect(graphLevel(-500)).toBe(0);
    expect(graphLevel(10000)).toBe(1);
    expect(graphLevel(-10000)).toBe(0);
    // The win% shape: the first pawn moves the line more than the fifth.
    expect(graphLevel(100) - graphLevel(0)).toBeGreaterThan(graphLevel(500) - graphLevel(400));
  });

  it('finds the stretches still waiting for a value', () => {
    expect(missingRuns([1, undefined, undefined, 1, undefined])).toEqual([
      [1, 2],
      [4, 4],
    ]);
    expect(missingRuns([1, 1])).toEqual([]);
  });
});

describe('move times in words', () => {
  it('reads a spend and the clock in full, for the title and screen readers', () => {
    expect(spentWords(12)).toBe('12 s');
    expect(spentWords(8 * 60 + 10)).toBe('8 min 10 s');
    expect(spentWords(3912)).toBe('1 h 5 min 12 s');
    expect(timeWords({ spent: 480, left: 4530, longThink: false, trouble: false })).toEqual(['spent 8 min', '1:15:30 left on the clock']);
    expect(timeWords({ spent: null, left: 200, longThink: false, trouble: true })).toEqual(['3:20 left on the clock', 'time trouble']);
  });
});

describe('the details cards layout', () => {
  it('follows the number of standings rows', () => {
    expect(cardsLayout(0)).toBe('none');
    expect(cardsLayout(2)).toBe('row');
    expect(cardsLayout(4)).toBe('row');
    expect(cardsLayout(5)).toBe('split');
    expect(cardsLayout(100)).toBe('split');
  });

  it('shows a two-player match as a score, leader first', () => {
    const gukesh = { rank: 2, name: 'Gukesh D', title: 'GM', fed: 'IND', score: 3, played: 8 };
    const sindarov = { rank: 1, name: 'Sindarov, Javokhir', title: 'GM', fed: 'UZB', score: 5, played: 8 };
    expect(matchScore([gukesh, sindarov])).toEqual({ first: sindarov, second: gukesh, played: 8 });
    // Level: by rank.
    expect(matchScore([{ ...sindarov, score: 4, rank: 2 }, { ...gukesh, score: 4, rank: 1 }])?.first.name).toBe('Gukesh D');
    expect(matchScore(table)).toBeNull();
    expect([5, 5.5, 0.5, 0].map(formatScore)).toEqual(['5', '5½', '½', '0']);
  });
});

describe('no accuracy yet', () => {
  it('says why: still in opening theory, or how many rated moves so far', () => {
    expect(notEnoughText(0, true)).toBe('All moves so far are opening theory');
    expect(notEnoughText(0, false)).toBe('Not enough moves yet · 0 of 5 rated');
    expect(notEnoughText(2, false)).toBe('Not enough moves yet · 2 of 5 rated');
    expect(notEnoughText()).toBe('Not enough moves yet');
  });
});
