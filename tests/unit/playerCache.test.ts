// The shared player cache: one download per player, joined while running, reused afterwards.
import { describe, expect, it, vi } from 'vitest';
import { ApiError, GamesDownloadError } from '@/lib/api/http';
import { cachedPlayer, forgetCachedPlayer, loadCachedPlayer, PLAYER_CACHE_MS } from '@/state/playerCache';
import { validUsername } from '@/state/usePlayerLoader';

// A player with no games: GameLibrary has no months to download.
const info = { profile: null, stats: null, archives: [] };

describe('the player cache', () => {
  it('downloads a player once, however many times they are asked for at once', async () => {
    const fetchInfo = vi.fn(async () => info);
    const first = loadCachedPlayer('Hikaru', 'chesscom', undefined, fetchInfo);
    const second = loadCachedPlayer('hikaru', 'chesscom', undefined, fetchInfo);
    const [a, b] = await Promise.all([first.promise, second.promise]);
    expect(fetchInfo).toHaveBeenCalledTimes(1);
    expect(a).toBe(b);
    // Afterwards: from the cache, at once.
    expect(cachedPlayer('hikaru', 'chesscom')).toBe(a);
    await loadCachedPlayer('hikaru', 'chesscom', undefined, fetchInfo).promise;
    expect(fetchInfo).toHaveBeenCalledTimes(1);
    // Kept per site: the same name on Lichess is another player.
    expect(cachedPlayer('hikaru', 'lichess')).toBeNull();
    forgetCachedPlayer('hikaru', 'chesscom');
  });

  it('goes stale after a while, so new games show up', async () => {
    const fetchInfo = vi.fn(async () => info);
    await loadCachedPlayer('stale', 'chesscom', undefined, fetchInfo).promise;
    expect(cachedPlayer('stale', 'chesscom', Date.now() + PLAYER_CACHE_MS + 1)).toBeNull();
    forgetCachedPlayer('stale', 'chesscom');
  });

  it("doesn't keep a failure, so trying again asks again", async () => {
    const fetchInfo = vi.fn(async () => {
      throw new Error('notfound');
    });
    await expect(loadCachedPlayer('nobody', 'chesscom', undefined, fetchInfo).promise).rejects.toThrow('notfound');
    expect(cachedPlayer('nobody', 'chesscom')).toBeNull();
    await expect(loadCachedPlayer('nobody', 'chesscom', undefined, fetchInfo).promise).rejects.toThrow();
    expect(fetchInfo).toHaveBeenCalledTimes(2);
  });

  it('reports the profile step to whoever is watching', async () => {
    const steps: string[] = [];
    await loadCachedPlayer(
      'watched',
      'chesscom',
      (p) => steps.push(p.step),
      async () => info,
    ).promise;
    expect(steps[0]).toBe('games');
    forgetCachedPlayer('watched', 'chesscom');
  });
});

describe('usernames', () => {
  it('accepts what the sites allow and rejects the rest before asking them', () => {
    expect(['hikaru', 'Magnus_Carlsen', 'DrNykterstein', 'a-b', 'x1']).toSatisfy((names: string[]) => names.every(validUsername));
    expect(['a', 'two words', 'name!', 'x'.repeat(31), '']).toSatisfy((names: string[]) => names.every((n) => !validUsername(n)));
  });

  it('marks a failure after the profile loaded as a games download failure', async () => {
    // Lichess answering 404 for the games, with the profile already found.
    vi.stubGlobal('fetch', async () => new Response('{"error":"Not found"}', { status: 404 }));
    const fetchInfo = vi.fn(async () => info);
    const error = await loadCachedPlayer('found', 'lichess', undefined, fetchInfo).promise.catch((e: unknown) => e);
    expect(error).toBeInstanceOf(GamesDownloadError);
    expect((error as GamesDownloadError).reason).toBeInstanceOf(ApiError);
    expect(cachedPlayer('found', 'lichess')).toBeNull();
    vi.unstubAllGlobals();
  });
});
