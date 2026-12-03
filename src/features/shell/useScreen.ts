'use client';

import { usePathname } from 'next/navigation';
import { useGameSession } from '@/state/GameSession';
import { sectionOf } from '@/state/navigation';
import { playerKey } from '@/state/usePlayerLoader';
import { usePlayerSession } from '@/state/PlayerSession';

export type Screen = 'home' | 'tops' | 'live' | 'compare' | 'app' | 'loading';

/** The username and site named by a /player or /lichess address. */
export function playerFromPath(pathname: string) {
  const match = pathname.match(/^\/(player|lichess)\/([^/?#]+)/);
  if (!match) return null;
  return { username: decodeURIComponent(match[2]).toLowerCase(), platform: match[1] === 'lichess' ? ('lichess' as const) : ('chesscom' as const) };
}

/** Which kind of screen is showing, which decides the header and footer. */
export function useScreen(): Screen {
  const pathname = usePathname();
  const { player, loading } = usePlayerSession();
  const { open } = useGameSession();
  if (loading) return 'loading';
  const section = sectionOf(pathname);
  // /replay shows the open game, or the home page when there is none.
  if (section === 'replay') return open ? 'app' : 'home';
  if (section !== 'app') return section;
  const wanted = playerFromPath(pathname);
  const shown = !!player && !!wanted && playerKey(player.username, player.platform) === playerKey(wanted.username, wanted.platform);
  return shown ? 'app' : 'loading';
}
