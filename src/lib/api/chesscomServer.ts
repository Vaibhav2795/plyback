// Cached server-side requests, used for page titles, descriptions and the sitemap.
import { API_HEADERS } from '@/lib/site';
import type { Leaderboards, PlayerProfile, PlayerStats } from '@/types';
import { parseLeaderboards } from './chesscom';

async function get(url: string, revalidate: number): Promise<unknown> {
  try {
    const response = await fetch(url, { headers: API_HEADERS, next: { revalidate } });
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}

const player = (username: string) => `https://api.chess.com/pub/player/${encodeURIComponent(username)}`;

/** Public profile, cached for an hour. */
export const getProfile = async (username: string) => (await get(player(username), 3600)) as PlayerProfile | null;
/** Ratings, cached for an hour. */
export const getStats = async (username: string) => (await get(`${player(username)}/stats`, 3600)) as PlayerStats | null;
/** Leaderboards, cached for a day. */
export const getLeaderboards = async (): Promise<Leaderboards> => parseLeaderboards(await get('https://api.chess.com/pub/leaderboards', 86400));
