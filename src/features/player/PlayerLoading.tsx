'use client';

// The player route's loading.tsx: the same loading screen a search shows, named from the address,
// so moving to a player's page never shows the page behind while the server answers.
import { usePathname } from 'next/navigation';
import { LoadingScreen } from '@/features/shell/LoadingScreen';
import { playerFromPath } from '@/features/shell/useScreen';
import { usePlayerSession } from '@/state/PlayerSession';

export function PlayerLoading() {
  const { loading } = usePlayerSession();
  const wanted = playerFromPath(usePathname());
  // A search already shows the loading screen (in the shell); don't draw a second one.
  if (loading || !wanted) return null;
  return <LoadingScreen loading={{ ...wanted, step: 'profile', profile: null, gamesLabel: '', gameCount: 0, percent: 3 }} />;
}
