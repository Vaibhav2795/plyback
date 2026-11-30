import { Card } from '@/components/ui/Card';
import text from '@/components/ui/text.module.css';
import { GamesList } from '@/features/games/GamesList';
import { bestWins } from '@/lib/stats/aggregate';
import type { GameRecord } from '@/types';
import styles from './Overview.module.css';

export function BestWins({ games, depth, onOpen }: { games: GameRecord[]; depth: number; onOpen: (game: GameRecord) => void }) {
  const wins = bestWins(games);
  return (
    <Card className={styles.span12}>
      <h3>Best wins</h3>
      {wins.length ? <GamesList games={wins} depth={depth} onOpen={onOpen} bare /> : <p className={text.small}>No wins in this period yet.</p>}
    </Card>
  );
}
