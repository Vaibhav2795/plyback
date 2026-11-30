import { Card } from '@/components/ui/Card';
import { ResultBadge } from '@/components/ui/Labels';
import text from '@/components/ui/text.module.css';
import { shortDate } from '@/lib/format';
import { lineText, treeScore, type TreeNode } from '@/lib/stats/openingTree';
import type { GameRecord } from '@/types';
import styles from './OpeningTree.module.css';

export function LosingLines({ lines, onOpen }: { lines: TreeNode[]; onOpen: (node: TreeNode) => void }) {
  return (
    <Card>
      <h3>Lines that keep losing</h3>
      {lines.length ? (
        <div className={styles.list}>
          {lines.map((node) => (
            <button key={lineText(node)} type="button" onClick={() => onOpen(node)}>
              <ResultBadge result="L">{`${treeScore(node).toFixed(0)}%`}</ResultBadge>
              <span>{lineText(node)}</span>
              <span className={styles.right}>{node.n} games</span>
            </button>
          ))}
        </div>
      ) : (
        <p className={text.small}>No line with 4 or more games scores 35% or less. Nicely done.</p>
      )}
    </Card>
  );
}

export function PositionGames({ games, onOpen }: { games: GameRecord[]; onOpen: (game: GameRecord) => void }) {
  return (
    <Card className={styles.last}>
      <h3>Games from this position</h3>
      <div className={styles.list}>
        {games.slice(0, 8).map((game) => (
          <button key={game.url} type="button" onClick={() => onOpen(game)}>
            <ResultBadge result={game.result} />
            <span>
              vs {game.opponent} ({game.opponentRating})
            </span>
            <span className={styles.right}>{shortDate(game.endedAt)}</span>
          </button>
        ))}
      </div>
    </Card>
  );
}
