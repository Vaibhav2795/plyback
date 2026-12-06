// One download per player: the profile, the archive list and the default period's games, kept by
// site and username. Asking again while a download is running joins it (the player page and a
// second click never fetch twice); asking again later is instant until the entry goes stale.
import { fetchPlayerInfo, GameLibrary, type LoadProgress, type PeriodGames, type PlayerInfo } from '@/lib/api/playerData';
import { GamesDownloadError } from '@/lib/api/http';
import { DEFAULT_PERIOD } from '@/lib/constants';
import type { Platform, PlayerProfile } from '@/types';

/** How long a downloaded player is reused before fetching again (new games get played). */
export const PLAYER_CACHE_MS = 10 * 60_000;
const MAX_PLAYERS = 8;

export interface CachedPlayer {
  info: PlayerInfo;
  library: GameLibrary;
  data: PeriodGames;
}

export type PlayerProgress = { step: 'games'; profile: PlayerProfile | null } | { step: 'months'; progress: LoadProgress };

interface Entry {
  at: number;
  value?: CachedPlayer;
  promise?: Promise<CachedPlayer>;
  controller?: AbortController;
  /** Who is watching the download's progress. */
  listeners: Set<(progress: PlayerProgress) => void>;
}

const entries = new Map<string, Entry>();
export const cacheKey = (username: string, platform: Platform) => `${platform}:${username.trim().toLowerCase()}`;

/** The player, if downloaded recently. */
export function cachedPlayer(username: string, platform: Platform, now = Date.now()): CachedPlayer | null {
  const entry = entries.get(cacheKey(username, platform));
  return entry?.value && now - entry.at < PLAYER_CACHE_MS ? entry.value : null;
}

/** Forget a player (a failed or cancelled download), so the next ask starts again. */
export function forgetCachedPlayer(username: string, platform: Platform) {
  const key = cacheKey(username, platform);
  entries.get(key)?.controller?.abort();
  entries.delete(key);
}

/**
 * The player's data: from the cache, from a download already running, or a new download.
 * `onProgress` hears this download's steps; `fetchInfo` is swappable for tests.
 */
export function loadCachedPlayer(
  username: string,
  platform: Platform,
  onProgress?: (progress: PlayerProgress) => void,
  fetchInfo: typeof fetchPlayerInfo = fetchPlayerInfo,
): { promise: Promise<CachedPlayer>; stopListening: () => void } {
  const key = cacheKey(username, platform);
  const known = cachedPlayer(username, platform);
  if (known) return { promise: Promise.resolve(known), stopListening: () => {} };
  let entry = entries.get(key);
  if (!entry?.promise) {
    const controller = new AbortController();
    const fresh: Entry = { at: Date.now(), controller, listeners: new Set() };
    const tell = (progress: PlayerProgress) => fresh.listeners.forEach((listener) => listener(progress));
    fresh.promise = (async () => {
      const info = await fetchInfo(username, platform, controller.signal);
      tell({ step: 'games', profile: info.profile });
      const library = new GameLibrary(username, platform, info.archives);
      const data = await library
        .load(DEFAULT_PERIOD, (progress) => tell({ step: 'months', progress }), controller.signal)
        .catch((error: unknown) => {
          throw new GamesDownloadError(error);
        });
      return { info, library, data };
    })().then(
      (value) => {
        Object.assign(fresh, { value, at: Date.now(), promise: undefined, controller: undefined });
        fresh.listeners.clear();
        // Keep the most recent few.
        while (entries.size > MAX_PLAYERS) entries.delete(entries.keys().next().value as string);
        return value;
      },
      (error) => {
        if (entries.get(key) === fresh) entries.delete(key);
        throw error;
      },
    );
    entries.delete(key);
    entries.set(key, fresh);
    entry = fresh;
  }
  const watching = entry;
  if (onProgress) watching.listeners.add(onProgress);
  return { promise: watching.promise as Promise<CachedPlayer>, stopListening: () => onProgress && watching.listeners.delete(onProgress) };
}
