'use client';

import { useEffect, useRef } from 'react';
import { useGameSession } from '@/state/GameSession';
import { usePlayerSession } from '@/state/PlayerSession';
import { playerKey } from '@/state/usePlayerLoader';
import { LoadingScreen } from '@/features/shell/LoadingScreen';
import type { Platform } from '@/types';
import { PlayerDashboard } from './PlayerDashboard';

/** Shows the player named by the address, loading them first if needed. */
export function PlayerRoute({ username, platform }: { username: string; platform: Platform }) {
  const { player, loading, failure, loadPlayer, setSearch } = usePlayerSession();
  const { open } = useGameSession();
  const key = playerKey(username, platform);
  const shown = !!player && playerKey(player.username, player.platform) === key;
  const latest = useRef({ shown, guest: !!open?.guest });
  useEffect(() => {
    latest.current = { shown, guest: !!open?.guest };
  });

  // Runs when the address changes, including by the back button.
  useEffect(() => {
    setSearch({ platform });
    // A borrowed game is replaced by reloading the player, as before.
    if (!latest.current.shown || latest.current.guest) loadPlayer(username, platform);
  }, [username, platform, loadPlayer, setSearch]);

  // The layout shows progress while loading; this covers the first render of a direct visit.
  if (loading) return null;
  if (shown) return <PlayerDashboard />;
  if (failure?.key === key) return null;
  return <LoadingScreen loading={{ username, platform, step: 'profile', profile: null, gamesLabel: '', gameCount: 0, percent: 3 }} />;
}
