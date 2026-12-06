'use client';

// The home page's "Live now" row: a few of the top games on Lichess right now. Hidden until
// there are some, and when there are none.
import Link from 'next/link';
import { byRating } from '@/lib/live/parse';
import type { LiveLobby } from '@/lib/live/types';
import { GameCard } from './GameCard';
import { useLiveLobby, withUpdate } from './liveStore';
import styles from './Live.module.css';

const SHOWN = 6;
const SPEEDS = ['classical', 'rapid', 'blitz', 'bullet', 'ultraBullet'];

/**
 * Each TV channel's main game first, then longer games before shorter ones (a bullet game is
 * often over before the strip refreshes), then by rating.
 */
export function stripGames(lobby: LiveLobby): LiveLobby['games'] {
  const featured = new Set(lobby.featured);
  const speed = (game: LiveLobby['games'][number]) => SPEEDS.indexOf(game.speed) + 1 || SPEEDS.length + 1;
  return lobby.games
    .filter((game) => !game.result)
    .sort((a, b) => Number(featured.has(b.id)) - Number(featured.has(a.id)) || speed(a) - speed(b) || byRating(a, b))
    .slice(0, SHOWN);
}

export function LiveStrip() {
  const { lobby, updates } = useLiveLobby();
  const games = lobby ? stripGames(lobby) : [];
  if (!games.length) return null;
  return (
    <section className={styles.strip} aria-labelledby="live-strip-title">
      <div className={styles.stripHead}>
        <h2 id="live-strip-title">
          <i aria-hidden="true" /> Live now
        </h2>
        <span className={styles.stripCredit}>on Lichess</span>
        <Link href="/live" className={styles.stripMore}>
          See all live games →
        </Link>
      </div>
      <div className={`${styles.stripRow} scroll-fade`}>
        {games.map((game) => (
          <GameCard key={game.id} game={withUpdate(game, updates)} from="best" compact />
        ))}
      </div>
    </section>
  );
}
