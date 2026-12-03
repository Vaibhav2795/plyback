import type { Metadata } from 'next';
import { Suspense } from 'react';
import LiveLobby from '@/features/live/LiveLobby';

export const metadata: Metadata = {
  title: 'Live chess games now',
  description:
    'The best chess games being played on Lichess right now: top rated, blitz, rapid, bullet, classical and live tournaments. Watch any of them with the engine.',
  alternates: { canonical: '/live' },
};

export default function LivePage() {
  // The tab comes from ?tab, read in the browser.
  return (
    <Suspense>
      <LiveLobby />
    </Suspense>
  );
}
