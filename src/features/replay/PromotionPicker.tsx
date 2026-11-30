import { Piece } from '@/components/ui/Piece';
import { PIECE_NAMES } from '@/lib/chess/material';
import type { PieceType, Side } from '@/types';
import styles from './Board.module.css';

const CHOICES: PieceType[] = ['q', 'r', 'b', 'n'];

export function PromotionPicker({ colour, onPick }: { colour: Side; onPick: (piece: PieceType) => void }) {
  return (
    <div className={styles.promotion}>
      {CHOICES.map((piece) => (
        <button key={piece} type="button" aria-label={`Promote to ${PIECE_NAMES[piece]}`} onClick={() => onPick(piece)}>
          <Piece color={colour} type={piece} />
        </button>
      ))}
    </div>
  );
}
