'use client';

// /replay: a pasted or saved game that is open, or a game named by a share link.
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { HomeScreen } from '@/features/home/HomeScreen';
import { PlayerDashboard } from '@/features/player/PlayerDashboard';
import { ReviewLoading } from './ReviewLoading';
import { capitalize } from '@/lib/format';
import { parseShare } from '@/lib/share/links';
import { loadSharedGame } from '@/lib/share/loadShared';
import { savedGames } from '@/lib/savedGames';
import { toRecord } from '@/lib/stats/records';
import { openSavedUrl, useGameSession } from '@/state/GameSession';
import { useSessionCache } from '@/state/sessionMemory';

function useSharedLink() {
  const router = useRouter();
  const { open, openStandalone } = useGameSession();
  const [state, setState] = useState({ opening: false, error: '' });
  const loaded = useSessionCache('replay.sharedLink', () => ({ address: '' }));
  const latest = useRef({ open, openStandalone });
  useEffect(() => {
    latest.current = { open, openStandalone };
  });

  useEffect(() => {
    const shared = parseShare(location.search, location.hash);
    if (!shared) {
      if (latest.current.open) return;
      // A saved review opened here before a reload opens again from the browser cache.
      const url = openSavedUrl();
      const saved = url ? savedGames().find((s) => s.g.url === url) : undefined;
      if (saved) latest.current.openStandalone(toRecord(saved.g, saved.user), 'saved');
      // Nothing to show at this address.
      else router.replace('/');
      return;
    }
    if (loaded.address === location.href && latest.current.open) return;
    let wanted = true;
    queueMicrotask(() => wanted && setState({ opening: true, error: '' }));
    loadSharedGame(shared)
      .then((game) => {
        if (!wanted) return;
        loaded.address = location.href;
        const record = toRecord(game, game[shared.side].username);
        latest.current.openStandalone(record, 'import', `Shared game · ${capitalize(record.timeClass)}`, { ply: shared.ply, panel: 'analysis' });
        setState({ opening: false, error: '' });
      })
      .catch((error: Error) => {
        const reason = error.message === 'notfound' ? 'it is no longer available' : error.message.replace(/\.$/, '');
        if (wanted) setState({ opening: false, error: `Couldn't open that shared game: ${reason}.` });
      });
    return () => {
      wanted = false;
    };
  }, [router, loaded]);

  return state;
}

export function ReplayRoute() {
  const { open } = useGameSession();
  const { opening, error } = useSharedLink();
  if (open && !opening) return <PlayerDashboard />;
  // A share link opening: the loading card, not the homepage behind it.
  if (opening) return <ReviewLoading />;
  return <HomeScreen error={error} />;
}
