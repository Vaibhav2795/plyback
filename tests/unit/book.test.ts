// Book moves on the broadcast page: the masters database's thresholds (count and share), leaving
// book (novelty or rare move), never returning to it, and the engine's veto.
import { describe, expect, it } from 'vitest';
import { BOOK_MIN_GAMES, BOOK_MIN_SHARE } from '@/config/book';
import { lastBookMove } from '@/features/live/broadcast/useBroadcastGame';
import { bookDividerText } from '@/features/live/broadcast/parts';
import { bookStates, rateMoves, type BookState } from '@/features/live/viewer/useLiveEvals';
import type { MasterPosition } from '@/lib/api/explorer';
import { historyFromMoves } from '@/lib/live/feed';
import { isBookMove, mastersKey, theoryLine } from '@/lib/live/theory';
import type { EngineEval, ReviewedMove } from '@/types';

/** A database answer: each move's game count (split evenly), the position's total is their sum. */
const position = (moves: Record<string, number>, opening?: string): MasterPosition => {
  const list = Object.entries(moves).map(([san, n]) => ({ san, white: n / 2, draws: n / 4, black: n / 4 }));
  const total = Object.values(moves).reduce((sum, n) => sum + n, 0);
  return { white: total / 2, draws: total / 4, black: total / 4, moves: list, topGames: [], opening: opening ? { eco: 'B07', name: opening } : undefined };
};

/** The database for a line: one answer per position, in order. */
function database(line: string, answers: (MasterPosition | null)[]) {
  const { fens, moves } = historyFromMoves(line);
  const map = new Map<string, MasterPosition>();
  answers.forEach((answer, i) => answer && map.set(mastersKey(fens[i]), answer));
  return { fens, moves, map };
}

describe('the book thresholds', () => {
  it('are in one config: 5 games and 2%', () => {
    expect(BOOK_MIN_GAMES).toBe(5);
    expect(BOOK_MIN_SHARE).toBe(0.02);
  });

  it('need both enough games and a big enough share', () => {
    expect(isBookMove(5, 250)).toBe(true); // exactly 5 games, exactly 2%
    expect(isBookMove(4, 10)).toBe(false); // 40%, but only 4 games
    expect(isBookMove(5, 251)).toBe(false); // 5 games, just under 2%
    expect(isBookMove(400, 30000)).toBe(false); // many games, 1.3%
    expect(isBookMove(0, 0)).toBe(false);
  });
});

describe('leaving book', () => {
  it('keeps moves in book while both thresholds hold, then marks a novelty (no master games)', () => {
    const { fens, moves, map } = database('e4 d6 d4 Nf6 a3', [
      position({ e4: 5000, d4: 4000 }),
      position({ c5: 2000, d6: 100 }, 'Pirc Defence'),
      position({ d4: 90, Nf3: 10 }),
      position({ Nf6: 80, g6: 20 }, 'Pirc Defence'),
      position({ Nc3: 70, f3: 10 }),
    ]);
    const line = theoryLine(fens, moves, map);
    expect(line.entries.map((e) => e.status)).toEqual(['theory', 'theory', 'theory', 'theory', 'novelty']);
    expect(line.theoryPlies).toBe(4);
    expect(line.entries[4]).toMatchObject({ instead: { san: 'Nc3', games: 70 } });
  });

  it('calls a move masters played too rarely "out of book", with its count', () => {
    // 4 games: under the count.
    const few = database('e4 d6 d4 Nf6 a3', [position({ e4: 5000 }), position({ d6: 100 }), position({ d4: 90 }), position({ Nf6: 80 }), position({ Nc3: 70, a3: 4 })]);
    expect(theoryLine(few.fens, few.moves, few.map).entries[4]).toMatchObject({ status: 'rare', games: 4 });
    // A rare sideline: 30 games, but 1% of the position's 3000.
    const sideline = database('e4 c6', [position({ e4: 5000 }), position({ c5: 2970, c6: 30 })]);
    const line = theoryLine(sideline.fens, sideline.moves, sideline.map);
    expect(line.entries.map((e) => e.status)).toEqual(['theory', 'rare']);
    expect(line.entries[1]).toMatchObject({ games: 30, instead: { san: 'c5', games: 2970 } });
    expect(line.theoryPlies).toBe(1);
    // And it stops asking: nothing after the move that left book is needed.
    expect(line.next).toBe(-1);
  });

  it('never returns to book, even when a later position transposes back into theory', () => {
    // 1.Nf3 d5 2.d4 reaches the 1.d4 d5 2.Nf3 position; here 1...d5 is too rare to be book.
    const { fens, moves, map } = database('Nf3 d5 d4 Nf6', [
      position({ Nf3: 9000, d4: 50000 }),
      position({ Nf6: 50000, d5: 600 }), // 600 of 50600: 1.2%
      position({ d4: 500, g3: 100 }),
      position({ Nf6: 20000, c5: 1000 }), // the main line's position: Nf6 is theory here
    ]);
    const line = theoryLine(fens, moves, map);
    expect(line.entries.map((e) => e.status)).toEqual(['theory', 'rare', 'out', 'out']);
  });
});

describe('rating book moves', () => {
  const evaluation = (cp: number, best: string | null = null): EngineEval => ({ cp, mate: null, best, pv: [] });
  const { fens, moves } = historyFromMoves('e4 e5 Nf3 Nc6 Bc4 Nd4');
  const flat = fens.map(() => evaluation(20));
  const kinds = (rated: (ReviewedMove | null)[]) => rated.map((r) => r?.classification ?? null);

  it('rates book moves as Book, then the engine takes over', () => {
    const book: BookState[] = ['book', 'book', 'book', 'out', 'out', 'out'];
    const rated = rateMoves(fens, moves, flat, 0, book);
    expect(kinds(rated).slice(0, 3)).toEqual(['book', 'book', 'book']);
    expect(rated.slice(3).every((r) => r && r.classification !== 'book')).toBe(true);
    expect(lastBookMove(rated)).toBe(2);
  });

  it('gives each move exactly one rating, and "best" only for the engine’s top move', () => {
    const evals = fens.map((_, i) => evaluation(20, i === 3 ? 'b8c6' : 'a2a3'));
    const rated = rateMoves(fens, moves, evals, 0, moves.map((): BookState => 'out'));
    expect(rated.every((r) => r && typeof r.classification === 'string')).toBe(true);
    // 2...Nc6 (b8c6) matches the engine's choice at depth; the others don't, so they're rated by loss.
    expect(kinds(rated)).toEqual(['excellent', 'excellent', 'excellent', 'best', 'excellent', 'excellent']);
  });

  it('lets the engine veto a book move it calls a mistake, and the game leaves book there', () => {
    // 3...Nd4 is in the database here, but the engine says it drops 3 pawns.
    const evals = [...flat.slice(0, 5), evaluation(20), evaluation(320)];
    const rated = rateMoves(fens, moves, evals, 0, ['book', 'book', 'book', 'book', 'book', 'book']);
    expect(kinds(rated)).toEqual(['book', 'book', 'book', 'book', 'book', 'blunder']);
    // A rejected move early on ends book for every move after it.
    const early = [flat[0], flat[1], ...fens.slice(2).map(() => evaluation(320))];
    expect(kinds(rateMoves(fens, moves, early, 0, ['book', 'book', 'book', 'book', 'book', 'book']))).toEqual([
      'book',
      'blunder',
      'excellent',
      'excellent',
      'excellent',
      'excellent',
    ]);
  });

  it('waits for the database before rating a move it may still call book', () => {
    const rated = rateMoves(fens, moves, flat, 0, ['book', 'book', 'pending', 'pending', 'pending', 'pending']);
    expect(kinds(rated)).toEqual(['book', 'book', null, null, null, null]);
  });

  it('reads book states from the theory line; nothing is book while the database is down', () => {
    const entries = [{ status: 'theory' }, { status: 'rare' }, { status: 'out' }, { status: 'pending' }] as never[];
    expect(bookStates(entries, false)).toEqual(['book', 'out', 'out', 'pending']);
    expect(bookStates([{ status: 'pending' }] as never[], true)).toEqual(['out']);
  });

  it('keeps forced moves forced', () => {
    // 1.e4 f5 2.Qh5+: g6 is Black's only legal move.
    const forced = historyFromMoves('e4 f5 Qh5+ g6');
    const rated = rateMoves(forced.fens, forced.moves, forced.fens.map(() => evaluation(0)), 0, forced.moves.map((): BookState => 'book'));
    expect(kinds(rated)).toEqual(['book', 'book', 'book', 'forced']);
  });
});

describe('the book divider', () => {
  it('names the last book move and the opening', () => {
    expect(bookDividerText({ last: 17, opening: 'Pirc Defence: Austrian Attack' })).toBe('Book until move 9 · Pirc Defence: Austrian Attack');
    expect(bookDividerText({ last: 16, opening: null })).toBe('Book until move 9');
  });
});
