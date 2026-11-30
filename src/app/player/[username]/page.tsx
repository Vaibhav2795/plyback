import type { Metadata } from 'next';
import { PlayerRoute } from '@/features/player/PlayerRoute';
import { getProfile, getStats } from '@/lib/api/chesscomServer';
import { SITE_URL } from '@/lib/site';

type Props = { params: Promise<{ username: string }> };

const clean = (u: string) => decodeURIComponent(u).trim().toLowerCase();

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const username = clean((await params).username);
  const [p, s] = await Promise.all([getProfile(username), getStats(username)]);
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
    alternates: { canonical: `/player/${encodeURIComponent(username)}` },
    openGraph: { title, description, url: `/player/${encodeURIComponent(username)}`, type: 'profile' },
    twitter: { card: 'summary_large_image', title, description },
  };
}

export default async function PlayerPage({ params }: Props) {
  const username = clean((await params).username);
  const p = await getProfile(username);
  const jsonLd = p
    ? {
        '@context': 'https://schema.org',
        '@type': 'ProfilePage',
        url: `${SITE_URL}/player/${encodeURIComponent(username)}`,
        mainEntity: {
          '@type': 'Person',
          name: p.name || p.username,
          alternateName: p.username,
          sameAs: [p.url || `https://www.chess.com/member/${p.username}`],
        },
      }
    : null;
  return (
    <>
      {jsonLd ? <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} /> : null}
      <PlayerRoute username={username} platform="chesscom" />
    </>
  );
}
