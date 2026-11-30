import Link from 'next/link';
import { SearchForm } from '@/features/home/SearchForm';
import { TrackOnce } from './TrackOnce';
import styles from './NotFound.module.css';

/**
 * A review link whose game can't be loaded: wrong id, deleted, or a private account. Links to the
 * player's page when the link names one, and home.
 */
export function GameNotFound({ playerPath, playerName, reason }: { playerPath?: string; playerName?: string; reason?: string }) {
  return (
    <main className={styles.page}>
      <TrackOnce event="review-link-invalid" />
      <h1>This game couldn&apos;t be found</h1>
      <p>
        {reason ?? 'The link may be incomplete, or the game was deleted or belongs to a private account.'} You can look for it among the player&apos;s games, or
        review another one.
      </p>
      <SearchForm variant="hero" />
      <div className={styles.links}>
        {playerPath && playerName && <Link href={playerPath}>See {playerName}&apos;s games</Link>}
        <Link href="/">Go to the homepage</Link>
      </div>
    </main>
  );
}
