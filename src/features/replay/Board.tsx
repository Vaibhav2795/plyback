'use client';

import { chessJsAt } from '@/lib/chess/variant';
import type { CSSProperties } from 'react';
import { cx } from '@/components/ui/cx';
import { Piece } from '@/components/ui/Piece';
import { boardFromFen, isDarkSquare, squaresInView } from '@/lib/chess/fen';
import { CLASSIFICATIONS } from '@/lib/constants';
import type { VerboseMove } from '@/types';
import { Arrows } from './Arrows';
import { PromotionPicker } from './PromotionPicker';
import { useReview } from './ReviewProvider';
import { useBoardInput } from './useBoardInput';
import styles from './Board.module.css';

/** CSS offsets that make the moved piece slide from its origin. */
function slideFrom(last: VerboseMove, flipped: boolean): CSSProperties {
  const direction = flipped ? -1 : 1;
  const files = ('abcdefgh'.indexOf(last.from[0]) - 'abcdefgh'.indexOf(last.to[0])) * direction;
  const ranks = (Number(last.to[1]) - Number(last.from[1])) * direction;
  return { '--dx': `${files * 100}%`, '--dy': `${ranks * 100}%` } as CSSProperties;
}

function checkedKing(fen: string): string | null {
  const chess = chessJsAt(fen);
  if (!chess.in_check()) return null;
  return [...boardFromFen(fen)].find(([, p]) => p.type === 'k' && p.color === chess.turn())?.[0] ?? null;
}

export function Board() {
  const { view, board, rating, arrows, review } = useReview();
  const { targets, promotion, promote, handlers } = useBoardInput();
  if (!view || !review) return null;
  const pieces = boardFromFen(view.fen);
  const last = view.last;
  const king = checkedKing(view.fen);
  const animate = !view.offGame && !!last && board.ply === board.previousPly + 1;
  const hintSquare = board.challenge?.hint === 1 && !board.challenge.shown ? review.evals[board.challenge.index]?.best?.slice(0, 2) : null;
  const bad = rating === 'mistake' || rating === 'blunder';

  return (
    <div className={styles.box}>
      <div className={styles.board} data-testid="board" {...handlers}>
        {squaresInView(board.flipped).map((square, index) => {
          const piece = pieces.get(square);
          const moved = !!last && (square === last.from || square === last.to);
          const className = cx(
            styles.square,
            isDarkSquare(square) ? styles.dark : styles.light,
            board.selected === square && styles.selected,
            !!board.selected && targets.has(square) && styles.target,
            hintSquare === square && styles.hint,
            moved && styles.highlight,
            moved && bad && styles.bad,
            king === square && styles.check,
          );
          const slides = animate && square === last?.to;
          return (
            <div key={square} className={className} data-square={square}>
              {index % 8 === 0 && <span className={cx(styles.coordinate, styles.rank)}>{square[1]}</span>}
              {index >= 56 && <span className={cx(styles.coordinate, styles.file)}>{square[0]}</span>}
              {piece && (
                <Piece
                  key={slides ? `slide-${board.ply}` : 'still'}
                  color={piece.color}
                  type={piece.type}
                  className={cx(styles.piece, slides && styles.animate)}
                  style={slides && last ? slideFrom(last, board.flipped) : undefined}
                />
              )}
              {rating && last?.to === square && (
                <span className={styles.badge} style={{ background: `var(--${rating})` }} title={CLASSIFICATIONS[rating].label}>
                  {CLASSIFICATIONS[rating].symbol}
                </span>
              )}
            </div>
          );
        })}
      </div>
      <Arrows arrows={arrows} flipped={board.flipped} />
      {promotion && <PromotionPicker colour={promotion.color} onPick={promote} />}
    </div>
  );
}
