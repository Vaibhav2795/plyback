import { describe, expect, it } from 'vitest';
import { gameAccuracy, meanAccuracy, moveAccuracy } from '@/lib/analysis/accuracy';
import { classifyMove, rateLoss, terminalEval } from '@/lib/analysis/classify';
import { reasons, whatWentWrong } from '@/lib/analysis/explain';
import { numberedLine } from '@/features/replay/mobile/coach';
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
  it("matches Lichess's game accuracy, given Lichess's own evaluations", () => {
    // lichess.org/eKYneO8d (White mates on move 27): Lichess shows 88% for White and 70% for Black.
    // White's score after each move; mates as a huge score, which is capped like any other.
    const after = [
      18, 31, -28, -20, -29, -27, -24, -18, -10, -9, -15, 40, -25, -26, -25, 4, 0, 8, 2, -1, 2, 12, -27, -4, -54, -47, -50, -63, -55, -47, -88, -92, -83, -56,
      -269, -146, -140, -140, -454, -462, -443, -434, -446, 0, 0, 0, 0, 0, -4, -6, -11, 100000, 100000,
    ];
    const cps = [15, ...after];
    const moves = after.map((_, i) => ({ color: (i % 2 ? 'b' : 'w') as 'w' | 'b' }));
    const rated = moves.map((move, i) => {
      const sign = move.color === 'w' ? 1 : -1;
      return { before: winPercent(sign * cps[i]), after: winPercent(sign * cps[i + 1]) };
    });
    expect(Math.round(gameAccuracy(moves, rated, (i) => moves[i].color === 'w')!)).toBe(88);
    expect(Math.round(gameAccuracy(moves, rated, (i) => moves[i].color === 'b')!)).toBe(70);
    expect(gameAccuracy(moves, [], () => true)).toBeNull();
  });

  it('explains quiet moves by what they do, not with a stock sentence', () => {
    // Taking back after a trade is a recapture, not a free piece.
    expect(reasons('4k3/8/8/3n4/8/8/3R4/4K3 w - - 0 1', 'd2d5', { lastMove: { to: 'd5', captured: 'n' } })[0]).toBe(
      'It takes back the knight on d5, so the knight trade is even.',
    );
    expect(reasons('4k3/8/8/8/8/8/3R4/R3K3 w - - 0 30', 'a1d1')).toContain('It doubles the rooks on the d-file, so they work together.');
    expect(reasons('4k3/8/8/8/8/2N5/8/4K3 w - - 0 30', 'c3d5')).toContain(
      'The knight settles on d5, a strong central square that no enemy pawn can chase it from.',
    );
    expect(reasons('4k3/8/8/4p3/8/8/3P4/4K3 w - - 0 30', 'd2d4')).toContain("It's a pawn break: it challenges the pawn on e5 to open lines for your pieces.");
    expect(reasons('6k1/5ppp/3b4/8/7q/8/5PPP/5RK1 w - - 0 30', 'g2g3')).toContain('It stops the threat of Qxh2 with checkmate.');
    // Nothing else to say: the engine's plan.
    expect(reasons('4k3/8/8/8/8/8/8/1N2K3 w - - 0 30', 'b1a3', { pv: ['b1a3', 'e8d7', 'a3c4'] })[0]).toBe("It prepares Nc4, the engine's follow-up after Kd7.");
  });

  it('numbers the best reply line from either side', () => {
    const start = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
    expect(numberedLine(start, 0, ['e2e4', 'e7e5', 'g1f3'])).toBe('1.e4 e5 2.Nf3');
    expect(numberedLine('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1', 1, ['e7e5', 'g1f3'])).toBe('1…e5 2.Nf3');
    expect(numberedLine(start, 0, [])).toBeNull();
  });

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
