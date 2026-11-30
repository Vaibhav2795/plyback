'use client';

// Where the replay is: the ply on the board, orientation, panel, autoplay and the
// optional challenge or variation sitting on top of the game.
import { useState } from 'react';
import { parsePgn } from '@/lib/chess/pgn';
import type { OpenGame, PanelTab } from '@/state/GameSession';
import type { Challenge, Variation } from './types';

export interface BoardState {
  id: number;
  ply: number;
  /** The ply shown before this one; a single step forward animates. */
  previousPly: number;
  flipped: boolean;
  panel: PanelTab;
  playing: boolean;
  challenge: Challenge | null;
  variation: Variation | null;
  selected: string | null;
  /** Moves already quizzed in this game. */
  quizzed: number[];
}

function initialBoard(open: OpenGame | null): BoardState {
  // Counted from the game itself: the review may not be ready on the first render.
  const plies = open?.ply ? parsePgn(open.record.source.pgn).moves.length : 0;
  const ply = Math.max(0, Math.min(open?.ply ?? 0, plies));
  return {
    id: open?.id ?? 0,
    ply,
    previousPly: ply,
    flipped: open?.record.colour === 'black',
    panel: open?.panel ?? (open?.ply ? 'explore' : 'review'),
    playing: false,
    challenge: null,
    variation: null,
    selected: null,
    quizzed: [],
  };
}

export function useBoardState(open: OpenGame | null) {
  const [state, setState] = useState(() => initialBoard(open));
  if (state.id !== (open?.id ?? 0)) setState(initialBoard(open));
  return [state, setState] as const;
}

/** Changes that put a different ply of the game on the board. */
export const atPly = (state: BoardState, ply: number): Partial<BoardState> => ({
  ply,
  previousPly: state.ply,
  playing: false,
  challenge: null,
  variation: null,
  selected: null,
});
