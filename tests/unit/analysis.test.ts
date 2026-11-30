import { describe, expect, it } from 'vitest';
import { meanAccuracy, moveAccuracy } from '@/lib/analysis/accuracy';
import { classifyMove, rateLoss, terminalEval } from '@/lib/analysis/classify';
import { reasons, whatWentWrong } from '@/lib/analysis/explain';
import { turningPoints } from '@/lib/analysis/turningPoints';
import { formatEval, toWhiteScore, winPercent } from '@/lib/analysis/winPercent';
import { parsePgn } from '@/lib/chess/pgn';
import type { EngineEval } from '@/types';

const evaluation = (cp: number, best: string | null = null, mate: number | null = null): EngineEval => ({ cp, best, mate, pv: best ? [best] : [] });

describe('winPercent', () => {
  it('is even at zero and symmetric', () => {
    expect(winPercent(0)).toBe(50);
    expect(winPercent(300) + winPercent(-300)).toBeCloseTo(100);
  });
  it('saturates in decided positions', () => {
    expect(winPercent(10000)).toBeCloseTo(100);
    expect(winPercent(100)).toBeCloseTo(59.1, 1);
  });
  it('converts engine scores to White’s point of view', () => {
    expect(toWhiteScore({ type: 'cp', value: 40 }, 'b')).toEqual({ cp: -40, mate: null });
    expect(toWhiteScore({ type: 'mate', value: 2 }, 'w')).toEqual({ cp: 9980, mate: 2 });
  });
  it('formats evaluations', () => {
    expect(formatEval({ cp: 130, mate: null })).toBe('+1.3');
    expect(formatEval({ cp: -9970, mate: -3 })).toBe('-M3');
    expect(formatEval({ cp: -10000, mate: 0 })).toBe('0-1');
    expect(formatEval(null)).toBe('');
  });
});

describe('classify', () => {
  it.each([
    [0, 'excellent'],
    [1.999, 'excellent'],
    [2, 'good'],
    [4.999, 'good'],
    [5, 'inaccuracy'],
    [9.999, 'inaccuracy'],
    [10, 'mistake'],
    [19.999, 'mistake'],
    [20, 'blunder'],
  ])('rates a loss of %s as %s', (loss, expected) => {
    expect(rateLoss(loss)).toBe(expected);
  });

  const game = parsePgn('1. e4 e5 2. Ke2 *');
  const evals = (after: number, best = 'g1f3') => [20, 20, 20, after].map((cp) => evaluation(cp, best));

  it('marks book moves until the book runs out', () => {
    expect(classifyMove({ ...game, evals: evals(20), bookPlies: 4 }, 2).classification).toBe('book');
    expect(classifyMove({ ...game, evals: evals(-900), bookPlies: 4 }, 2).classification).toBe('blunder');
  });
  it('marks the engine’s choice as best', () => {
    expect(classifyMove({ ...game, evals: evals(20, 'e1e2'), bookPlies: 2 }, 2).classification).toBe('best');
  });
  it('marks the only legal move as forced', () => {
    const forced = parsePgn('1. e4 f5 2. Qh5+ g6 *');
    expect(classifyMove({ ...forced, evals: forced.fens.map(() => evaluation(0)), bookPlies: 2 }, 3).classification).toBe('forced');
  });
  it('recognises finished positions', () => {
    const mated = parsePgn('1. f3 e5 2. g4 Qh4# *');
    expect(terminalEval(mated.fens[4])).toMatchObject({ cp: -10000, mate: 0 });
    expect(terminalEval(mated.fens[0])).toBeNull();
  });
  it('collects turning points', () => {
    const move = (classification: 'good' | 'inaccuracy' | 'blunder', loss: number) => ({
      classification,
      loss,
      before: 50,
      after: 50,
      phase: 'Opening' as const,
    });
    expect(turningPoints([move('good', 3), move('inaccuracy', 7), move('inaccuracy', 8), move('blunder', 30)]).map((t) => t.index)).toEqual([2, 3]);
  });
});

describe('accuracy', () => {
  it('ignores book moves and caps at 100', () => {
    expect(moveAccuracy({ classification: 'book', loss: 0 })).toBeNull();
    expect(moveAccuracy({ classification: 'best', loss: 0 })).toBeCloseTo(100);
    expect(moveAccuracy({ classification: 'blunder', loss: 80 })).toBeLessThan(5);
  });
  it('weights bad moves through the harmonic mean', () => {
    expect(meanAccuracy([null])).toBeNull();
    expect(meanAccuracy([100, 100, 10])!).toBeLessThan(70);
  });
});

describe('explanations', () => {
  it('explains a mate and a free capture', () => {
    expect(reasons('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', 'a1a8')[0]).toBe('It is checkmate on the spot.');
    expect(reasons('4k3/8/8/3r4/8/8/3Q4/4K3 w - - 0 1', 'd2d5')[0]).toContain('for free');
  });
  it('says what a blunder allows', () => {
    const game = parsePgn('1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 *');
    const problems = whatWentWrong({
      fen: game.fens[5],
      after: game.fens[6],
      move: game.moves[5],
      evalBefore: evaluation(-30, 'g7g6'),
      evalAfter: evaluation(9990, 'h5f7', 1),
      rating: { classification: 'blunder', loss: 50, before: 53, after: 0, phase: 'Opening' },
    });
    expect(problems[0]).toBe('It allows a forced checkmate in 1.');
  });
});
