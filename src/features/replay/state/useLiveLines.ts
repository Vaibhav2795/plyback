'use client';

// The three best lines for the position on the board, updated while the engine thinks.
import { chessJsAt } from '@/lib/chess/variant';
import { useEffect, useRef, useState } from 'react';
import { liveEngine } from '@/hooks/useEngine';
import { toWhiteScore } from '@/lib/analysis/winPercent';
import { LIVE_DEPTH, LIVE_LINES } from '@/lib/constants';
import { isAbort } from '@/lib/engine/stockfish';

export interface LiveLine {
  cp: number;
  mate: number | null;
  pv: string[];
  depth: number;
}
export interface LiveAnalysis {
  fen: string | null;
  lines: LiveLine[];
  depth: number;
  done: boolean;
  error: string;
}
const EMPTY: LiveAnalysis = { fen: null, lines: [], depth: 0, done: false, error: '' };

/** Redraw at most this often while searching, and only once lines are meaningful. */
const MIN_UPDATE_MS = 400;
const MIN_SHOWN_DEPTH = 6;

async function search(fen: string, signal: AbortSignal, publish: (next: LiveAnalysis) => void) {
  const turn = chessJsAt(fen).turn();
  const state: LiveAnalysis = { ...EMPTY, fen, lines: [] };
  let lastUpdate = 0;
  await liveEngine().analyse(fen, {
    depth: LIVE_DEPTH,
    multiPv: LIVE_LINES,
    signal,
    onLine: (line) => {
      state.lines[line.rank - 1] = { ...toWhiteScore(line.score, turn), pv: line.pv, depth: line.depth };
      state.depth = Math.max(state.depth, line.depth);
      const now = performance.now();
      if (line.depth < MIN_SHOWN_DEPTH || now - lastUpdate <= MIN_UPDATE_MS) return;
      lastUpdate = now;
      publish({ ...state, lines: state.lines.slice() });
    },
  });
  publish({ ...state, lines: state.lines.slice(), done: true });
}

/** `fen` is null while live analysis is not wanted. */
export function useLiveLines(fen: string | null): LiveAnalysis {
  const [analysis, setAnalysis] = useState<LiveAnalysis>(EMPTY);
  const finished = useRef<LiveAnalysis>(EMPTY);

  useEffect(() => {
    if (!fen || chessJsAt(fen).game_over() || finished.current.fen === fen) return;
    const controller = new AbortController();
    const publish = (next: LiveAnalysis) => {
      if (controller.signal.aborted) return;
      if (next.done) finished.current = next;
      setAnalysis(next);
    };
    search(fen, controller.signal, publish).catch((error: unknown) => {
      if (!isAbort(error)) publish({ ...EMPTY, fen, error: error instanceof Error ? error.message : 'The engine failed to load.' });
    });
    return () => controller.abort();
  }, [fen]);

  if (!fen) return EMPTY;
  if (analysis.fen === fen) return analysis;
  // A position with no moves needs no search.
  return { ...EMPTY, fen, done: chessJsAt(fen).game_over() };
}
