import { describe, expect, it } from 'vitest';
import { parsePgn } from '@/lib/chess/pgn';
import { averageAccuracy, byTimeOfDay, endingCounts, filterGames, headToHead, NO_FILTERS, opponentStrength, tally, winStreaks } from '@/lib/stats/aggregate';
import { summarisePlayer } from '@/lib/stats/compare';
import { analyseHabits } from '@/lib/stats/habits';
import { insights } from '@/lib/stats/insights';
import { buildOpeningTree, leavesBook, lineText, losingLines } from '@/lib/stats/openingTree';
import type { AnalysedGame } from '@/types';
import { record } from '../helpers/records';

describe('aggregates', () => {
  const games = [record('W'), record('W'), record('D'), record('L', { endReason: 'timeout' })];
  it('tallies with draws counting half', () => expect(tally(games)).toEqual({ w: 2, d: 1, l: 1, n: 4, score: 62.5 }));
  it('finds win streaks in newest-first lists', () =>
    expect(winStreaks([record('W'), record('L'), record('W'), record('W'), record('W')])).toEqual({ longest: 3, current: 1 }));
  it('averages only games with an accuracy', () =>
    expect(averageAccuracy([record('W', { accuracy: 80 }), record('W'), record('L', { accuracy: 90 })])).toBe(85));
  it('counts how games ended', () => expect(endingCounts(games, 'L')).toEqual([{ reason: 'timeout', count: 1 }]));
  it('buckets opponents by rating gap', () => {
    const buckets = opponentStrength([record('W', { opponentRating: 1700 }), record('L', { opponentRating: 1475 })]);
    expect(buckets.map((b) => b.tally.n)).toEqual([1, 0, 0, 1, 0]);
  });
  it('highlights the best time of day only with three games', () => {
    expect(byTimeOfDay(games).filter((s) => s.best)).toHaveLength(1);
    expect(byTimeOfDay(games.slice(0, 2)).filter((s) => s.best)).toHaveLength(0);
  });
  it('lists opponents most-played first', () => {
    const rows = headToHead([record('W', { opponent: 'b' }), record('W', { opponent: 'a' }), record('L', { opponent: 'a' })], '');
    expect(rows.map((r) => r.name)).toEqual(['a', 'b']);
    expect(headToHead(games, 'zzz')).toEqual([]);
  });
  it('filters by speed, result, colour and text', () => {
    const list = [record('W', { opponent: 'Magnus' }), record('L', { timeClass: 'rapid', colour: 'black', opening: 'French Defense' })];
    expect(filterGames(list, { ...NO_FILTERS, query: 'mag' })).toHaveLength(1);
    expect(filterGames(list, { ...NO_FILTERS, query: 'french' })).toHaveLength(1);
    expect(filterGames(list, { ...NO_FILTERS, speed: 'rapid', result: 'L', colour: 'black' })).toHaveLength(1);
    expect(filterGames(list, { ...NO_FILTERS, result: 'D' })).toHaveLength(0);
  });
  it('notices a weaker colour', () => {
    const list = [...Array.from({ length: 4 }, () => record('W')), ...Array.from({ length: 4 }, () => record('L', { colour: 'black' }))];
    expect(insights(list)[0]).toContain('Your Black repertoire needs the most work');
  });
  it('summarises a player for comparison', () => {
    const summary = summarisePlayer([record('W', { accuracy: 90 }), record('L', { colour: 'black', endReason: 'timeout' })]);
    expect([summary.all.score, summary.accuracy, summary.lossesOnTime]).toEqual([50, 90, 100]);
  });
});

describe('opening tree', () => {
  const games = [
    ...Array.from({ length: 4 }, () => record('L', {}, '1. e4 c5 2. Nf3 d6 *')),
    ...Array.from({ length: 4 }, () => record('W', {}, '1. e4 e5 2. Nf3 *')),
  ];
  it('counts results and finds the losing line', async () => {
    const root = await buildOpeningTree(games);
    expect(root.children.get('e4')).toMatchObject({ n: 8, w: 4 });
    expect(lineText(losingLines(root)[0])).toBe('1.e4 c5 2.Nf3 d6');
  });
  it('marks where games leave the named line', async () => {
    const game = record('L', {}, '1. e4 e5 2. Ke2 *');
    game.source.bookPly = 2;
    const root = await buildOpeningTree([game]);
    expect(leavesBook(root.children.get('e4')!.children.get('e5')!.children.get('Ke2')!)).toBe(true);
  });
});

describe('habits', () => {
  it('reports a piece left hanging again and again', () => {
    const games: AnalysedGame[] = Array.from({ length: 5 }, () => {
      const parsed = parsePgn('[TimeControl "600"]\n1. e4 e5 2. Nf3 Nc6 3. Ng5 Qxg5 *');
      const evals = parsed.fens.map((_, i) => ({ cp: i >= 5 ? -350 : 20, mate: null, best: i === 5 ? 'd8g5' : null, pv: [] }));
      return { ...parsed, record: record('L'), side: 'w', result: 'L', timeClass: 'rapid', opening: 'Test', bookPlies: 2, evals };
    });
    const report = analyseHabits(games);
    const hanging = report.habits.find((h) => h.id === 'hang');
    expect(hanging).toMatchObject({ games: 5, count: 5, title: 'You often leave pieces unprotected' });
    expect(hanging!.examples).toHaveLength(3);
    expect(report.habits.map((h) => h.impact)).toEqual([...report.habits.map((h) => h.impact)].sort((a, b) => b - a));
  });
});
