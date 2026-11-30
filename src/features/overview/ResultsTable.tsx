import { Card } from '@/components/ui/Card';
import { Table } from '@/components/ui/Table';
import { timeControlLabel } from '@/lib/chess/timeControl';
import { speedsFor } from '@/lib/stats/aggregate';
import type { GameRecord } from '@/types';
import { ScoreHead, ScoreRow } from './ScoreRow';
import styles from './Overview.module.css';

export function ResultsTable({ games }: { games: GameRecord[] }) {
  const { played } = speedsFor(games, () => false);
  return (
    <Card className={styles.span8}>
      <h3>Results</h3>
      <Table>
        <ScoreHead first="Segment" />
        <tbody>
          <ScoreRow name="All games" games={games} />
          <ScoreRow name="As White" games={games.filter((g) => g.colour === 'white')} />
          <ScoreRow name="As Black" games={games.filter((g) => g.colour === 'black')} />
          {played.map((speed) => (
            <ScoreRow key={speed} name={timeControlLabel(speed)} games={games.filter((g) => g.timeClass === speed)} />
          ))}
        </tbody>
      </Table>
    </Card>
  );
}
