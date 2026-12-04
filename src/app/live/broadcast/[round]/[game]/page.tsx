import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { LiveBroadcastGame } from '@/features/live/viewer/LiveViewers';

export const metadata: Metadata = { title: 'Live broadcast game', robots: { index: false, follow: true } };

export default async function LiveBroadcastPage({ params }: { params: Promise<{ round: string; game: string }> }) {
  const { round, game } = await params;
  if (!/^[A-Za-z0-9]{8}$/.test(round) || !/^[A-Za-z0-9]{8}$/.test(game)) notFound();
  return <LiveBroadcastGame round={round} game={game} />;
}
