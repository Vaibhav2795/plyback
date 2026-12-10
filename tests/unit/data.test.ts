import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseArchives, parseGames, parseLeaderboards, monthEnd } from '@/lib/api/chesscom';
import { ApiError, GamesDownloadError, playerErrorMessage, request } from '@/lib/api/http';
import { parseGame, parseUser } from '@/lib/api/lichess';
import { cachedEvals, isReviewed, saveEvals } from '@/lib/reviewCache';
import { rememberPlayer, recentPlayers } from '@/lib/savedGames';
import { parseShare, shareLink } from '@/lib/share/links';
import { readStorage, removeStorage, writeStorage } from '@/lib/storage';
import { toRecord } from '@/lib/stats/records';

const fixture = (name: string) => JSON.parse(readFileSync(new URL(`../fixtures/${name}`, import.meta.url), 'utf8'));
const chesscom = fixture('chesscom.json');
const lichess = fixture('lichess.json');

/** An in-memory localStorage that can be made to fail. */
function fakeStorage(fail: 'never' | 'writes' | 'everything' = 'never') {
  const items = new Map<string, string>();
  const guard = (writing: boolean) => {
    if (fail === 'everything' || (writing && fail === 'writes')) throw new Error('QuotaExceededError');
  };
  const storage = {
    getItem: (k: string) => (guard(false), items.get(k) ?? null),
    setItem: (k: string, v: string) => (guard(true), void items.set(k, v)),
    removeItem: (k: string) => (guard(false), void items.delete(k)),
  };
  vi.stubGlobal('localStorage', storage);
  return items;
}
afterEach(() => vi.unstubAllGlobals());

describe('storage', () => {
  it('round-trips JSON and removes', () => {
    fakeStorage();
    expect(writeStorage('k', { a: 1 })).toBe(true);
    expect(readStorage('k')).toEqual({ a: 1 });
    removeStorage('k');
    expect(readStorage('k')).toBeNull();
  });
  it('survives localStorage throwing', () => {
    fakeStorage('everything');
    expect(writeStorage('k', 1)).toBe(false);
    expect(readStorage('k')).toBeNull();
    expect(() => removeStorage('k')).not.toThrow();
  });
  it('gives up quietly when storage stays full', () => {
    fakeStorage('writes');
    expect(writeStorage('k', 1)).toBe(false);
  });
  it('keeps the review cache format used by earlier versions', () => {
    const items = fakeStorage();
    saveEvals('https://x/1', 12, [{ cp: 20, mate: null, best: 'e2e4', pv: ['e2e4', 'e7e5'] }]);
    expect(items.get('cr:g:https://x/1:12')).toBe('[[20,null,"e2e4","e2e4 e7e5"]]');
    expect(cachedEvals('https://x/1', 1, 10)?.[0].pv).toEqual(['e2e4', 'e7e5']);
    expect(cachedEvals('https://x/1', 1, 14)).toBeNull();
    expect(cachedEvals('https://x/1', 2, 10)).toBeNull();
    // Reviewed at the old default (12) still counts now that the default is deeper; a habit scan alone doesn't.
    expect(isReviewed('https://x/1')).toBe(true);
    saveEvals('https://x/2', 10, [{ cp: 0, mate: null, best: null, pv: [] }]);
    expect(isReviewed('https://x/2')).toBe(false);
  });
  it('remembers recent players in the stored form', () => {
    const items = fakeStorage();
    rememberPlayer({ username: 'a', platform: 'chesscom' });
    rememberPlayer({ username: 'b', platform: 'lichess' });
    expect(items.get('cr:recent')).toBe('["lichess:b","a"]');
    expect(recentPlayers()[0]).toEqual({ username: 'b', platform: 'lichess' });
  });
});

describe('Chess.com parsing', () => {
  const months = chesscom.players.demo_player.months;
  const [first] = Object.keys(months).sort();
  it('reads a month of games and drops incomplete ones', () => {
    const games = parseGames({ games: [...months[first], { url: 'x' }, null] });
    expect(games).toHaveLength(months[first].length);
    const game = toRecord(games[0], 'DEMO_PLAYER');
    expect(game.username).toBe('demo_player');
    expect(['W', 'L', 'D']).toContain(game.result);
  });
  it('tolerates unexpected shapes', () => {
    expect(parseGames(null)).toEqual([]);
    expect(parseArchives({ archives: ['a', 3] })).toEqual(['a']);
    expect(parseLeaderboards({ live_blitz: [{ username: 'a' }, {}], daily: 'no' })).toEqual({ live_blitz: [{ username: 'a' }], daily: [] });
  });
  it('finds where a month ends', () => expect(monthEnd('https://x/games/2026/11')).toBe(new Date(2026, 11, 1).getTime()));
});

describe('Lichess parsing', () => {
  it('converts games to the shared shape', () => {
    const game = parseGame(lichess.games[0]);
    expect(game).toMatchObject({ site: 'lichess', rules: 'chess', url: `https://lichess.org/${lichess.games[0].id}`, bookPly: 6 });
    expect(game.white.username).toBeTruthy();
  });
  it('maps statuses, computer opponents and speeds', () => {
    const game = parseGame({
      id: 'x',
      variant: 'standard',
      speed: 'correspondence',
      status: 'outoftime',
      winner: 'black',
      players: { white: { user: { name: 'A' }, rating: 1500 }, black: { aiLevel: 3 } },
    });
    expect([game.time_class, game.white.result, game.black.result, game.black.username]).toEqual(['daily', 'timeout', 'win', 'Stockfish level 3']);
  });
  it('keeps only ratings that have games', () => {
    const { stats, profile } = parseUser({ username: 'A', perfs: { blitz: { games: 3, rating: 1600 }, rapid: { games: 0, rating: 1500 } } });
    expect(stats).toEqual({ chess_blitz: { last: { rating: 1600 } } });
    expect(profile.status).toBe('');
  });
});

describe('request errors', () => {
  const respondWith = (status: number) => vi.stubGlobal('fetch', async () => new Response('{}', { status }));
  it.each([
    [404, 'notfound', /No Chess.com player called “bo”/],
    [403, 'private', /may be private or closed/],
    [429, 'ratelimit', /rate-limiting/],
    [500, 'http', /Couldn't reach Chess.com \(HTTP 500\)/],
  ])('turns %i into a %s error with a friendly message', async (status, kind, message) => {
    respondWith(status);
    const error = await request('https://x').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).kind).toBe(kind);
    expect(playerErrorMessage(error, 'bo', 'chesscom')).toMatch(message);
  });

  it("doesn't call a player missing when only their games failed to download", () => {
    const games = (status: number, kind: ApiError['kind']) => new GamesDownloadError(new ApiError(kind, status));
    const missing = playerErrorMessage(games(404, 'notfound'), 'bo', 'lichess');
    expect(missing).toBe("Found bo on Lichess, but couldn't download their games (HTTP 404). Try again in a few minutes.");
    expect(missing).not.toMatch(/No Lichess player/);
    expect(playerErrorMessage(games(429, 'ratelimit'), 'bo', 'lichess')).toMatch(/rate-limiting/);
    expect(playerErrorMessage(new GamesDownloadError(new Error('Failed to fetch')), 'bo', 'chesscom')).toMatch(/download their games \(Failed to fetch\)/);
  });
});

describe('share links', () => {
  const base = { ...toRecord(parseGame(lichess.games[0]), 'demo_lichess'), colour: 'black' as const };
  const read = (link: string) => parseShare(new URL(link).search, new URL(link).hash);
  it('round-trips each kind of game', () => {
    expect(read(shareLink({ ...base, url: 'https://lichess.org/abcd1234' }, 3, 'https://p.test'))).toEqual({
      kind: 'lichess',
      id: 'abcd1234',
      ply: 3,
      side: 'black',
    });
    expect(read(shareLink({ ...base, url: 'https://www.chess.com/game/live/987' }, 2, 'https://p.test'))).toMatchObject({
      kind: 'chesscom',
      id: '987',
      ply: 2,
    });
    expect(read(shareLink({ ...base, url: 'pgn:xyz' }, 1, 'https://p.test'))).toMatchObject({ kind: 'pgn', ply: 1 });
  });
  it('ignores links that are not shares', () => {
    expect(parseShare('', '')).toBeNull();
    expect(parseShare('', '#pgn=%%%')).toBeNull();
  });
});
