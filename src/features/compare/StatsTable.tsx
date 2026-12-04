import type { ReactNode } from 'react';
import { InfoTip } from '@/components/ui/InfoTip';
import { COMPARE_SAMPLE, SITE_NAMES } from '@/lib/constants';
import type { StatsKey } from '@/types';
import type { ComparedPlayer, Comparison } from './types';
import styles from './Compare.module.css';

interface RowProps {
  label: string;
  a: number | null;
  b: number | null;
  /** Which direction wins; null when the two are not comparable. */
  better?: 'high' | 'low' | null;
  digits?: number;
  unit?: string;
  /** Explains the row, in an "i" tooltip after its label. */
  info?: ReactNode;
}

const format = (value: number | null, digits: number, unit: string) => (value == null ? '–' : value.toFixed(digits) + unit);

function Row({ label, a, b, better = 'high', digits = 0, unit = '', info }: RowProps) {
  const comparable = better && a != null && b != null && a !== b;
  const aWins = comparable && (better === 'high' ? a > b : a < b);
  return (
    <tr>
      <td className={aWins ? styles.better : undefined}>{format(a, digits, unit)}</td>
      <th>
        {label}
        {info && (
          <>
            {' '}
            <InfoTip label={`About ${label.toLowerCase()}`}>{info}</InfoTip>
          </>
        )}
      </th>
      <td className={comparable && !aWins ? styles.better : undefined}>{format(b, digits, unit)}</td>
    </tr>
  );
}

const rating = (player: ComparedPlayer, speed: string) => player.stats?.[`chess_${speed}` as StatsKey]?.last?.rating ?? null;

export function StatsTable({ data }: { data: Comparison }) {
  const { a, b, sample } = data;
  const mixed = a.platform !== b.platform;
  const speeds = [...new Set([...a.summary.speeds, ...b.summary.speeds])];
  return (
    <table className={styles.table}>
      <tbody>
        {speeds.map((speed, i) => (
          <Row
            key={speed}
            label={`${speed[0].toUpperCase()}${speed.slice(1)} rating`}
            a={rating(a, speed)}
            b={rating(b, speed)}
            better={mixed ? null : 'high'}
            info={mixed && i === 0 ? 'Chess.com and Lichess ratings use different scales, so they are not ranked against each other.' : undefined}
          />
        ))}
        <Row label="Score" a={a.summary.all.score} b={b.summary.all.score} unit="%" />
        <Row label="Score as White" a={a.summary.white.score} b={b.summary.white.score} unit="%" />
        <Row label="Score as Black" a={a.summary.black.score} b={b.summary.black.score} unit="%" />
        <Row
          label={`${mixed ? 'Site' : SITE_NAMES[a.platform]} accuracy`}
          a={a.summary.accuracy}
          b={b.summary.accuracy}
          digits={1}
          info={`Covers only games each site has reviewed (${a.summary.accuracyGames} and ${b.summary.accuracyGames}).`}
        />
        <Row label="Losses on time" a={a.summary.lossesOnTime} b={b.summary.lossesOnTime} better="low" unit="%" />
        {sample && <Row label={`Plyback accuracy, last ${COMPARE_SAMPLE}`} a={sample.a} b={sample.b} digits={1} />}
      </tbody>
    </table>
  );
}
