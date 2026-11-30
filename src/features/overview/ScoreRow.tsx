import { cx } from '@/components/ui/cx';
import { tableStyles as table } from '@/components/ui/Table';
import { WdlBar } from '@/components/ui/WdlBar';
import { tally } from '@/lib/stats/aggregate';
import type { GameRecord } from '@/types';

export const ScoreHead = ({ first }: { first: string }) => (
  <thead>
    <tr>
      <th>{first}</th>
      <th className={cx(table.number, table.hideNarrow)}>Games</th>
      <th className={cx(table.number, table.hideNarrow)}>Won</th>
      <th className={cx(table.number, table.hideNarrow)}>Drawn</th>
      <th className={cx(table.number, table.hideNarrow)}>Lost</th>
      <th className={table.score}>Score</th>
    </tr>
  </thead>
);

interface Record {
  w: number;
  d: number;
  l: number;
}

/** Phones only: the games and W/D/L counts under a row's name, in place of the hidden columns. */
export function RecordLine({ n, w, d, l, extra }: Record & { n: number; extra?: string }) {
  return (
    <span className={table.mobileOnly}>
      {n} {n === 1 ? 'game' : 'games'} · {w}W {d}D {l}L{extra ? ` · ${extra}` : ''}
    </span>
  );
}

export function ScoreCell({ score, w, d, l }: Record & { score: number }) {
  return (
    <td className={table.score}>
      <b>{score.toFixed(0)}%</b>
      <WdlBar w={w} d={d} l={l} counts={false} />
    </td>
  );
}

/** One segment's record; nothing when it has no games. */
export function ScoreRow({ name, games }: { name: string; games: GameRecord[] }) {
  const t = tally(games);
  if (!t.n) return null;
  return (
    <tr>
      <td>
        <span className={table.name}>{name}</span>
        <RecordLine n={t.n} w={t.w} d={t.d} l={t.l} />
      </td>
      <td className={cx(table.number, table.hideNarrow)}>{t.n}</td>
      <td className={cx(table.number, table.hideNarrow)}>{t.w}</td>
      <td className={cx(table.number, table.hideNarrow)}>{t.d}</td>
      <td className={cx(table.number, table.hideNarrow)}>{t.l}</td>
      <ScoreCell score={t.score} w={t.w} d={t.d} l={t.l} />
    </tr>
  );
}
