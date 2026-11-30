// What to say about closed or empty accounts.
import { SITE_NAMES } from '@/lib/constants';
import type { LoadedPlayer } from '@/state/playerTypes';

export interface AccountState {
  kind: 'fairPlay' | 'closed' | 'none';
  badge: string;
  title: string;
  body: string;
}

export function accountState(player: LoadedPlayer): AccountState | null {
  const site = SITE_NAMES[player.platform];
  const status = (player.profile?.status ?? '').toLowerCase();
  if (status === 'closed:fair_play_violations')
    return {
      kind: 'fairPlay',
      badge: 'Closed · Fair Play',
      title: 'This account was closed for Fair Play violations',
      body: `${site} has closed or restricted this account.`,
    };
  if (status.startsWith('closed'))
    return {
      kind: 'closed',
      badge: 'Account closed',
      title: 'This account is closed',
      body: `The player's ${site} account is closed, so its games may not be available.`,
    };
  if (!player.archives.length)
    return {
      kind: 'none',
      badge: 'No public games',
      title: 'No public games for this player',
      body: `${site} isn't sharing any game history for this account. They may only play unrated or bot games, play on another account, or their games may not be available publicly.`,
    };
  return null;
}

/** The month of the newest Chess.com archive, for example "March 2024". */
export function lastPlayedMonth(player: LoadedPlayer): string {
  const match = (player.archives[player.archives.length - 1] ?? '').match(/(\d{4})\/(\d{2})$/);
  return match ? new Date(Number(match[1]), Number(match[2]) - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }) : '';
}

export const profileUrl = (player: LoadedPlayer) =>
  player.platform === 'lichess'
    ? `https://lichess.org/@/${encodeURIComponent(player.username)}`
    : `https://www.chess.com/member/${encodeURIComponent(player.username)}`;
