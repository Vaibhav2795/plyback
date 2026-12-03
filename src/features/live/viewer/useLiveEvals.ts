'use client';

// The engine on a live game, in two passes over one worker:
//   1. the newest position, in full (for the eval bar);
//   2. a quick pass (depth 8, a few hundredths of a second each) over every other position from
//      move 1 forward, so the eval graph fills left to right within seconds;
//   3. the full pass: the position being looked at (and the one before it, to rate that move),
//      then the rest from newest to oldest. Full results replace the quick ones.
// Only full results rate moves and count for accuracy. Results are kept by position, so new
// moves never redo old work.
import { useEffect, useMemo, useRef, useState } from 'react';
import { liveEngine } from '@/hooks/useEngine';
import { classifyMove } from '@/lib/analysis/classify';
import { LOSS_THRESHOLDS } from '@/lib/constants';
import { evaluate } from '@/lib/engine/evaluate';
import { isAbort } from '@/lib/engine/stockfish';
import { plyOfFen } from '@/lib/live/feed';
import type { TheoryEntry } from '@/lib/live/theory';
import type { EngineEval, ReviewedMove, VerboseMove } from '@/types';

export const LIVE_DEPTH = 14;
/** The quick pass: enough for the graph's shape, not for rating moves. */
export const QUICK_DEPTH = 8;
/** Without opening data (Lichess TV), the first moves are book unless they lose a lot. */
const BOOK_PLIES = 6;

/** Per move, from the masters database: in book, out of it, or not known yet. */
export type BookState = 'book' | 'out' | 'pending';

/** Book states from the theory line. While the database can't be reached, nothing is book. */
export function bookStates(entries: TheoryEntry[], unavailable: boolean): BookState[] {
  return entries.map((entry) => (entry.status === 'theory' ? 'book' : entry.status === 'pending' && !unavailable ? 'pending' : 'out'));
}

export interface Step {
  index: number;
  quick: boolean;
}

/** What to evaluate next (see the order at the top), or null when everything is done. */
export function nextStep(fens: string[], full: ReadonlyMap<string, EngineEval>, quick: ReadonlyMap<string, EngineEval>, focus: number): Step | null {
  const last = fens.length - 1;
  if (last < 0) return null;
  if (!full.has(fens[last])) return { index: last, quick: false };
  for (let i = 0; i < last; i++) if (!full.has(fens[i]) && !quick.has(fens[i])) return { index: i, quick: true };
  if (focus >= 0 && focus <= last && !full.has(fens[focus])) return { index: focus, quick: false };
  // The position before the viewed move, so that move can be rated.
  if (focus > 0 && !full.has(fens[focus - 1])) return { index: focus - 1, quick: false };
  for (let i = last - 1; i >= 0; i--) if (!full.has(fens[i])) return { index: i, quick: false };
  return null;
}

/**
 * Ratings for every move whose positions before and after are both evaluated.
 *
 * With `book` (broadcasts, from the masters database), a move is Book only when the database
 * says so, every move before it was Book too, and the engine doesn't call it a mistake or a
 * blunder (then it gets the engine's rating, and the game is out of book from there). A move
 * still waiting on the database isn't rated yet. Forced moves (one legal move) stay Forced.
 *
 * Without `book` (Lichess TV), the first six moves are book unless they lose a lot; `firstPly`
 * is the move number the list starts at, when it starts mid-game.
 */
export function rateMoves(
  fens: string[],
  moves: VerboseMove[],
  evals: (EngineEval | undefined)[],
  firstPly = 0,
  book: BookState[] | null = null,
): (ReviewedMove | null)[] {
  if (!book) {
    const game = { fens, moves, evals: evals as EngineEval[], bookPlies: Math.max(0, BOOK_PLIES - firstPly) };
    return moves.map((_, i) => (evals[i] && evals[i + 1] ? classifyMove(game, i) : null));
  }
  const game = { fens, moves, evals: evals as EngineEval[], bookPlies: 0 };
  let inBook = true;
  return moves.map((_, i) => {
    const state: BookState = inBook ? (book[i] ?? 'pending') : 'out';
    if (state === 'pending') return null;
    if (state === 'out') inBook = false;
    if (!evals[i] || !evals[i + 1]) return null;
    const rating = classifyMove(game, i);
    if (state !== 'book' || rating.classification === 'forced') return rating;
    if (rating.loss < LOSS_THRESHOLDS.mistake) return { ...rating, classification: 'book' };
    // Theory the engine rejects: rated as played, and the game has left book.
    inBook = false;
    return rating;
  });
}

export function useLiveEvals(fens: string[], moves: VerboseMove[], focus: number, book: BookState[] | null = null) {
  const full = useRef(new Map<string, EngineEval>());
  const quick = useRef(new Map<string, EngineEval>());
  const [version, setVersion] = useState(0);
  const [failed, setFailed] = useState(false);
  const latest = useRef({ fens, focus });
  useEffect(() => {
    latest.current = { fens, focus };
  });

  // One loop for the page's lifetime; each pass picks the most useful position left.
  const [wake, setWake] = useState(0);
  const running = useRef<AbortController | null>(null);
  useEffect(() => {
    if (running.current) return;
    const controller = new AbortController();
    running.current = controller;
    (async () => {
      try {
        const engine = liveEngine();
        await engine.init();
        for (;;) {
          const { fens: now, focus: viewing } = latest.current;
          const step = nextStep(now, full.current, quick.current, viewing);
          if (!step || controller.signal.aborted) break;
          const fen = now[step.index];
          const result = await evaluate(engine, fen, step.quick ? QUICK_DEPTH : LIVE_DEPTH, controller.signal);
          if (controller.signal.aborted) break;
          (step.quick ? quick : full).current.set(fen, result);
          setVersion((v) => v + 1);
        }
      } catch (error) {
        if (!isAbort(error) && !controller.signal.aborted) setFailed(true);
      } finally {
        if (running.current === controller) running.current = null;
      }
    })();
    return () => {
      controller.abort();
      if (running.current === controller) running.current = null;
    };
  }, [wake]);
  // New positions or a new focus restart the loop if it had finished.
  useEffect(() => {
    if (!running.current) setWake((w) => w + 1);
  }, [fens.length, focus]);

  return useMemo(() => {
    const evals = fens.map((fen) => full.current.get(fen));
    // The graph: full results where there are some, quick ones meanwhile.
    const graph = fens.map((fen, i) => evals[i] ?? quick.current.get(fen));
    return { evals, graph, rated: rateMoves(fens, moves, evals, fens.length ? plyOfFen(fens[0]) : 0, book), failed };
    // `version` marks new results in the maps.
  }, [fens, moves, failed, version, book]); // eslint-disable-line react-hooks/exhaustive-deps
}
