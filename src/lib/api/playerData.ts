// Loads a player and their games for a period, from either site, with caching.
import { toRecord } from '@/lib/stats/records';
import { LICHESS_MAX_GAMES, PERIODS } from '@/lib/constants';
import type { GameRecord, Period, Platform, PlayerProfile, PlayerStats, SourceGame } from '@/types';
import { fetchArchives, fetchChesscomPlayer, fetchMonth, monthEnd } from './chesscom';
import * as lichess from './lichess';

const DAY = 864e5;

export interface PlayerInfo {
  profile: PlayerProfile | null;
  stats: PlayerStats | null;
  /** Monthly archive addresses; for Lichess, a single placeholder when there are games. */
  archives: string[];
}

/** Profile, ratings and archive list from either site. */
export async function fetchPlayerInfo(username: string, platform: Platform, signal?: AbortSignal): Promise<PlayerInfo> {
  if (platform === 'chesscom') return fetchChesscomPlayer(username, signal);
  const { profile, stats } = await lichess.fetchUser(username, signal);
  return { profile, stats, archives: profile.games === 0 ? [] : ['lichess'] };
}

export interface LoadProgress {
  /** Months fetched and months needed (Chess.com). */
  done: number;
  total: number;
  /** Games received so far (Lichess). */
  count?: number;
}

export interface PeriodGames {
  games: GameRecord[];
  /** The period before this one, for comparisons. */
  previous: GameRecord[];
  notice: string;
}

/** Downloads games for one player and remembers what it already has. */
export class GameLibrary {
  private months = new Map<string, SourceGame[]>();
  private downloaded: { since: number; games: SourceGame[]; truncated: boolean; oldest: number } | null = null;

  constructor(
    readonly username: string,
    readonly platform: Platform,
    readonly archives: string[],
  ) {}

  load(period: Period, onProgress?: (p: LoadProgress) => void, signal?: AbortSignal): Promise<PeriodGames> {
    const { days } = PERIODS[period];
    const cutoff = days ? Date.now() - days * DAY : 0;
    const previousCutoff = days ? cutoff - days * DAY : 0;
    return this.platform === 'lichess'
      ? this.loadLichess(days, cutoff, previousCutoff, onProgress, signal)
      : this.loadChesscom(days, cutoff, previousCutoff, onProgress, signal);
  }

  private split(records: GameRecord[], cutoff: number, previousCutoff: number | null) {
    return {
      games: records.filter((r) => r.endedAt >= cutoff),
      previous: previousCutoff == null ? [] : records.filter((r) => r.endedAt >= previousCutoff && r.endedAt < cutoff),
    };
  }

  private toRecords = (games: SourceGame[]) => games.map((g) => toRecord(g, this.username)).sort((a, b) => b.endedAt - a.endedAt);

  private async loadChesscom(days: number, cutoff: number, previousCutoff: number, onProgress?: (p: LoadProgress) => void, signal?: AbortSignal) {
    const needed = this.archives.filter((url) => !days || monthEnd(url) > previousCutoff);
    const missing = needed.filter((url) => !this.months.has(url));
    onProgress?.({ done: 0, total: missing.length });
    for (let i = 0; i < missing.length; i++) {
      this.months.set(missing[i], await fetchMonth(missing[i], signal));
      onProgress?.({ done: i + 1, total: missing.length });
    }
    const records = this.toRecords(needed.flatMap((url) => this.months.get(url) ?? []));
    return { ...this.split(records, cutoff, days ? previousCutoff : null), notice: '' };
  }

  private covers(since: number, cutoff: number) {
    const have = this.downloaded;
    if (!have) return false;
    if (!since) return have.since === 0;
    return have.since <= since + 60e3 && (!have.truncated || have.oldest <= cutoff);
  }

  private async loadLichess(days: number, cutoff: number, previousCutoff: number, onProgress?: (p: LoadProgress) => void, signal?: AbortSignal) {
    const since = days ? previousCutoff : 0;
    if (!this.covers(since, cutoff)) {
      const max = days ? LICHESS_MAX_GAMES.ranged : LICHESS_MAX_GAMES.allTime;
      const { games, truncated } = await lichess.fetchGames(this.username, {
        since: since || undefined,
        max,
        signal,
        onCount: (count) => onProgress?.({ done: 0, total: 0, count }),
      });
      const oldest = games.length ? games[games.length - 1].end_time * 1000 : 0;
      this.downloaded = { since, games, truncated, oldest };
    }
    const have = this.downloaded as NonNullable<typeof this.downloaded>;
    // A capped download may not reach back far enough for a fair comparison.
    const comparable = days > 0 && !(have.truncated && have.oldest > previousCutoff);
    const split = this.split(this.toRecords(have.games), cutoff, comparable ? previousCutoff : null);
    const capped = have.truncated && (!days || have.oldest > cutoff);
    return { ...split, notice: capped ? `Showing the newest ${split.games.length} games, the most Plyback downloads from Lichess at once.` : '' };
  }
}

/** A player and their recent games, for the comparison page. */
export async function fetchRecentPlayer(username: string, platform: Platform, days: number) {
  const info = await fetchPlayerInfo(username, platform);
  const cutoff = Date.now() - days * DAY;
  let games: SourceGame[] = [];
  if (platform === 'lichess') games = (await lichess.fetchGames(username, { since: cutoff, max: 300 })).games;
  else for (const url of info.archives.filter((u) => monthEnd(u) > cutoff)) games.push(...(await fetchMonth(url)));
  const records = games
    .filter((g) => g.end_time * 1000 >= cutoff)
    .map((g) => toRecord(g, username))
    .sort((a, b) => b.endedAt - a.endedAt);
  return { ...info, records };
}

/** Past games between two players, further back than the loaded period. */
export async function fetchMeetings(username: string, platform: Platform, opponent: string, onProgress: (message: string) => void) {
  let games: SourceGame[] = [];
  if (platform === 'lichess') games = (await lichess.fetchGames(username, { versus: opponent, max: 200 })).games;
  else {
    const months = (await fetchArchives(username)).slice(-12);
    for (let i = 0; i < months.length; i++) {
      onProgress(`Searching month ${i + 1} of ${months.length}…`);
      const month = await fetchMonth(months[i]);
      games.push(...month.filter((g) => [g.white?.username, g.black?.username].some((n) => n?.toLowerCase() === opponent)));
    }
  }
  return {
    games: games
      .filter((g) => g.pgn && g.rules === 'chess')
      .map((g) => toRecord(g, username))
      .sort((a, b) => b.endedAt - a.endedAt),
    span: platform === 'lichess' ? 'up to 200 of their latest meetings' : 'past 12 months of activity',
  };
}
