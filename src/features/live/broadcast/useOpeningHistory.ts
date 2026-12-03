'use client';

// The game against the Lichess Masters database, through our own /api/explorer/masters (which
// holds the token and caches each position for a week). Positions are asked for one at a time,
// in order, and asking stops at the novelty. Answers are kept for the visit, so switching boards
// in the same opening costs nothing.
import { useEffect, useMemo, useState } from 'react';
import { parseMasterPosition, type MasterPosition } from '@/lib/api/explorer';
import { mastersKey, theoryLine, type TheoryLine } from '@/lib/live/theory';
import type { VerboseMove } from '@/types';

const RETRY_AFTER_MS = 60_000;
const known = new Map<string, MasterPosition>();
/** While the database is unreachable, nobody asks again before this time. */
let retryAt = 0;

async function fetchPosition(fen: string, signal: AbortSignal): Promise<MasterPosition | null> {
  const response = await fetch(`/api/explorer/masters?fen=${encodeURIComponent(fen)}`, { signal });
  if (!response.ok) {
    retryAt = Date.now() + RETRY_AFTER_MS;
    return null;
  }
  return parseMasterPosition(await response.json());
}

export interface OpeningHistory extends TheoryLine {
  /** The database couldn't be reached; it will be tried again. */
  unavailable: boolean;
}

export function useOpeningHistory(fens: string[], moves: VerboseMove[]): OpeningHistory {
  const [version, setVersion] = useState(0);
  const [unavailable, setUnavailable] = useState(false);
  // `version` marks new entries in `known`.
  const line = useMemo(() => theoryLine(fens, moves, known), [fens, moves, version]); // eslint-disable-line react-hooks/exhaustive-deps
  const next = line.next;
  const fen = next >= 0 ? fens[next] : null;

  useEffect(() => {
    if (!fen) return;
    const controller = new AbortController();
    const wait = Math.max(0, retryAt - Date.now());
    const timer = setTimeout(async () => {
      try {
        const position = await fetchPosition(fen, controller.signal);
        if (controller.signal.aborted) return;
        if (position) {
          known.set(mastersKey(fen), position);
          setUnavailable(false);
        } else setUnavailable(true);
        setVersion((v) => v + 1);
      } catch {
        if (!controller.signal.aborted) {
          retryAt = Date.now() + RETRY_AFTER_MS;
          setUnavailable(true);
          setVersion((v) => v + 1);
        }
      }
    }, wait);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
    // `version` re-runs the effect after a failure, so the same position is retried after the wait.
  }, [fen, version]);

  return { ...line, unavailable };
}
