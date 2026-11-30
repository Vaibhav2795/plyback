import type { Metadata } from 'next';
import { PlayerRoute } from '@/features/player/PlayerRoute';

type Props = { params: Promise<{ username: string }> };

const clean = (u: string) => decodeURIComponent(u).trim().toLowerCase();

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const username = clean((await params).username);
  const title = `${username} Lichess stats & recent games`;
  const description = `${username}'s Lichess ratings, openings, habits and recent games, with free move-by-move engine replay.`;
  const url = `/lichess/${encodeURIComponent(username)}`;
  return { title, description, alternates: { canonical: url }, openGraph: { title, description, url, type: 'profile' } };
}

export default async function LichessPage({ params }: Props) {
  const username = clean((await params).username);
  return <PlayerRoute username={username} platform="lichess" />;
}
