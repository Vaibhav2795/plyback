import type { Metadata } from 'next';
import TopPlayers from '@/features/top-players/TopPlayers';

export const metadata: Metadata = {
  title: "Top chess players' latest games",
  description:
    'Live Chess.com leaderboards for blitz, bullet, rapid, daily, Chess960 and puzzles. Pick any top player and replay their latest games with engine analysis.',
  alternates: { canonical: '/top-players' },
};

export default function TopPlayersPage() {
  return <TopPlayers />;
}
