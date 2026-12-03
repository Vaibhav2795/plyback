import { memo } from 'react';
import { boardFromFen, isDarkSquare, squaresInView } from '@/lib/chess/fen';
import { cx } from './cx';
import { Piece } from './Piece';
import styles from './MiniBoard.module.css';

/** A small, non-interactive picture of a position. `highlight` tints squares, e.g. the last move's. */
export const MiniBoard = memo(function MiniBoard({
  fen,
  flipped = false,
  className,
  highlight,
}: {
  fen: string | null;
  flipped?: boolean;
  className?: string;
  highlight?: readonly string[];
}) {
  if (!fen) return <span className={cx(styles.board, className)} />;
  const board = boardFromFen(fen);
  return (
    <span className={cx(styles.board, className)} aria-hidden="true">
      {squaresInView(flipped).map((square) => {
        const piece = board.get(square);
        return (
          <i key={square} className={cx(styles.square, isDarkSquare(square) ? styles.dark : styles.light, highlight?.includes(square) && styles.highlight)}>
            {piece && <Piece color={piece.color} type={piece.type} />}
          </i>
        );
      })}
    </span>
  );
});
