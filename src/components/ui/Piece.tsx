import type { CSSProperties } from 'react';
import type { PieceType, Side } from '@/types';
import { cx } from './cx';
import styles from './Piece.module.css';

export const pieceCode = (color: Side, type: PieceType) => `${color}${type.toUpperCase()}`;

/** A piece image that fills its square. The images are CSS variables in pieces.css. */
export function Piece({ color, type, className, style }: { color: Side; type: PieceType; className?: string; style?: CSSProperties }) {
  return <span className={cx(styles.piece, className)} style={{ backgroundImage: `var(--piece-${pieceCode(color, type)})`, ...style }} />;
}
