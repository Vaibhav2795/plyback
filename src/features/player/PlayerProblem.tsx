'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { Button } from '@/components/ui/Button';
import { SearchForm } from '@/features/home/SearchForm';
import { SITE_NAMES } from '@/lib/constants';
import { usePlayerSession } from '@/state/PlayerSession';
import type { Platform } from '@/types';
import styles from '@/features/notFound/NotFound.module.css';

/**
 * A player who couldn't be loaded (not found, private, rate-limited, offline), on their own page:
 * what went wrong, a retry, and a search box to try another name.
 */
export function PlayerProblem({ username, platform, message }: { username: string; platform: Platform; message: string }) {
  const { loadPlayer, setSearch } = usePlayerSession();
  // The name that failed is already in the box, so fixing a typo is one edit.
  useEffect(() => setSearch({ username, platform }), [username, platform, setSearch]);
  return (
    <main className={styles.page}>
      <h1 className={styles.balanced}>
        Couldn&apos;t load {username}
        <span className={styles.site}> from {SITE_NAMES[platform]}</span>
      </h1>
      <p role="alert">{message}</p>
      <SearchForm variant="hero" />
      <div className={styles.links}>
        <Button onClick={() => loadPlayer(username, platform)}>Try again</Button>
        <Link href="/">Go to the homepage</Link>
      </div>
    </main>
  );
}
