import { memo } from 'react';
import { boardFromFen, isDarkSquare, squaresInView } from '@/lib/chess/fen';
import { cx } from './cx';
import { Piece } from './Piece';
import styles from './MiniBoard.module.css';

/**
 * A non-interactive picture of a position. `highlight` tints squares, e.g. the last move's.
 * `coordinates` adds the files and ranks along the edges, for boards big enough to read them.
 */
export const MiniBoard = memo(function MiniBoard({
  fen,
  flipped = false,
  className,
  highlight,
  coordinates = false,
}: {
  fen: string | null;
  flipped?: boolean;
  className?: string;
  highlight?: readonly string[];
  coordinates?: boolean;
}) {
  if (!fen) return <span className={cx(styles.board, className)} />;
  const board = boardFromFen(fen);
  return (
    <span className={cx(styles.board, coordinates && styles.withCoordinates, className)} aria-hidden="true">
      {squaresInView(flipped).map((square, index) => {
        const piece = board.get(square);
        return (
          <i key={square} className={cx(styles.square, isDarkSquare(square) ? styles.dark : styles.light, highlight?.includes(square) && styles.highlight)}>
            {coordinates && index % 8 === 0 && <b className={cx(styles.coordinate, styles.rank)}>{square[1]}</b>}
            {coordinates && index >= 56 && <b className={cx(styles.coordinate, styles.file)}>{square[0]}</b>}
            {piece && <Piece color={piece.color} type={piece.type} />}
          </i>
        );
      })}
    </span>
  );
});
