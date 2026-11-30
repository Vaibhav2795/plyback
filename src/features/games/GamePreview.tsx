'use client';

import { ResultBadge } from '@/components/ui/Labels';
import { MiniBoard } from '@/components/ui/MiniBoard';
import { dateTime, plural } from '@/lib/format';
import { endReasonLabel } from '@/lib/stats/records';
import type { GameRecord } from '@/types';
import { finalPosition } from './finalPosition';
import styles from './Games.module.css';

export const PREVIEW_WIDTH = 192;
const PREVIEW_HEIGHT = 262;
const GAP = 8;

/** Where the preview goes: by the row's right end, below it, or above when there is no room. */
function place(row: DOMRect) {
  const left = Math.max(GAP, row.right - PREVIEW_WIDTH - 130);
  const below = row.bottom + GAP;
  const top = below + PREVIEW_HEIGHT < innerHeight - GAP ? below : Math.max(GAP, row.top - PREVIEW_HEIGHT - GAP);
  return { left, top };
}

/** The final position, result, move count and time of the game under the pointer or focus. */
export function GamePreview({ id, game, row }: { id: string; game: GameRecord; row: DOMRect }) {
  const final = finalPosition(game);
  return (
    <div id={id} role="tooltip" className={styles.preview} style={place(row)}>
      <MiniBoard fen={final?.fen ?? null} flipped={game.colour === 'black'} className={styles.previewBoard} />
      <p>
        <ResultBadge result={game.result} /> · {endReasonLabel(game.endReason)}
      </p>
      <p className={styles.previewMeta}>
        {final ? `${plural(final.moves, 'move')} · ` : ''}
        {dateTime(game.endedAt)}
      </p>
    </div>
  );
}
