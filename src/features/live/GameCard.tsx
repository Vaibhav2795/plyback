'use client';

import Link from 'next/link';
import { memo, useRef } from 'react';
import { cx } from '@/components/ui/cx';
import { PlayerTitle } from '@/components/ui/Labels';
import { MiniBoard } from '@/components/ui/MiniBoard';
import { track } from '@/lib/analytics';
import { liveGameOutcome } from '@/lib/live/parse';
import { liveGamePath, type LiveChannel, type LiveGame, type LivePlayer } from '@/lib/live/types';
import { CardResult } from './GameResult';
import { LiveClock } from './LiveClock';
import { useWatchedGame } from './liveUpdates';
import styles from './Live.module.css';

const isRunning = (game: LiveGame, side: 'w' | 'b') => game.clockAt != null && !game.result && game.fen.split(' ')[1] === side;

function PlayerLine({ player, game, side }: { player: LivePlayer; game: LiveGame; side: 'w' | 'b' }) {
  return (
    <div className={styles.player}>
      <span className={styles.name}>
        <PlayerTitle title={player.title} />
        <span className={styles.nameText}>{player.name}</span>
      </span>
      {player.rating != null && <span className={styles.rating}>{player.rating}</span>}
      <LiveClock ms={player.clock} clockAt={game.clockAt} running={isRunning(game, side)} />
    </div>
  );
}

const SPEED_LABELS: Record<string, string> = {
  ultraBullet: 'UltraBullet',
  bullet: 'Bullet',
  blitz: 'Blitz',
  rapid: 'Rapid',
  classical: 'Classical',
};

interface Props {
  game: LiveGame;
  /** Where it was opened from, for analytics. */
  from: LiveChannel | 'broadcast';
  compact?: boolean;
}

export const GameCard = memo(function GameCard({ game, from, compact }: Props) {
  const ref = useRef<HTMLElement>(null);
  useWatchedGame(game, ref);
  const lastMove = game.lastMove ? [game.lastMove.slice(0, 2), game.lastMove.slice(2, 4)] : undefined;
  const speed = SPEED_LABELS[game.speed];
  const details = game.kind === 'broadcast' ? game.timeControl : [game.timeControl, speed].filter(Boolean).join(' · ');
  return (
    <article ref={ref} data-live-id={game.id} className={cx(styles.card, compact && styles.compact, game.result && styles.over)}>
      <PlayerLine player={game.black} game={game} side="b" />
      <MiniBoard fen={game.fen} highlight={lastMove} className={styles.board} />
      <PlayerLine player={game.white} game={game} side="w" />
      <div className={styles.foot}>
        <CardResult outcome={liveGameOutcome(game)} names={{ w: game.white.name, b: game.black.name }} />
        <span className={styles.details}>{details}</span>
        <a
          className={styles.source}
          href={game.url}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`${game.white.name} vs ${game.black.name} on lichess.org`}
        >
          lichess ↗
        </a>
      </div>
      <Link
        href={liveGamePath(game)}
        className={styles.open}
        aria-label={`Watch ${game.white.name} vs ${game.black.name}`}
        onClick={() => track(`live-game-opened-${from}`)}
      />
    </article>
  );
});
