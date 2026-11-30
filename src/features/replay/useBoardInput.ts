'use client';

// Click or drag pieces on the replay board.
import { Chess } from 'chess.js';
import { useRef, useState, type PointerEvent } from 'react';
import { toUci } from '@/lib/chess/moves';
import type { PieceType, VerboseMove } from '@/types';
import { useReview } from './ReviewProvider';

const SWIPE_DISTANCE = 40;
/** Mostly sideways and long enough to be deliberate. */
const isSwipe = (dx: number, dy: number) => Math.abs(dx) > SWIPE_DISTANCE && Math.abs(dx) > 1.5 * Math.abs(dy);

export function useBoardInput() {
  const { view, board, select, commitMove, stopPlay, forward, back } = useReview();
  const pressed = useRef<string | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const [promotion, setPromotion] = useState<{ fen: string; move: VerboseMove } | null>(null);
  const fen = view?.fen ?? null;
  const targets = fen && board.selected ? new Chess(fen).moves({ square: board.selected, verbose: true }) : [];

  const play = (move: VerboseMove, promoteTo: PieceType = 'q') => {
    if (!fen) return;
    const chess = new Chess(fen);
    const made = chess.move({ from: move.from, to: move.to, promotion: promoteTo });
    setPromotion(null);
    if (made) commitMove(made, fen, chess.fen());
  };
  const tryTarget = (square: string) => {
    const matches = targets.filter((m) => m.to === square);
    if (!matches.length || !fen) return false;
    if (matches.length > 1 && matches[0].promotion) setPromotion({ fen, move: matches[0] });
    else play(matches[0]);
    return true;
  };

  /** The square under the pointer, from the board's own size. */
  const squareAt = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const column = Math.floor(((event.clientX - box.left) / box.width) * 8);
    const row = Math.floor(((event.clientY - box.top) / box.height) * 8);
    if (column < 0 || column > 7 || row < 0 || row > 7) return null;
    return `${'abcdefgh'[board.flipped ? 7 - column : column]}${board.flipped ? row + 1 : 8 - row}`;
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    start.current = { x: event.clientX, y: event.clientY };
    const square = squareAt(event);
    if (!square || !fen || board.challenge?.busy) return;
    stopPlay();
    pressed.current = square;
    if (board.selected && square !== board.selected && tryTarget(square)) {
      pressed.current = null;
      return;
    }
    const movable = new Chess(fen).moves({ square, verbose: true }).length > 0;
    select(board.selected === square || !movable ? null : square);
  };
  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    // On touch screens a sideways swipe steps through the game; tap a piece, then a square, to move.
    if (event.pointerType === 'touch' && start.current && isSwipe(event.clientX - start.current.x, event.clientY - start.current.y)) {
      pressed.current = null;
      select(null);
      if (event.clientX < start.current.x) forward();
      else back();
      return;
    }
    const square = squareAt(event);
    // Dragging a piece to another square also moves it.
    if (pressed.current && square && square !== pressed.current && board.selected === pressed.current) tryTarget(square);
    pressed.current = null;
  };

  const pending = promotion && promotion.fen === fen ? promotion.move : null;
  return {
    targets: new Set(targets.map((m) => toUci(m).slice(2, 4))),
    promotion: pending,
    promote: (piece: PieceType) => pending && play(pending, piece),
    handlers: { onPointerDown, onPointerUp },
  };
}
