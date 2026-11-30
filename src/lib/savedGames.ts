// Recently replayed games (cached in the browser for instant reopening) and recently searched players.
import { RECENT_PLAYERS_MAX, SAVED_GAMES_MAX, STORAGE_KEYS } from './constants';
import { readStorage, writeStorage } from './storage';
import { parsePgn } from './chess/pgn';
import type { GameRecord, Platform, SourceGame } from '@/types';

export interface SavedGame {
  g: SourceGame;
  user: string;
  at: number;
  /** The final position, for the thumbnail. Older entries get it filled in once. */
  fen?: string;
}

/** The position after the last move of a PGN, or null when it cannot be read. */
export function finalFen(pgn: string): string | null {
  try {
    const { fens } = parsePgn(pgn);
    return fens[fens.length - 1] ?? null;
  } catch {
    return null;
  }
}

/** Fills in missing final positions and saves them back. Returns the list as stored. */
export function addMissingFens(): SavedGame[] {
  const list = savedGames();
  let changed = false;
  const next = list.map((entry) => {
    if (entry.fen) return entry;
    const fen = finalFen(entry.g.pgn);
    if (!fen) return entry;
    changed = true;
    return { ...entry, fen };
  });
  if (changed) writeStorage(STORAGE_KEYS.saved, next);
  return next;
}

/** Recently replayed games, newest first. */
export const savedGames = () => readStorage<SavedGame[]>(STORAGE_KEYS.saved) ?? [];

/** Moves a game to the front of the saved list. */
export function saveGame(record: GameRecord) {
  const entry: SavedGame = { g: record.source, user: record.username, at: Date.now(), fen: finalFen(record.source.pgn) ?? undefined };
  const others = savedGames().filter((s) => s.g.url !== record.url);
  return writeStorage(STORAGE_KEYS.saved, [entry, ...others].slice(0, SAVED_GAMES_MAX));
}

/** Forgets one saved game. */
export const removeSavedGame = (url: string) =>
  writeStorage(
    STORAGE_KEYS.saved,
    savedGames().filter((s) => s.g.url !== url),
  );

/** Puts a removed game back where it was (undo). */
export function restoreSavedGame(entry: SavedGame, index: number) {
  const list = savedGames().filter((s) => s.g.url !== entry.g.url);
  list.splice(Math.min(index, list.length), 0, entry);
  writeStorage(STORAGE_KEYS.saved, list.slice(0, SAVED_GAMES_MAX));
}

export interface RecentPlayer {
  username: string;
  platform: Platform;
}

/** Stored as "name" for Chess.com and "lichess:name" for Lichess. */
const decode = (entry: string): RecentPlayer =>
  entry.startsWith('lichess:') ? { username: entry.slice(8), platform: 'lichess' } : { username: entry, platform: 'chesscom' };

/** Players searched for, newest first. */
export const recentPlayers = () => (readStorage<string[]>(STORAGE_KEYS.recent) ?? []).map(decode);

/** Records a successful search. */
export function rememberPlayer({ username, platform }: RecentPlayer) {
  const entry = platform === 'lichess' ? `lichess:${username}` : username;
  const others = (readStorage<string[]>(STORAGE_KEYS.recent) ?? []).filter((e) => e !== entry);
  writeStorage(STORAGE_KEYS.recent, [entry, ...others].slice(0, RECENT_PLAYERS_MAX));
}

/** Forgets one searched player, given its stored entry. Returns where it was, for undo. */
export function forgetPlayer(entry: string) {
  const list = readStorage<string[]>(STORAGE_KEYS.recent) ?? [];
  writeStorage(
    STORAGE_KEYS.recent,
    list.filter((e) => e !== entry),
  );
  return list.indexOf(entry);
}

/** Puts a forgotten player back where it was (undo). */
export function restorePlayer(entry: string, index: number) {
  const list = (readStorage<string[]>(STORAGE_KEYS.recent) ?? []).filter((e) => e !== entry);
  list.splice(Math.min(Math.max(index, 0), list.length), 0, entry);
  writeStorage(STORAGE_KEYS.recent, list.slice(0, RECENT_PLAYERS_MAX));
}
