// The live lobby and viewer: Lichess formats, merging, the lobby cache, the feed and the engine order.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parsePgn } from '@/lib/chess/pgn';
import { applyStreamLine, emptyFeed, feedFromPgn, feedPgn, historyFromMoves, withHistory, type Feed } from '@/lib/live/feed';
import { mergeGames, parseRoundGames, parseStatusEvent, parseTvGame, playMoves, plyOfFen, resultOf, timeControlLabel } from '@/lib/live/parse';
import { liveGamePath, type LiveGame, type LiveLobby } from '@/lib/live/types';
import { nextStep, rateMoves } from '@/features/live/viewer/useLiveEvals';
import type { EngineEval } from '@/types';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

/** A game as /api/tv/{channel} and /api/games/export/_ids send it (moves and clocks included). */
const tvGame = (extra: Record<string, unknown> = {}) => ({
  id: 'AbCd1234',
  rated: true,
  variant: 'standard',
  speed: 'blitz',
  perf: 'blitz',
  createdAt: 1796307867960,
  lastMoveAt: 1796307900000,
  status: 'started',
  players: {
    white: { user: { name: 'Alice', title: 'GM', id: 'alice' }, rating: 2850 },
    black: { user: { name: 'Bob', id: 'bob' }, rating: 2790 },
  },
  moves: 'e4 e5 Nf3',
  clocks: [18000, 17950, 17800],
  clock: { initial: 180, increment: 2, totalTime: 260 },
  ...extra,
});

const game = (id: string, extra: Partial<LiveGame> = {}): LiveGame => ({
  id,
  kind: 'game',
  speed: 'blitz',
  channels: ['blitz'],
  white: { name: `${id}-w`, rating: 2500, clock: 60_000 },
  black: { name: `${id}-b`, rating: 2500, clock: 60_000 },
  fen: START,
  lastMove: null,
  ply: 0,
  clockAt: null,
  timeControl: '3+0',
  result: null,
  url: `https://lichess.org/${id}`,
  ...extra,
});

describe('Lichess live formats', () => {
  it('labels time controls like Lichess', () => {
    expect(timeControlLabel(180, 0)).toBe('3+0');
    expect(timeControlLabel(600, 5)).toBe('10+5');
    expect(timeControlLabel(30, 0)).toBe('½+0');
    expect(timeControlLabel(15, 0)).toBe('¼+0');
    expect(timeControlLabel(undefined, 0)).toBe('');
  });

  it('reads results', () => {
    expect(resultOf('started', undefined)).toBeNull();
    expect(resultOf('mate', 'white')).toBe('1-0');
    expect(resultOf('outoftime', 'black')).toBe('0-1');
    expect(resultOf('draw', undefined)).toBe('½-½');
    expect(resultOf('stalemate', undefined)).toBe('½-½');
  });

  it('replays moves to the current position, stopping at a move it cannot read', () => {
    expect(playMoves('e4 e5 Nf3')).toEqual({ fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2', lastMove: 'g1f3', ply: 3 });
    expect(playMoves('e4 Ke4 Nf3').ply).toBe(1);
    expect(playMoves('').fen).toBe(START);
  });

  it('reads a TV game: position, last move, clocks and when they were read', () => {
    const parsed = parseTvGame(tvGame(), 'blitz')!;
    expect(parsed).toMatchObject({
      id: 'AbCd1234',
      kind: 'game',
      speed: 'blitz',
      channels: ['blitz'],
      lastMove: 'g1f3',
      ply: 3,
      timeControl: '3+2',
      result: null,
      url: 'https://lichess.org/AbCd1234',
      clockAt: 1796307900000,
    });
    // Centiseconds after each move: White's are the even entries.
    expect(parsed.white).toEqual({ name: 'Alice', title: 'GM', rating: 2850, clock: 178_000 });
    expect(parsed.black).toEqual({ name: 'Bob', title: undefined, rating: 2790, clock: 179_500 });
  });

  it('keeps clocks still until both sides have moved, and once a game is over', () => {
    expect(parseTvGame(tvGame({ moves: 'e4', clocks: [18000] }))!.clockAt).toBeNull();
    const over = parseTvGame(tvGame({ status: 'resign', winner: 'black' }))!;
    expect(over.result).toBe('0-1');
    expect(over.clockAt).toBeNull();
  });

  it('uses the starting clock when no move has been played', () => {
    const fresh = parseTvGame(tvGame({ moves: '', clocks: undefined }))!;
    expect(fresh.white.clock).toBe(180_000);
    expect(fresh.black.clock).toBe(180_000);
    expect(fresh.ply).toBe(0);
  });

  it('skips variants and games that never started', () => {
    expect(parseTvGame(tvGame({ variant: 'chess960' }))).toBeNull();
    expect(parseTvGame(tvGame({ initialFen: '8/8/8/8/8/8/8/K6k w - - 0 1' }))).toBeNull();
    expect(parseTvGame(tvGame({ status: 'aborted' }))).toBeNull();
    expect(parseTvGame({})).toBeNull();
  });

  it('names engines and anonymous players', () => {
    const parsed = parseTvGame(tvGame({ players: { white: { aiLevel: 8 }, black: {} } }))!;
    expect(parsed.white.name).toBe('Stockfish level 8');
    expect(parsed.black.name).toBe('Anonymous');
  });

  it('reads status events from the shared games stream', () => {
    expect(parseStatusEvent({ id: 'AbCd1234', status: 20, statusName: 'started' })).toEqual({ id: 'AbCd1234', result: null });
    expect(parseStatusEvent({ id: 'AbCd1234', status: 31, statusName: 'resign', winner: 'white' })).toEqual({
      id: 'AbCd1234',
      result: '1-0',
      termination: 'resign',
    });
    expect(parseStatusEvent({ id: 'AbCd1234', status: 34, statusName: 'draw' })).toEqual({ id: 'AbCd1234', result: '½-½', termination: 'draw' });
    expect(parseStatusEvent({})).toBeNull();
  });

  it('reads a broadcast round: clocks in centiseconds, think time, results and move count', () => {
    const round = {
      id: 'K9grUNXr',
      name: 'Game 8',
      url: 'https://lichess.org/broadcast/wcc/game-8/K9grUNXr',
      tour: 'WCC',
      tourUrl: '',
      tier: 5,
      speed: 'classical',
    };
    const now = 1_000_000_000;
    const [ongoing, drawn] = parseRoundGames(
      {
        games: [
          {
            id: 'mnKMvPYn',
            fen: 'r2qkb1r/p2ppppp/1pn2n2/2p5/2P5/1P3PP1/PB1P1PBP/RN1QK2R b KQkq - 2 7',
            players: [
              { name: 'Gukesh D', title: 'GM', rating: 2710, clock: 678000 },
              { name: 'Sindarov, Javokhir', title: 'GM', rating: 2782, clock: 641000 },
            ],
            lastMove: 'f1g2',
            thinkTime: 246,
            status: '*',
          },
          { id: 'zzzzzzzz', fen: START, players: [{ name: 'A' }, { name: 'B' }], status: '1/2-1/2' },
        ],
      },
      round,
      now,
    );
    expect(ongoing).toMatchObject({
      kind: 'broadcast',
      round: 'K9grUNXr',
      ply: 13,
      lastMove: 'f1g2',
      clockAt: now - 246_000,
      timeControl: 'Classical',
      result: null,
      url: 'https://lichess.org/broadcast/wcc/game-8/K9grUNXr/mnKMvPYn',
    });
    expect(ongoing.white.clock).toBe(6_780_000);
    expect(drawn.result).toBe('½-½');
    expect(drawn.clockAt).toBeNull();
    expect(liveGamePath(ongoing)).toBe('/live/broadcast/K9grUNXr/mnKMvPYn');
    expect(liveGamePath(game('AbCd1234'))).toBe('/live/game/AbCd1234');
  });

  it('counts half-moves from a position', () => {
    expect(plyOfFen(START)).toBe(0);
    expect(plyOfFen('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1')).toBe(1);
    expect(plyOfFen('8/8/8/8/8/8/8/K6k w - - 0 41')).toBe(80);
  });

  it('merges lists into one entry per game, keeping every channel and the newest position', () => {
    const merged = mergeGames([[game('a', { channels: ['best'], ply: 10 }), game('b')], [game('a', { channels: ['blitz'], ply: 12 })]]);
    expect(merged.map((g) => g.id)).toEqual(['a', 'b']);
    expect(merged[0].channels).toEqual(['best', 'blitz']);
    expect(merged[0].ply).toBe(12);
  });
});

describe('the lobby tabs and the home strip', () => {
  // These modules are client components' helpers; importing them needs no DOM.
  const lobby: LiveLobby = {
    fetchedAt: 0,
    featured: ['feat'],
    tournaments: [],
    moreTournaments: 0,
    games: [
      game('low', { channels: ['best'], white: { name: 'w', rating: 2000, clock: 0 }, black: { name: 'b', rating: 2000, clock: 0 } }),
      game('high', { channels: ['best'], white: { name: 'w', rating: 3000, clock: 0 }, black: { name: 'b', rating: 3000, clock: 0 } }),
      game('feat', { channels: ['best', 'bullet'], speed: 'bullet' }),
      game('rapid', { channels: ['rapid'], speed: 'rapid', white: { name: 'w', rating: 2900, clock: 0 }, black: { name: 'b', rating: 2900, clock: 0 } }),
      game('done', { channels: ['classical'], speed: 'classical', result: '1-0' }),
    ],
  };

  it('puts the channel’s main game first, then sorts by rating, and tops up Top rated', async () => {
    const { channelGames } = await import('@/features/live/LiveLobby');
    expect(channelGames(lobby, 'best').map((g) => g.id)).toEqual(['feat', 'high', 'low', 'rapid', 'done']);
    expect(channelGames(lobby, 'rapid').map((g) => g.id)).toEqual(['rapid']);
    expect(channelGames(lobby, 'blitz')).toEqual([]);
  });

  it('fills the home strip with games still being played, longer ones first', async () => {
    const { stripGames } = await import('@/features/live/LiveStrip');
    expect(stripGames(lobby).map((g) => g.id)).toEqual(['feat', 'rapid', 'high', 'low']);
  });
});

describe('the lobby in the browser', () => {
  beforeEach(() => vi.resetModules());
  afterEach(() => vi.unstubAllGlobals());

  it('drops games shown as finished at the next refresh, and never steps a game back', async () => {
    const body: LiveLobby = { fetchedAt: 1, featured: [], tournaments: [], moreTournaments: 0, games: [game('a', { ply: 10 }), game('b', { ply: 4 })] };
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify(body))),
    );
    const store = await import('@/features/live/liveStore');
    await store.refreshLobby();
    expect(store.liveState().lobby?.games.map((g) => g.id)).toEqual(['a', 'b']);

    store.applyUpdate('b', { ply: 8, fen: 'x' });
    store.applyUpdate('b', { ply: 6, fen: 'older' });
    expect(store.liveState().updates.b).toMatchObject({ ply: 8, fen: 'x' });

    store.applyUpdate('a', { result: '1-0' });
    expect(store.withUpdate(body.games[0], store.liveState().updates).result).toBe('1-0');

    await store.refreshLobby();
    // "a" was shown as finished: gone now. "b"'s update is still ahead of the lobby's copy.
    expect(store.liveState().lobby?.games.map((g) => g.id)).toEqual(['b']);
    expect(store.liveState().updates.b?.ply).toBe(8);
  });

  it('keeps the last lobby and says so when a refresh fails', async () => {
    const ok: LiveLobby = { fetchedAt: 1, featured: [], tournaments: [], moreTournaments: 0, games: [game('a')] };
    const fetch = vi.fn(async () => new Response(JSON.stringify(ok)));
    vi.stubGlobal('fetch', fetch);
    const store = await import('@/features/live/liveStore');
    await store.refreshLobby();
    fetch.mockImplementation(async () => new Response(JSON.stringify({ error: 'Lichess is busy.' }), { status: 503 }));
    await store.refreshLobby();
    expect(store.liveState().lobby?.games).toHaveLength(1);
    expect(store.liveState().error).toBe('Lichess is busy.');
  });
});

describe('the lobby on the server', () => {
  beforeEach(() => vi.resetModules());
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  const ndjson = (lines: unknown[]) => new Response(lines.map((l) => JSON.stringify(l)).join('\n') + '\n');

  function lichess(overrides: Record<string, () => Response> = {}) {
    const calls: string[] = [];
    const fetch = vi.fn(async (url: string) => {
      const { pathname, search } = new URL(url);
      calls.push(pathname + search);
      for (const [path, answer] of Object.entries(overrides)) if (pathname === path) return answer();
      if (pathname === '/api/tv/channels')
        return new Response(JSON.stringify({ best: { gameId: 'AbCd1234' }, blitz: { gameId: 'AbCd1234' }, rapid: { gameId: 'Rapid001' } }));
      if (pathname === '/api/tv/best' || pathname === '/api/tv/blitz') return ndjson([tvGame()]);
      if (pathname.startsWith('/api/tv/')) return ndjson([]);
      if (pathname === '/api/games/export/_ids') return ndjson([tvGame({ id: 'Rapid001', speed: 'rapid' })]);
      if (pathname === '/api/broadcast/top')
        return new Response(
          JSON.stringify({
            active: [{ tour: { id: 'WccTour1', name: 'WCC', tier: 5, url: 't' }, round: { id: 'K9grUNXr', name: 'Game 8', ongoing: true, url: 'r' } }],
          }),
        );
      if (pathname === '/api/broadcast/-/-/K9grUNXr')
        return new Response(
          JSON.stringify({
            games: [
              {
                id: 'mnKMvPYn',
                fen: START,
                players: [
                  { name: 'A', title: 'GM', rating: 2800 },
                  { name: 'B', title: 'GM', rating: 2700 },
                ],
                status: '*',
              },
            ],
          }),
        );
      return new Response('', { status: 404 });
    });
    vi.stubGlobal('fetch', fetch);
    return { fetch, calls };
  }

  it('merges TV channels, fetches missing main games in one request, and ranks the broadcasts', async () => {
    const { calls } = lichess();
    const { buildLobby } = await import('@/lib/live/server');
    const lobby = await buildLobby();
    expect(lobby.games.map((g) => [g.id, g.channels])).toEqual([
      ['AbCd1234', ['best', 'blitz']],
      ['Rapid001', ['rapid']],
    ]);
    expect(lobby.featured).toEqual(['AbCd1234', 'AbCd1234', 'Rapid001']);
    expect(lobby.tournaments.map((t) => [t.name, t.round.name, t.stats?.liveGames, t.stats?.avgRating, t.stats?.gms, t.stats?.topBoard?.id])).toEqual([
      ['WCC', 'Game 8', 1, 2750, 2, 'mnKMvPYn'],
    ]);
    expect(lobby.moreTournaments).toBe(0);
    expect(calls.filter((c) => c.startsWith('/api/tv/') && c !== '/api/tv/channels').map((c) => c.split('?')[0])).toEqual([
      '/api/tv/best',
      '/api/tv/blitz',
      '/api/tv/rapid',
      '/api/tv/bullet',
      '/api/tv/classical',
    ]);
    expect(calls.find((c) => c.startsWith('/api/tv/best'))).toContain('nb=12');
  });

  it('serves one lobby for 30 seconds, then rebuilds it in the background', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-03T12:00:00Z'));
    const { fetch } = lichess();
    const { getLobby } = await import('@/lib/live/server');
    const first = await getLobby();
    const calls = fetch.mock.calls.length;
    vi.setSystemTime(new Date('2026-12-03T12:00:20Z'));
    expect(await getLobby()).toBe(first);
    expect(fetch.mock.calls.length).toBe(calls);
    vi.setSystemTime(new Date('2026-12-03T12:00:40Z'));
    // Stale: the old lobby at once, a new one being built.
    expect(await getLobby()).toBe(first);
    await vi.waitFor(() => expect(fetch.mock.calls.length).toBeGreaterThan(calls));
  });

  it('stops asking Lichess for a minute after a 429', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-03T12:00:00Z'));
    const { fetch } = lichess({ '/api/tv/channels': () => new Response('', { status: 429 }) });
    const { buildLobby, RateLimited } = await import('@/lib/live/server');
    await expect(buildLobby()).rejects.toBeInstanceOf(RateLimited);
    const calls = fetch.mock.calls.length;
    vi.setSystemTime(new Date('2026-12-03T12:00:30Z'));
    await expect(buildLobby()).rejects.toBeInstanceOf(RateLimited);
    expect(fetch.mock.calls.length).toBe(calls);
  });

  it('still serves TV games when broadcasts fail, and broadcasts when TV fails', async () => {
    lichess({ '/api/broadcast/top': () => new Response('', { status: 500 }) });
    const { buildLobby } = await import('@/lib/live/server');
    const lobby = await buildLobby();
    expect(lobby.games).not.toHaveLength(0);
    expect(lobby.tournaments).toEqual([]);
  });
});

describe('the live viewer feed', () => {
  const description = (extra: Record<string, unknown> = {}) => ({
    id: 'AbCd1234',
    speed: 'blitz',
    rated: true,
    players: { white: { user: { name: 'Alice', title: 'GM' }, rating: 2850 }, black: { user: { name: 'Bob' }, rating: 2790 } },
    ...extra,
  });

  const play = (lines: unknown[], start: Feed = emptyFeed()) => lines.reduce<Feed>((feed, line, i) => applyStreamLine(feed, line, 1000 + i), start);

  it('builds the moves and clocks from the stream', () => {
    const feed = play([
      description(),
      { fen: START, wc: 180, bc: 180 },
      { fen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1', lm: 'e2e4', wc: 180, bc: 180 },
      { fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', lm: 'e7e5', wc: 179, bc: 177 },
    ]);
    expect(feed.title).toBe('Rated blitz');
    expect(feed.white).toMatchObject({ name: 'Alice', title: 'GM', rating: 2850, clock: 179_000 });
    expect(feed.black.clock).toBe(177_000);
    expect(feed.moves.map((m) => m.san)).toEqual(['e4', 'e5']);
    expect(feed.fens).toHaveLength(3);
    expect(feed.clockAt).toBe(1003);
    expect(feed.result).toBeNull();
  });

  it('marks the end from the closing description, and stops the clocks', () => {
    const feed = play([
      description(),
      { fen: START, wc: 60, bc: 60 },
      { fen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1', lm: 'e2e4', wc: 60, bc: 60 },
      { fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', lm: 'e7e5', wc: 59, bc: 58 },
      description({ status: { id: 31, name: 'resign' }, winner: 'black' }),
    ]);
    expect(feed.result).toBe('0-1');
    expect(feed.clockAt).toBeNull();
    expect(feed.moves).toHaveLength(2);
  });

  it('starts again from the position sent when a move does not fit', () => {
    const odd = '8/8/8/8/8/8/8/K6k w - - 0 60';
    const feed = play([{ fen: START }, { fen: odd, lm: 'a1a8' }]);
    expect(feed.fens).toEqual([odd]);
    expect(feed.moves).toEqual([]);
  });

  it('puts the earlier moves in front of a stream that starts mid-game', () => {
    const history = historyFromMoves('e4 e5 Nf3 Nc6 Bb5');
    const midGame = history.fens[3];
    const feed = play([{ fen: midGame }, { fen: history.fens[4], lm: 'b8c6' }]);
    const joined = withHistory(feed, history);
    expect(joined.moves.map((m) => m.san)).toEqual(['e4', 'e5', 'Nf3', 'Nc6']);
    expect(joined.fens[0]).toBe(START);
    // A history that never reaches the stream's position changes nothing.
    expect(withHistory(feed, historyFromMoves('d4 d5'))).toBe(feed);
  });

  it('reads a broadcast board from its PGN, with clocks and its own address', () => {
    const feed = feedFromPgn(`[Event "FIDE World Chess Championship Match"]
[Round "8.1"]
[White "Gukesh D"]
[Black "Sindarov, Javokhir"]
[Result "*"]
[WhiteElo "2710"]
[WhiteTitle "GM"]
[BlackElo "2782"]
[BroadcastName "FIDE World Chess Championship 2026"]
[GameURL "https://lichess.org/broadcast/wcc/game-8/K9grUNXr/mnKMvPYn"]

1. c4 { [%clk 1:59:56] } 1... c5 { [%clk 1:59:32] } 2. b3 { [%clk 1:59:47] } *`);
    expect(feed.title).toBe('FIDE World Chess Championship 2026 · Round 8');
    expect(feed.white).toMatchObject({ name: 'Gukesh D', title: 'GM', rating: 2710, clock: 7_187_000 });
    expect(feed.black).toMatchObject({ name: 'Sindarov, Javokhir', rating: 2782, clock: 7_172_000 });
    expect(feed.moves.map((m) => m.san)).toEqual(['c4', 'c5', 'b3']);
    expect(feed.result).toBeNull();
    expect(feed.url).toBe('https://lichess.org/broadcast/wcc/game-8/K9grUNXr/mnKMvPYn');
    expect(feedFromPgn('[Result "1/2-1/2"]\n\n1. e4 e5 1/2-1/2').result).toBe('½-½');
  });

  it('writes the game so far as a PGN that reads back the same', () => {
    const feed = play([
      description({ status: 'mate', winner: 'white' }),
      { fen: START },
      { fen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1', lm: 'e2e4' },
    ]);
    const pgn = feedPgn(feed);
    expect(pgn).toContain('[White "Alice"]');
    expect(pgn).toContain('[Result "1-0"]');
    expect(parsePgn(pgn).moves.map((m) => m.san)).toEqual(['e4']);
  });
});

describe('the engine on a live game', () => {
  const evaluation = (cp: number, best: string | null = null): EngineEval => ({ cp, mate: null, best, pv: [] });

  it('evaluates the newest position in full, then every other one quickly from move 1, then in full', () => {
    const fens = ['f0', 'f1', 'f2', 'f3', 'f4'];
    const full = new Map<string, EngineEval>();
    const quick = new Map<string, EngineEval>();
    const step = (focus: number) => nextStep(fens, full, quick, focus);
    expect(step(1)).toEqual({ index: 4, quick: false });
    full.set('f4', evaluation(0));
    // The quick pass, left to right, whatever is being viewed.
    for (const i of [0, 1, 2, 3]) {
      expect(step(1)).toEqual({ index: i, quick: true });
      quick.set(`f${i}`, evaluation(0));
    }
    // Then in full: the viewed position, the one before it, then newest to oldest.
    expect(step(1)).toEqual({ index: 1, quick: false });
    full.set('f1', evaluation(0));
    expect(step(1)).toEqual({ index: 0, quick: false });
    full.set('f0', evaluation(0));
    expect(step(4)).toEqual({ index: 3, quick: false });
    for (const fen of fens) full.set(fen, evaluation(0));
    expect(step(4)).toBeNull();
    expect(nextStep([], full, quick, 0)).toBeNull();
  });

  it('starts a new move in full, and skips the quick pass where the full result is in', () => {
    const fens = ['f0', 'f1', 'f2'];
    const full = new Map<string, EngineEval>([
      ['f0', evaluation(0)],
      ['f1', evaluation(0)],
    ]);
    expect(nextStep(fens, full, new Map(), 2)).toEqual({ index: 2, quick: false });
    full.set('f2', evaluation(0));
    expect(nextStep([...fens, 'f3'], full, new Map(), 3)).toEqual({ index: 3, quick: false });
  });

  it('rates a move once both positions around it are evaluated', () => {
    const history = historyFromMoves('e4 e5 Qh5 Nc6 Qxf7');
    const evals = [evaluation(20), evaluation(30), evaluation(25), undefined, evaluation(-50), evaluation(-900)];
    const rated = rateMoves(history.fens, history.moves, evals);
    expect(rated[0]?.classification).toBe('book');
    expect(rated[2]).toBeNull();
    expect(rated[3]).toBeNull();
    // Qxf7?? loses the queen: from -0.5 to -9 for White.
    expect(rated[4]?.classification).toBe('blunder');
  });

  it('counts book moves from the real move number when the moves start mid-game', () => {
    const history = historyFromMoves('e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6');
    const fens = history.fens.slice(6);
    const moves = history.moves.slice(6);
    const rated = rateMoves(fens, moves, [evaluation(20), evaluation(25), evaluation(22)], 6);
    expect(rated[0]?.classification).not.toBe('book');
  });
});
