import { memo } from 'react';
import { boardFromFen, isDarkSquare, squaresInView } from '@/lib/chess/fen';
import { cx } from './cx';
import { Piece } from './Piece';
import styles from './MiniBoard.module.css';

/**
 * A non-interactive picture of a position. `highlight` tints squares, e.g. the last move's.
 * `coordinates` adds the files and ranks along the edges, for boards big enough to read them.
 * `arrow` draws one move on top ("e2e4"), in `arrowColour`.
 */
export const MiniBoard = memo(function MiniBoard({
  fen,
  flipped = false,
  className,
  highlight,
  coordinates = false,
  arrow,
  arrowColour = '#1d8fd1',
}: {
  fen: string | null;
  flipped?: boolean;
  className?: string;
  highlight?: readonly string[];
  coordinates?: boolean;
  arrow?: string | null;
  arrowColour?: string;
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
      {arrow && <MoveArrow uci={arrow} flipped={flipped} colour={arrowColour} />}
    </span>
  );
});

/** Centre of a square on an 8×8 grid, as seen from the side at the bottom. */
function centre(square: string, flipped: boolean): [number, number] {
  const file = 'abcdefgh'.indexOf(square[0]);
  const rank = 8 - Number(square[1]);
  return [(flipped ? 7 - file : file) + 0.5, (flipped ? 7 - rank : rank) + 0.5];
}

function MoveArrow({ uci, flipped, colour }: { uci: string; flipped: boolean; colour: string }) {
  const [x1, y1] = centre(uci.slice(0, 2), flipped);
  const [x2, y2] = centre(uci.slice(2, 4), flipped);
  const length = Math.hypot(x2 - x1, y2 - y1);
  if (!length) return null;
  const [ux, uy] = [(x2 - x1) / length, (y2 - y1) / length];
  const [ex, ey] = [x2 - ux * 0.38, y2 - uy * 0.38];
  const head = `${x2 - ux * 0.08},${y2 - uy * 0.08} ${ex + uy * 0.3},${ey - ux * 0.3} ${ex - uy * 0.3},${ey + ux * 0.3}`;
  return (
    <svg className={styles.arrow} viewBox="0 0 8 8">
      <g opacity={0.85}>
        <line x1={x1} y1={y1} x2={ex} y2={ey} stroke={colour} strokeWidth=".2" strokeLinecap="round" />
        <polygon points={head} fill={colour} />
      </g>
    </svg>
  );
}
