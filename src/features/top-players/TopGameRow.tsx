import { memo } from 'react';
import { cx } from '@/components/ui/cx';
import { ResultBadge } from '@/components/ui/Labels';
import { MiniBoard } from '@/components/ui/MiniBoard';
import { tableStyles as table } from '@/components/ui/Table';
import text from '@/components/ui/text.module.css';
import { openingName } from '@/lib/chess/book';
import { parsePgn } from '@/lib/chess/pgn';
import { capitalize } from '@/lib/format';
import { endReasonLabel, toRecord } from '@/lib/stats/records';
import type { SourceGame } from '@/types';
import styles from './TopPlayers.module.css';

function finalPosition(game: SourceGame): string | null {
  if (game.fen) return game.fen;
  try {
    const { fens } = parsePgn(game.pgn);
    return fens[fens.length - 1];
  } catch {
    return null;
  }
}

/** The year is only shown for games from earlier years. */
function gameDate(time: number) {
  const date = new Date(time);
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: date.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
}

export const TopGameRow = memo(function TopGameRow({ game, username, onOpen }: { game: SourceGame; username: string; onOpen: (game: SourceGame) => void }) {
  const record = toRecord(game, username);
  return (
    <tr className={cx(table.clickable, styles.gameRow)} onClick={() => onOpen(game)}>
      <td className={styles.gameMain}>
        <div className={styles.cell}>
          <MiniBoard fen={finalPosition(game)} flipped={record.colour === 'black'} className={styles.thumb} />
          <div className={styles.gameText}>
            <span className={styles.gameName}>
              <b>{record.opponent}</b> <span className={text.mute}>{record.opponentRating}</span>
            </span>
            <span className={cx(table.sub, styles.gameMeta)}>
              {capitalize(record.timeClass)} · {record.colour === 'white' ? 'White' : 'Black'} · {gameDate(record.endedAt)}
            </span>
          </div>
        </div>
      </td>
      <td className={styles.gameResult}>
        <ResultBadge result={record.result} />
        <span className={table.sub}>{endReasonLabel(record.endReason)}</span>
      </td>
      <td className={cx(table.hideMedium, table.opening)}>{openingName(game)}</td>
      <td className={cx(table.number, styles.gameGo)}>
        <button type="button" className={table.go}>
          Replay →
        </button>
      </td>
    </tr>
  );
});
