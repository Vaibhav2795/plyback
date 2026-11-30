'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Table } from '@/components/ui/Table';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { useStorageVersion } from '@/hooks/useStoredState';
import { dayKey, dayLabel } from '@/lib/format';
import { isReviewed } from '@/lib/reviewCache';
import type { GameRecord } from '@/types';
import { GamePreview } from './GamePreview';
import { columnCount, GameRow, GameTableHead, type Columns } from './GameRow';
import styles from './Games.module.css';

interface Props {
  games: GameRecord[];
  depth: number;
  onOpen: (game: GameRecord) => void;
  /** Without the surrounding card, for use inside another one. */
  bare?: boolean;
  /** Rows under sticky day headings (the Games tab). Other lists show dates in the rows. */
  groupByDay?: boolean;
  /** Hide the Type column (one time control is filtered). */
  hideType?: boolean;
}

const SHOW_AFTER_MS = 300;
const HIDE_AFTER_MS = 120;

/** The preview on desktop: a short wait before showing, then it follows the pointer row to row. */
function usePreview() {
  const fine = useMediaQuery('(hover: hover) and (pointer: fine)');
  const [shown, setShown] = useState<{ game: GameRecord; row: DOMRect } | null>(null);
  const showTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const hideTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const visible = useRef(false);
  useEffect(() => {
    visible.current = !!shown;
  }, [shown]);

  const point = useCallback((game: GameRecord, row: HTMLTableRowElement) => {
    clearTimeout(hideTimer.current);
    clearTimeout(showTimer.current);
    const show = () => setShown({ game, row: row.getBoundingClientRect() });
    // Already open: move straight to the new row, so it never blinks.
    if (visible.current) show();
    else showTimer.current = setTimeout(show, SHOW_AFTER_MS);
  }, []);
  const leave = useCallback(() => {
    clearTimeout(showTimer.current);
    hideTimer.current = setTimeout(() => setShown(null), HIDE_AFTER_MS);
  }, []);

  // Its position belongs to the moment it opened; scrolling closes it.
  useEffect(() => {
    if (!shown) return;
    const close = () => setShown(null);
    addEventListener('scroll', close, { passive: true });
    return () => removeEventListener('scroll', close);
  }, [shown]);
  useEffect(
    () => () => {
      clearTimeout(showTimer.current);
      clearTimeout(hideTimer.current);
    },
    [],
  );
  return fine ? { shown, point, leave } : { shown: null, point: undefined, leave: undefined };
}

function groupsByDay(games: GameRecord[]) {
  const groups: { key: string; label: string; games: GameRecord[] }[] = [];
  for (const game of games) {
    const key = dayKey(game.endedAt);
    const last = groups[groups.length - 1];
    if (last?.key === key) last.games.push(game);
    else groups.push({ key, label: dayLabel(game.endedAt), games: [game] });
  }
  return groups;
}

/** A table of games; each row opens its replay. */
export function GamesList({ games, depth, onOpen, bare, groupByDay = false, hideType = false }: Props) {
  // Re-checks the "Reviewed" tags when saved results change.
  useStorageVersion();
  const previewId = useId();
  const { shown, point, leave } = usePreview();
  const columns: Columns = { type: !hideType, date: !groupByDay };
  const row = (game: GameRecord) => (
    <GameRow
      key={`${game.url}:${game.colour}`}
      game={game}
      reviewed={isReviewed(game.url, depth)}
      columns={columns}
      onOpen={onOpen}
      onPoint={point}
      onLeave={leave}
      describedBy={shown?.game === game ? previewId : undefined}
    />
  );
  const table = (
    // No sideways-scrolling wrapper when grouped: it would stop the day headings sticking.
    <Table flush={!bare} scroll={!groupByDay} className={groupByDay ? styles.grouped : undefined}>
      <GameTableHead columns={columns} />
      {groupByDay ? (
        groupsByDay(games).map((group) => (
          <tbody key={group.key}>
            <tr className={styles.day}>
              <th scope="colgroup" colSpan={columnCount(columns)}>
                {group.label}
              </th>
            </tr>
            {group.games.map(row)}
          </tbody>
        ))
      ) : (
        <tbody>{games.map(row)}</tbody>
      )}
    </Table>
  );
  return (
    <>
      {bare ? table : <Card flush>{table}</Card>}
      {shown && <GamePreview id={previewId} game={shown.game} row={shown.row} />}
    </>
  );
}
