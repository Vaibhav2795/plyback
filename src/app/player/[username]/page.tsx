import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PlayerRoute } from '@/features/player/PlayerRoute';
import { getProfile, getStats, withTimeout } from '@/lib/api/chesscomServer';
import { SITE_URL } from '@/lib/site';

type Props = { params: Promise<{ username: string }> };

const clean = (u: string) => decodeURIComponent(u).trim().toLowerCase();
/** How long the title may wait for Chess.com (answers are cached for an hour). */
const METADATA_WAIT_MS = 1500;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const username = clean((await params).username);
  const canonical = `/player/${encodeURIComponent(username)}`;
  const [p, s] = await withTimeout(Promise.all([getProfile(username), getStats(username)]), METADATA_WAIT_MS, [null, null] as const);
  // Chess.com is slow or down: a plain title rather than holding up the page.
  if (!p && !s) {
    const title = `${username} · chess stats | Plyback`;
    const description = `${username}'s Chess.com ratings, openings, head-to-head records and recent games, with free move-by-move engine replay.`;
    return { title: { absolute: title }, description, alternates: { canonical }, openGraph: { title, description, url: canonical, type: 'profile' } };
  }
  const handle = p?.username || username;
  const who = `${p?.title ? p.title + ' ' : ''}${p?.name ? `${p.name} (${handle})` : handle}`;
  const ratings = (
    [
      ['Rapid', s?.chess_rapid?.last?.rating],
      ['Blitz', s?.chess_blitz?.last?.rating],
      ['Bullet', s?.chess_bullet?.last?.rating],
    ] as const
  )
    .filter(([, r]) => r)
    .map(([k, r]) => `${k} ${r}`)
    .join(' · ');
  const title = `${who} chess stats & recent games`;
  const description = `${who}'s Chess.com ratings${ratings ? ` (${ratings})` : ''}, rating trend, openings, head-to-head records and recent games, with free move-by-move engine replay.`;
  return {
    title,
    description,
    alternates: { canonical },
    openGraph: { title, description, url: canonical, type: 'profile' },
    twitter: { card: 'summary_large_image', title, description },
  };
}

/** Structured data for search engines, streamed after the page so it never holds it up. */
async function ProfileJsonLd({ username }: { username: string }) {
  const p = await withTimeout(getProfile(username), METADATA_WAIT_MS, null);
  if (!p) return null;
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'ProfilePage',
    url: `${SITE_URL}/player/${encodeURIComponent(username)}`,
    mainEntity: {
      '@type': 'Person',
      name: p.name || p.username,
      alternateName: p.username,
      sameAs: [p.url || `https://www.chess.com/member/${p.username}`],
    },
  };
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />;
}

export default async function PlayerPage({ params }: Props) {
  const username = clean((await params).username);
  return (
    <>
      <Suspense fallback={null}>
        <ProfileJsonLd username={username} />
      </Suspense>
      <PlayerRoute username={username} platform="chesscom" />
    </>
  );
}
