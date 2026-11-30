'use client';

import { ChevronRight } from 'lucide-react';
import { Card, CardHeader } from '@/components/ui/Card';
import { cx } from '@/components/ui/cx';
import { TextButton } from '@/components/ui/Button';
import { Input } from '@/components/ui/Field';
import { Table, tableStyles as table } from '@/components/ui/Table';
import text from '@/components/ui/text.module.css';
import { shortDate } from '@/lib/format';
import { headToHead, tally } from '@/lib/stats/aggregate';
import { useSessionState } from '@/state/sessionMemory';
import type { GameRecord } from '@/types';
import { RecordLine, ScoreCell } from './ScoreRow';
import styles from './Overview.module.css';

function OpponentRow({ name, games, onShowGames }: { name: string; games: GameRecord[]; onShowGames: (opponent: string) => void }) {
  const t = tally(games);
  return (
    <tr className={styles.h2hRow} onClick={() => onShowGames(name)}>
      <td className={styles.h2hName}>
        <b className={table.name}>{name}</b> <span className={text.mute}>{games[0].opponentRating}</span>
        <RecordLine n={t.n} w={t.w} d={t.d} l={t.l} extra={shortDate(games[0].endedAt)} />
      </td>
      <td className={cx(table.number, table.hideNarrow)}>{t.n}</td>
      <td className={cx(table.number, table.hideNarrow)}>{t.w}</td>
      <td className={cx(table.number, table.hideNarrow)}>{t.d}</td>
      <td className={cx(table.number, table.hideNarrow)}>{t.l}</td>
      <ScoreCell score={t.score} w={t.w} d={t.d} l={t.l} />
      <td className={cx(table.number, table.hideNarrow)}>{shortDate(games[0].endedAt)}</td>
      <td className={table.number}>
        <TextButton
          className={styles.h2hGo}
          aria-label={`Games against ${name}`}
          onClick={(event) => {
            event.stopPropagation();
            onShowGames(name);
          }}
        >
          <span className={styles.h2hGoText}>Games →</span>
          <ChevronRight className={styles.h2hGoIcon} size={20} aria-hidden="true" />
        </TextButton>
      </td>
    </tr>
  );
}

export function HeadToHeadTable({ games, onShowGames }: { games: GameRecord[]; onShowGames: (opponent: string) => void }) {
  const [query, setQuery] = useSessionState('overview.opponent', '', games);
  const rows = headToHead(games, query);
  return (
    <Card className={cx(styles.span12, styles.card)}>
      <CardHeader>
        <div>
          <h3 style={{ margin: 0 }}>Head-to-head</h3>
          <p className={cx(text.small, styles.subtitle)}>Your record against the opponents you face most</p>
        </div>
        <Input
          type="search"
          className={styles.opponentSearch}
          placeholder="Find an opponent"
          aria-label="Find an opponent"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </CardHeader>
      <Table>
        <thead>
          <tr>
            <th>Opponent</th>
            <th className={cx(table.number, table.hideNarrow)}>Games</th>
            <th className={cx(table.number, table.hideNarrow)}>Won</th>
            <th className={cx(table.number, table.hideNarrow)}>Drawn</th>
            <th className={cx(table.number, table.hideNarrow)}>Lost</th>
            <th className={table.score}>Score</th>
            <th className={cx(table.number, table.hideNarrow)}>Last played</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {rows.length ? (
            rows.map((o) => <OpponentRow key={o.name} name={o.name} games={o.games} onShowGames={onShowGames} />)
          ) : (
            <tr>
              <td colSpan={8} className={text.mute}>
                {query.trim() ? 'No opponent matches that name.' : 'No games yet.'}
              </td>
            </tr>
          )}
        </tbody>
      </Table>
    </Card>
  );
}
