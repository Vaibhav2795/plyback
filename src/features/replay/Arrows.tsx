import type { Arrow } from './state/derive';
import styles from './Board.module.css';

/** Centre of a square in an 8×8 coordinate system. */
function centre(square: string, flipped: boolean): [number, number] {
  const file = 'abcdefgh'.indexOf(square[0]);
  const rank = 8 - Number(square[1]);
  return [(flipped ? 7 - file : file) + 0.5, (flipped ? 7 - rank : rank) + 0.5];
}

function ArrowShape({ arrow, flipped }: { arrow: Arrow; flipped: boolean }) {
  const [x1, y1] = centre(arrow.uci.slice(0, 2), flipped);
  const [x2, y2] = centre(arrow.uci.slice(2, 4), flipped);
  const length = Math.hypot(x2 - x1, y2 - y1);
  const [ux, uy] = [(x2 - x1) / length, (y2 - y1) / length];
  const [ex, ey] = [x2 - ux * 0.38, y2 - uy * 0.38];
  const head = `${x2 - ux * 0.08},${y2 - uy * 0.08} ${ex + uy * 0.3},${ey - ux * 0.3} ${ex - uy * 0.3},${ey + ux * 0.3}`;
  return (
    <g opacity={arrow.opacity}>
      <line x1={x1} y1={y1} x2={ex} y2={ey} stroke={arrow.colour} strokeWidth=".2" strokeLinecap="round" />
      <polygon points={head} fill={arrow.colour} />
    </g>
  );
}

export function Arrows({ arrows, flipped }: { arrows: Arrow[]; flipped: boolean }) {
  return (
    <svg className={styles.arrows} viewBox="0 0 8 8" aria-hidden="true">
      {arrows.map((arrow) => (
        <ArrowShape key={arrow.uci + arrow.colour} arrow={arrow} flipped={flipped} />
      ))}
    </svg>
  );
}

/** A small arrow in a board arrow's colour, so text can say which arrow it is talking about. */
export function ArrowKey({ colour, label }: { colour: string; label: string }) {
  return (
    <svg className={styles.arrowKey} viewBox="0 0 18 10" role="img" aria-label={label}>
      <title>{label}</title>
      <line x1="1" y1="5" x2="11" y2="5" stroke={colour} strokeWidth="2.6" strokeLinecap="round" />
      <polygon points="17,5 10,0.5 10,9.5" fill={colour} />
    </svg>
  );
}
