import { memo, type FocusEvent, type MouseEvent } from 'react';
import { ColourChip } from '@/components/ui/ColourChip';
import { cx } from '@/components/ui/cx';
import { ResultBadge, Tag } from '@/components/ui/Labels';
import { tableStyles as table } from '@/components/ui/Table';
import text from '@/components/ui/text.module.css';
import { timeControlLabel } from '@/lib/chess/timeControl';
import { shortDate } from '@/lib/format';
import { endReasonLabel } from '@/lib/stats/records';
import type { GameRecord } from '@/types';
import styles from './Games.module.css';

export interface Columns {
  /** Hidden when one time control is filtered: every row would say the same. */
  type: boolean;
  /** Ungrouped lists (best wins) have no day headings, so the date goes in the details. */
  date: boolean;
}

export const columnCount = (columns: Columns) => 3 + (columns.type ? 1 : 0) + 1;

export const GameTableHead = ({ columns }: { columns: Columns }) => (
  <thead>
    <tr>
      <th>Opponent</th>
      {columns.type && <th className={table.hideNarrow}>Type</th>}
      <th className={table.hideNarrow}>Result</th>
      <th className={table.hideMedium}>Opening</th>
      <th className={table.hideNarrow}>
        <span className={text.srOnly}>Open</span>
      </th>
    </tr>
  </thead>
);

/** A 10px square in the colour the player had. */
export const ColourSquare = ({ colour }: { colour: GameRecord['colour'] }) => (
  <ColourChip colour={colour} label={colour === 'white' ? 'Played white' : 'Played black'} className={styles.colour} />
);

interface Props {
  game: GameRecord;
  reviewed: boolean;
  columns: Columns;
  onOpen: (game: GameRecord) => void;
  /** The row the pointer or focus is on, for the preview (desktop). */
  onPoint?: (game: GameRecord, row: HTMLTableRowElement) => void;
  onLeave?: () => void;
  describedBy?: string;
}

export const GameRow = memo(function GameRow({ game, reviewed, columns, onOpen, onPoint, onLeave, describedBy }: Props) {
  // Variants cannot be replayed by the engine.
  const playable = game.rules === 'chess';
  const details = [endReasonLabel(game.endReason), game.accuracy != null ? `${game.accuracy.toFixed(1)}%` : '', columns.date ? shortDate(game.endedAt) : '']
    .filter(Boolean)
    .join(' · ');
  const point = (event: MouseEvent<HTMLTableRowElement> | FocusEvent<HTMLTableRowElement>) => playable && onPoint?.(game, event.currentTarget);
  return (
    <tr
      data-game={game.url}
      className={playable ? cx(table.clickable, styles.row) : table.disabled}
      title={playable ? undefined : 'Variant games cannot be reviewed'}
      onClick={playable ? () => onOpen(game) : undefined}
      onMouseEnter={point}
      onFocus={point}
      onMouseLeave={onLeave}
      onBlur={onLeave}
    >
      <td>
        <ColourSquare colour={game.colour} />
        <b>{game.opponent}</b> <span className={text.mute}>{game.opponentRating}</span>
        {reviewed && <Tag>Reviewed</Tag>}
        <span className={table.mobileInline}>
          {' · '}
          <ResultBadge result={game.result} />
        </span>
        <span className={table.mobileOnly}>
          {timeControlLabel(game.timeClass)}
          {columns.date ? ` · ${shortDate(game.endedAt)}` : ''}
        </span>
      </td>
      {columns.type && <td className={table.hideNarrow}>{timeControlLabel(game.timeClass)}</td>}
      <td className={table.hideNarrow}>
        <ResultBadge result={game.result} />
        <span className={table.sub}>{details}</span>
      </td>
      <td className={cx(table.hideMedium, table.opening)}>{game.opening}</td>
      <td className={cx(table.number, table.hideNarrow)}>
        {playable && (
          // The row is clickable for the mouse; this button serves the keyboard.
          <button type="button" className={cx(table.go, styles.go)} aria-describedby={describedBy}>
            Replay →
          </button>
        )}
      </td>
    </tr>
  );
});
