// Answers Chess.com and Lichess requests from the fixtures, for browser tests.
import { readFileSync } from 'node:fs';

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
}
