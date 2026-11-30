// Lichess public API. Games are converted to Chess.com's shape, so the app treats both alike.
import type { PlayerProfile, PlayerStats, SourceGame, StatsKey } from '@/types';
import { request } from './http';
import { asNumber, asObject, asString } from './parse';

const BASE = 'https://lichess.org';
const SPEEDS: Record<string, string> = {
  ultraBullet: 'bullet',
  bullet: 'bullet',
  blitz: 'blitz',
  rapid: 'rapid',
  classical: 'classical',
  correspondence: 'daily',
};
const LOSS_BY_STATUS: Record<string, string> = { mate: 'checkmated', resign: 'resigned', outoftime: 'timeout', timeout: 'abandoned' };
const DRAW_BY_STATUS: Record<string, string> = { stalemate: 'stalemate', outoftime: 'timevsinsufficient', draw: 'agreed' };

/** Profile and ratings in the shape the app already uses for Chess.com. */
export function parseUser(data: unknown): { profile: PlayerProfile; stats: PlayerStats } {
  const user = asObject(data);
  const details = asObject(user.profile);
  const fullName = asString(details.realName) || [details.firstName, details.lastName].filter(Boolean).join(' ');
  const username = asString(user.username) ?? '';
  const createdAt = asNumber(user.createdAt);
  const seenAt = asNumber(user.seenAt);
  let status = user.disabled ? 'closed' : '';
  if (user.tosViolation) status = 'closed:fair_play_violations';
  const profile: PlayerProfile = {
    username,
    title: asString(user.title),
    name: fullName || undefined,
    joined: createdAt ? createdAt / 1000 : undefined,
    last_online: seenAt ? seenAt / 1000 : undefined,
    url: `${BASE}/@/${username}`,
    status,
    games: asNumber(asObject(user.count).all) ?? null,
  };
  const stats: PlayerStats = {};
  const perfs: [string, StatsKey][] = [
    ['rapid', 'chess_rapid'],
    ['blitz', 'chess_blitz'],
    ['bullet', 'chess_bullet'],
    ['classical', 'chess_classical'],
    ['correspondence', 'chess_daily'],
  ];
  for (const [perf, key] of perfs) {
    const entry = asObject(asObject(user.perfs)[perf]);
    if (entry.games) stats[key] = { last: { rating: asNumber(entry.rating) ?? 0 } };
  }
  return { profile, stats };
}

function parseSide(data: unknown, result: string) {
  const side = asObject(data);
  const level = asNumber(side.aiLevel);
  const username = asString(asObject(side.user).name) || (level ? `Stockfish level ${level}` : 'Anonymous');
  return { username, rating: asNumber(side.rating) ?? ('?' as const), result };
}

/** A Lichess game in the shape the app uses. */
export function parseGame(data: unknown): SourceGame {
  const game = asObject(data);
  const players = asObject(game.players);
  const opening = asObject(game.opening);
  const winner = asString(game.winner);
  const status = asString(game.status) ?? '';
  const resultFor = (colour: string) => {
    if (!winner) return DRAW_BY_STATUS[status] ?? 'unknown';
    return winner === colour ? 'win' : (LOSS_BY_STATUS[status] ?? 'resigned');
  };
  const accuracy = (colour: string) => asNumber(asObject(asObject(players[colour]).analysis).accuracy);
  const white = accuracy('white');
  const black = accuracy('black');
  const openingName = asString(opening.name);
  return {
    site: 'lichess',
    url: `${BASE}/${asString(game.id)}`,
    pgn: asString(game.pgn) ?? '',
    time_class: SPEEDS[asString(game.speed) ?? ''] ?? 'rapid',
    rules: game.variant === 'standard' && !game.initialFen ? 'chess' : 'variant',
    rated: !!game.rated,
    end_time: Math.floor((asNumber(game.lastMoveAt) || asNumber(game.createdAt) || 0) / 1000),
    openingName: openingName ? openingName.split(':')[0].trim() : 'Unknown opening',
    openingFull: openingName,
    bookPly: asNumber(opening.ply),
    accuracies: white != null || black != null ? { white, black } : undefined,
    white: parseSide(players.white, resultFor('white')),
    black: parseSide(players.black, resultFor('black')),
  };
}

const playable = (data: unknown) => {
  const game = asObject(data);
  return !!game.pgn && game.status !== 'aborted' && game.status !== 'noStart';
};

/** A player’s profile and ratings. */
export const fetchUser = async (username: string, signal?: AbortSignal) =>
  parseUser(await (await request(`${BASE}/api/user/${encodeURIComponent(username)}`, { headers: { Accept: 'application/json' }, signal })).json());

export interface GameQuery {
  since?: number;
  max?: number;
  versus?: string;
  signal?: AbortSignal;
  onCount?: (count: number) => void;
}

/** Reads newline-delimited JSON as it arrives. Returns how many lines were seen. */
async function readLines(response: Response, onLine: (data: unknown) => void, onChunk: () => void): Promise<void> {
  const reader = (response.body as ReadableStream<Uint8Array>).getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  const take = (line: string) => line.trim() && onLine(JSON.parse(line));
  for (;;) {
    const { done, value } = await reader.read();
    buffer += done ? decoder.decode() : decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    lines.forEach(take);
    onChunk();
    if (done) break;
  }
  take(buffer);
}

/** A player's games, newest first. `truncated` is true when the download hit `max`. */
export async function fetchGames(username: string, { since, max, versus, signal, onCount }: GameQuery = {}) {
  const query = new URLSearchParams({ pgnInJson: 'true', clocks: 'true', opening: 'true', accuracy: 'true' });
  if (since) query.set('since', String(Math.floor(since)));
  if (max) query.set('max', String(max));
  if (versus) query.set('vs', versus);
  const response = await request(`${BASE}/api/games/user/${encodeURIComponent(username)}?${query}`, { headers: { Accept: 'application/x-ndjson' }, signal });
  const games: SourceGame[] = [];
  let received = 0;
  await readLines(
    response,
    (data) => {
      received++;
      if (playable(data)) games.push(parseGame(data));
    },
    () => onCount?.(games.length),
  );
  return { games, truncated: !!max && received >= max };
}

/** One game by its id. */
export async function fetchGame(id: string, signal?: AbortSignal): Promise<SourceGame> {
  const url = `${BASE}/game/export/${encodeURIComponent(id)}?pgnInJson=true&clocks=true&opening=true&accuracy=true`;
  return parseGame(await (await request(url, { headers: { Accept: 'application/json' }, signal })).json());
}
