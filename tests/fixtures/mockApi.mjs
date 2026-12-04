// Answers Chess.com and Lichess requests from the fixtures, for browser tests.
import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';

const read = (name) => JSON.parse(readFileSync(new URL(name, import.meta.url), 'utf8'));
const chesscom = read('chesscom.json');
const lichess = read('lichess.json');
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };

const json = (route, body, status = 200) => route.fulfill({ status, headers: cors, contentType: 'application/json', body: JSON.stringify(body) });

function answerChesscom(route) {
  const path = new URL(route.request().url()).pathname.replace('/pub/', '');
  if (path === 'leaderboards') return json(route, chesscom.leaderboards);
  const [, name, section, year, month] = path.split('/');
  const player = chesscom.players[name?.toLowerCase()];
  if (!player) return json(route, {}, 404);
  if (!section) return json(route, player.profile);
  if (section === 'stats') return json(route, player.stats);
  if (year === 'archives')
    return json(route, {
      archives: Object.keys(player.months)
        .sort()
        .map((m) => `https://api.chess.com/pub/player/${name}/games/${m}`),
    });
  return json(route, { games: player.months[`${year}/${month}`] ?? [] });
}

function answerLichess(route) {
  const request = route.request();
  if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
  const { pathname } = new URL(request.url());
  const live = answerLichessLive(route, pathname);
  if (live) return live;
  if (pathname === '/api/user/demo_lichess') return json(route, lichess.user);
  if (pathname === '/api/games/user/demo_lichess')
    return route.fulfill({
      status: 200,
      headers: cors,
      contentType: 'application/x-ndjson',
      body: lichess.games.map((g) => JSON.stringify(g)).join('\n') + '\n',
    });
  const game = lichess.games.find((g) => pathname === `/game/export/${g.id}`);
  return game ? json(route, game) : json(route, {}, 404);
}

// ── Live games ─────────────────────────────────────────────────────────────────────────────────
// A lobby with Top rated, Blitz and Rapid games, one broadcast round, and nothing in Bullet or
// Classical (their tabs show the empty state).

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const AFTER_NF3 = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2';

function liveGame(id, channels, speed, white, black, extra = {}) {
  return {
    id,
    kind: 'game',
    speed,
    channels,
    white: { name: white, title: 'GM', rating: 2800, clock: 170_000 },
    black: { name: black, rating: 2750, clock: 165_000 },
    fen: AFTER_NF3,
    lastMove: 'g1f3',
    ply: 3,
    clockAt: null,
    timeControl: speed === 'rapid' ? '10+0' : '3+0',
    result: null,
    url: `https://lichess.org/${id}`,
    ...extra,
  };
}

export const liveLobby = {
  fetchedAt: Date.parse('2026-11-29T12:00:00Z'),
  featured: ['Blitz001'],
  games: [
    liveGame('Blitz001', ['best', 'blitz'], 'blitz', 'TopWhite', 'TopBlack'),
    liveGame('Blitz002', ['blitz'], 'blitz', 'SecondWhite', 'SecondBlack', { result: '1-0' }),
    liveGame('Rapid001', ['best', 'rapid'], 'rapid', 'RapidWhite', 'RapidBlack'),
  ],
  tournaments: [
    {
      id: 'Tour0001',
      name: 'Demo Open 2026',
      url: 'https://lichess.org/broadcast/demo-open/Tour0001',
      tier: 5,
      order: 0,
      round: { id: 'Round001', name: 'Round 3', url: 'https://lichess.org/broadcast/demo-open/round-3/Round001', ongoing: true, startsAt: null },
      lastRound: null,
      speed: 'classical',
      featured: false,
      views: 0,
      stats: {
        roundId: 'Round001',
        games: 1,
        liveGames: 1,
        avgRating: 2775,
        gms: 1,
        topBoard: {
          ...liveGame('Board001', [], 'classical', 'Broadcast, White', 'Broadcast, Black'),
          kind: 'broadcast',
          round: 'Round001',
          timeControl: 'Classical',
          url: 'https://lichess.org/broadcast/demo-open/round-3/Round001/Board001',
        },
      },
    },
    {
      id: 'Tour0002',
      name: 'Demo Rapid Cup',
      url: 'https://lichess.org/broadcast/demo-rapid/Tour0002',
      tier: 4,
      order: 1,
      round: {
        id: 'Round201',
        name: 'Round 5',
        url: 'https://lichess.org/broadcast/demo-rapid/round-5/Round201',
        ongoing: false,
        startsAt: Date.now() + 3 * 3600_000,
      },
      lastRound: { id: 'Round200', name: 'Round 4', url: 'https://lichess.org/broadcast/demo-rapid/round-4/Round200', ongoing: false, startsAt: null },
      speed: 'rapid',
      featured: false,
      views: 0,
      stats: { roundId: 'Round200', games: 6, liveGames: 0, avgRating: 2410, gms: 2, topBoard: null },
    },
  ],
  moreTournaments: 0,
};

const ndjson = (route, lines) =>
  route.fulfill({ status: 200, headers: cors, contentType: 'application/x-ndjson', body: lines.map((l) => JSON.stringify(l)).join('\n') + '\n' });

/** The Lichess game stream for Blitz001: its description, then three moves. */
const STREAM = [
  {
    id: 'Blitz001',
    speed: 'blitz',
    rated: true,
    players: { white: { user: { name: 'TopWhite', title: 'GM' }, rating: 2800 }, black: { user: { name: 'TopBlack' }, rating: 2750 } },
  },
  { fen: START, wc: 180, bc: 180 },
  { fen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1', lm: 'e2e4', wc: 180, bc: 180 },
  { fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', lm: 'e7e5', wc: 178, bc: 177 },
  { fen: AFTER_NF3, lm: 'g1f3', wc: 175, bc: 177 },
];

// ── A broadcast round ──────────────────────────────────────────────────────────────────────────
// Round001 has two boards. Board001 follows the Ruy Lopez until 4.h4, which the masters fixture
// below has never seen (the novelty); Board002 is over. Clocks include a long think (4.h4, 12
// minutes) and Black short of time.
const BROADCAST_MOVES = ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'h4', 'Nf6', 'd3'];
const BROADCAST_CLOCKS = ['1:30:30', '1:30:20', '1:29:40', '1:29:00', '1:28:10', '0:20:00', '1:16:30', '0:04:10', '1:15:00'];
const DEMO_URL = 'https://lichess.org/broadcast/demo-open/round-3/Round001';

function boardPgn(id, board, white, black, moves, clocks, result) {
  const body = moves.map((san, i) => `${i % 2 ? `${Math.floor(i / 2) + 1}...` : `${i / 2 + 1}.`} ${san} { [%clk ${clocks[i]}] }`).join(' ');
  return [
    `[Event "Demo Open 2026"]`,
    `[Site "${DEMO_URL}/${id}"]`,
    `[Round "3.${board}"]`,
    `[White "${white}"]`,
    `[Black "${black}"]`,
    `[Result "${result}"]`,
    `[WhiteElo "2700"]`,
    `[WhiteTitle "GM"]`,
    `[WhiteFideId "1503014"]`,
    `[BlackElo "2650"]`,
    `[BlackTitle "IM"]`,
    `[TimeControl "90+30"]`,
    `[BroadcastName "Demo Open 2026"]`,
    `[GameURL "${DEMO_URL}/${id}"]`,
    '',
    `${body} ${result}`,
  ].join('\n');
}

export const broadcastRoundPgn = [
  boardPgn('Board001', 1, 'Broadcast, White', 'Broadcast, Black', BROADCAST_MOVES, BROADCAST_CLOCKS, '*'),
  boardPgn('Board002', 2, 'Second, Board', 'Other, Player', ['d4', 'd5', 'c4'], ['1:30:30', '1:30:20', '1:29:40'], '1-0'),
].join('\n\n\n');

const broadcastRound = () => ({
  round: { id: 'Round001', name: 'Round 3', ongoing: true },
  tour: { id: 'Tour0001', name: 'Demo Open 2026', url: 'https://lichess.org/broadcast/demo-open/Tour0001' },
  games: [
    {
      id: 'Board001',
      players: [
        { name: 'Broadcast, White', title: 'GM', rating: 2700, fideId: 1503014, fed: 'NOR' },
        { name: 'Broadcast, Black', title: 'IM', rating: 2650, fed: 'IND' },
      ],
      // Black has been thinking for two minutes after 5.d3.
      fen: `${BROADCAST_POSITIONS.at(-1)} 0 5`,
      thinkTime: 120,
      status: '*',
    },
  ],
});

// Ten players: this game's are 2nd and 9th, so the table folds to the top six, a gap, and 9th.
const standings = [
  { name: 'Second, Board', title: 'GM', rating: 2710, fed: 'USA', score: 3, played: 3, rank: 1 },
  { name: 'Broadcast, White', title: 'GM', rating: 2700, fed: 'NOR', score: 2.5, played: 3, rank: 2 },
  ...['Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth'].map((name, i) => ({
    name: `${name}, Player`,
    rating: 2600 - i * 10,
    fed: 'FID',
    score: 2,
    played: 3,
    rank: i + 3,
  })),
  { name: 'Broadcast, Black', title: 'IM', rating: 2650, fed: 'IND', score: 1, played: 3, rank: 9 },
  { name: 'Tenth, Player With A Very Long Name Indeed', rating: 2400, fed: 'FID', score: 0, played: 3, rank: 10 },
];

/** Positions along Board001's opening, by FEN without move counters. */
const BROADCAST_POSITIONS = (() => {
  const chess = new Chess();
  const keys = [chess.fen().split(' ').slice(0, 4).join(' ')];
  for (const san of BROADCAST_MOVES) {
    chess.move(san);
    keys.push(chess.fen().split(' ').slice(0, 4).join(' '));
  }
  return keys;
})();
const RUY_LOPEZ = { eco: 'C70', name: 'Ruy Lopez: Morphy Defense' };
const MASTER_GAME = {
  id: 'MGame001',
  winner: 'white',
  white: { name: 'Kasparov, G.', rating: 2800 },
  black: { name: 'Karpov, A.', rating: 2750 },
  year: 1990,
  month: '1990-10',
};

/** The masters database: Board001's moves up to 3...a6 are known; at move 4 only Ba4 was played. */
export function mastersAnswer(fen) {
  const index = BROADCAST_POSITIONS.indexOf((fen ?? '').split(' ').slice(0, 4).join(' '));
  if (index < 0) return { white: 0, draws: 0, black: 0, moves: [], topGames: [] };
  const san = index < 6 ? BROADCAST_MOVES[index] : index === 6 ? 'Ba4' : null;
  const opening = index >= 5 ? RUY_LOPEZ : undefined;
  return {
    white: 100,
    draws: 50,
    black: 50,
    opening,
    moves: san ? [{ san, white: 100, draws: 50, black: 50, averageRating: 2600, opening }] : [],
    topGames: [MASTER_GAME],
  };
}

function answerLichessLive(route, pathname) {
  if (pathname === '/api/stream/broadcast/round/Round001.pgn')
    return route.fulfill({ status: 200, headers: cors, contentType: 'application/x-chess-pgn', body: broadcastRoundPgn + '\n\n\n' });
  if (pathname === '/api/broadcast/-/-/Round001') return json(route, broadcastRound());
  // Round002: a match, one game, no standings.
  if (pathname === '/api/stream/broadcast/round/Round002.pgn')
    return route.fulfill({
      status: 200,
      headers: cors,
      contentType: 'application/x-chess-pgn',
      body: boardPgn('Match001', 1, 'Champion, One', 'Challenger, Two', ['d4', 'Nf6'], ['1:59:30', '1:59:00'], '*').replace(/Round001/g, 'Round002') + '\n\n\n',
    });
  if (pathname === '/api/broadcast/-/-/Round002')
    return json(route, { round: { id: 'Round002', name: 'Game 1' }, tour: { id: 'Tour0002', name: 'Demo Match' }, games: [] });
  if (pathname === '/api/stream/game/Blitz001') return ndjson(route, STREAM);
  // The shared status stream and the position poll: nothing new.
  if (pathname.startsWith('/api/stream/games/') || pathname === '/api/games/export/_ids') return ndjson(route, []);
  return null;
}

const isLocal = (url) => ['localhost', '127.0.0.1'].includes(new URL(url).hostname);

/**
 * Install on a Playwright browser context. Tests never touch the real network: every request to
 * another site gets an empty answer, except the Chess.com and Lichess calls answered here from fixtures.
 * (Playwright tries the most recently added route first, so the block-all goes in first.)
 */
export async function mockApi(context) {
  await context.route(
    (url) => !isLocal(url.href),
    // Empty rather than aborted, so third-party scripts (analytics) fail quietly instead of logging errors.
    (route) => route.fulfill({ status: 204, body: '' }),
  );
  await context.route('https://api.chess.com/**', answerChesscom);
  await context.route('https://lichess.org/**', answerLichess);
  // Plyback's own live lobby route would ask Lichess from the server: answer it here instead.
  await context.route('**/api/live', (route) => json(route, liveLobby));
  // Plyback's masters route asks Lichess's explorer with our token: answer it from the fixture.
  await context.route('**/api/explorer/masters?*', (route) => json(route, mastersAnswer(new URL(route.request().url()).searchParams.get('fen'))));
  // Standings come through Plyback's own route too (Lichess allows them from localhost only).
  await context.route('**/api/broadcast/players?*', (route) => {
    const tour = new URL(route.request().url()).searchParams.get('tour');
    return json(route, tour === 'Tour0001' ? standings : []);
  });
}
