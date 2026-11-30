import type { Metadata } from 'next';
import Link from 'next/link';
import { SearchForm } from '@/features/home/SearchForm';
import styles from '@/features/notFound/NotFound.module.css';

export const metadata: Metadata = { title: 'Page not found', robots: { index: false } };

/** Every other missing page: a way back in. */
export default function NotFound() {
  return (
    <main className={styles.page}>
      <h1>Page not found</h1>
      <p>There&apos;s nothing at this address. Search for a Chess.com or Lichess player to review their games.</p>
      <SearchForm variant="hero" />
      <div className={styles.links}>
        <Link href="/">Go to the homepage</Link>
      </div>
    </main>
  );
}
