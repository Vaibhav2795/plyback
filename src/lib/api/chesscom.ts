// Chess.com Published-Data API, as used from the browser.
import type { LeaderboardPlayer, Leaderboards, PlayerProfile, PlayerStats, SourceGame } from '@/types';
import { isNotFound, requestJson } from './http';
import { asArray, asObject, asString } from './parse';

const BASE = 'https://api.chess.com/pub';
const playerUrl = (username: string) => `${BASE}/player/${encodeURIComponent(username)}`;

/** Keeps only entries that have what a replay needs. */
export function parseGames(data: unknown): SourceGame[] {
  return asArray(asObject(data).games).filter((g): g is SourceGame => {
    const game = asObject(g);
    return !!(game.pgn && game.white && game.black);
  });
}

/** Keeps only entries with a username, per category. */
export function parseLeaderboards(data: unknown): Leaderboards {
  const boards: Leaderboards = {};
  for (const [category, list] of Object.entries(asObject(data))) {
    boards[category] = asArray(list).filter((p): p is LeaderboardPlayer => typeof asObject(p).username === 'string');
  }
  return boards;
}

/** The archive addresses in a response. */
export const parseArchives = (data: unknown) => asArray(asObject(data).archives).flatMap((url) => asString(url) ?? []);

/** Monthly archive addresses, oldest first. */
export const fetchArchives = async (username: string, signal?: AbortSignal) =>
  parseArchives(await requestJson(`${playerUrl(username)}/games/archives`, { signal }));

/** One month of games. Chess.com sometimes lists a month and then answers "not found". */
export async function fetchMonth(url: string, signal?: AbortSignal): Promise<SourceGame[]> {
  try {
    return parseGames(await requestJson(url, { signal }));
  } catch (error) {
    if (isNotFound(error)) return [];
    throw error;
  }
}

/** The address of one month of games (month is 1–12). */
export const monthUrl = (username: string, year: number, month: number) => `${playerUrl(username)}/games/${year}/${String(month).padStart(2, '0')}`;

/** The first instant after the month an archive address covers. */
export function monthEnd(url: string): number {
  const match = url.match(/(\d{4})\/(\d{2})$/);
  return match ? new Date(Number(match[1]), Number(match[2]), 1).getTime() : 0;
}

/** Profile, ratings and archive list. Only the archive list is essential. */
export async function fetchChesscomPlayer(username: string, signal?: AbortSignal) {
  const optional = (url: string) => requestJson(url, { signal }).catch(() => null);
  const [archives, stats, profile] = await Promise.all([
    fetchArchives(username, signal),
    optional(`${playerUrl(username)}/stats`),
    optional(playerUrl(username)),
  ]);
  return { archives, stats: stats as PlayerStats | null, profile: profile as PlayerProfile | null };
}

/** Current leaderboards. */
export const fetchLeaderboards = async (signal?: AbortSignal) => parseLeaderboards(await requestJson(`${BASE}/leaderboards`, { signal }));
