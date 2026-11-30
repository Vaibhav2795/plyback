// Builds synthetic Chess.com and Lichess API responses for tests. No real players' data.
// Run with: node tests/fixtures/generate.mjs
import { writeFileSync } from 'node:fs';
import { Chess } from 'chess.js';

let seed = 7;
const random = () => ((seed = (seed * 48271) % 2147483647) - 1) / 2147483646;
const pick = (list) => list[Math.floor(random() * list.length)];

const OPENINGS = [
  { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5'], name: 'Italian-Game', label: 'Italian Game', path: '...3.Bc4-Bc5' },
  { moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4'], name: 'Sicilian-Defense', label: 'Sicilian Defense', path: '...3.d4-cxd4' },
  { moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6'], name: 'Queens-Gambit-Declined', label: "Queen's Gambit Declined", path: '...3.Nc3-Nf6' },
  { moves: ['e4', 'e6', 'd4', 'd5', 'Nc3'], name: 'French-Defense', label: 'French Defense', path: '...3.Nc3' },
];
const OPPONENTS = ['rival_one', 'rival_two', 'night_owl', 'pawnstorm', 'quietmove', 'rook_lift'];

/** A legal game that prefers captures and checks, so results look like real play. */
function playGame(index) {
  const opening = OPENINGS[index % OPENINGS.length];
  const chess = new Chess();
  opening.moves.forEach((m) => chess.move(m));
  const length = 24 + Math.floor(random() * 30);
  while (chess.history().length < length && !chess.game_over()) {
    const moves = chess.moves({ verbose: true });
    const mate = moves.find((m) => m.san.includes('#'));
    const sharp = moves.filter((m) => m.captured || m.san.includes('+'));
    chess.move(mate ?? (sharp.length && random() < 0.55 ? pick(sharp) : pick(moves)));
  }
  return { opening, sans: chess.history(), mated: chess.in_checkmate(), turn: chess.turn() };
}

const clock = (s) => `0:${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function makeGame(index, user, endTime, id) {
  const { opening, sans, mated, turn } = playGame(index);
  const userIsWhite = index % 2 === 0;
  const opponent = OPPONENTS[index % OPPONENTS.length];
  const [white, black] = userIsWhite ? [user, opponent] : [opponent, user];
  const outcome = mated ? (turn === 'w' ? 'black' : 'white') : pick(['white', 'black', 'white', 'black', 'draw']);
  const loss = mated ? 'checkmated' : pick(['resigned', 'timeout', 'resigned']);
  const draw = pick(['agreed', 'repetition']);
  const result = (side) => (outcome === 'draw' ? draw : outcome === side ? 'win' : loss);
  const speeds = ['blitz', 'rapid', 'bullet', 'blitz', 'rapid', 'daily'];
  const timeClass = speeds[index % speeds.length];
  const base = { blitz: 180, rapid: 600, bullet: 60, daily: 86400 }[timeClass];
  const left = { w: base, b: base };
  const eco = `https://www.chess.com/openings/${opening.name}${opening.path}`;
  const body = sans
    .map((san, i) => {
      const side = i % 2 ? 'b' : 'w';
      left[side] = Math.max(2, left[side] - (base / 90) * (0.3 + random() * 1.6));
      const number = i % 2 ? `${(i + 1) / 2}...` : `${i / 2 + 1}.`;
      return `${number} ${san} {[%clk ${clock(left[side])}]}`;
    })
    .join(' ');
  const score = outcome === 'white' ? '1-0' : outcome === 'black' ? '0-1' : '1/2-1/2';
  const pgn = `[Event "Live Chess"]\n[Site "Chess.com"]\n[White "${white}"]\n[Black "${black}"]\n[Result "${score}"]\n[ECOUrl "${eco}"]\n[TimeControl "${base}"]\n\n${body} ${score}`;
  const side = (name, colour) => ({ username: name, rating: name === user ? 1500 + ((index * 13) % 80) : 1420 + ((index * 37) % 220), result: result(colour) });
  return {
    url: `https://www.chess.com/game/live/${id}`,
    pgn,
    time_class: timeClass,
    rules: 'chess',
    rated: true,
    end_time: endTime,
    eco,
    accuracies: index % 3 ? { white: 70 + (index % 20), black: 65 + (index % 25) } : undefined,
    white: side(white, 'white'),
    black: side(black, 'black'),
  };
}

const NOW = Date.UTC(2026, 10, 29, 12) / 1000;
const DAY = 86400;
/** 52 games over the last two months, newest first in time, oldest first in the archive. */
function history(user, count, idBase) {
  return Array.from({ length: count }, (_, i) => makeGame(i, user, NOW - Math.floor(i * 1.15 * DAY) - (i % 7) * 3600 - 600, idBase + i)).reverse();
}
const byMonth = (games) => {
  const months = {};
  for (const g of games) {
    const d = new Date(g.end_time * 1000);
    const key = `${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    (months[key] ||= []).push(g);
  }
  return months;
};

const players = {};
for (const [name, count, idBase, title] of [
  ['demo_player', 52, 1000, undefined],
  ['demo_champion', 30, 2000, 'GM'],
  ['demo_rival', 12, 3000, 'IM'],
]) {
  players[name] = {
    profile: {
      username: name,
      name: name.replace('demo_', 'Demo '),
      title,
      joined: 1600000000,
      status: 'premium',
      url: `https://www.chess.com/member/${name}`,
    },
    stats: {
      chess_rapid: { last: { rating: 1550 }, best: { rating: 1620 } },
      chess_blitz: { last: { rating: 1500 }, best: { rating: 1580 } },
      chess_bullet: { last: { rating: 1410 } },
    },
    months: byMonth(history(name, count, idBase)),
  };
}
const leaders = Array.from({ length: 30 }, (_, i) => {
  const username = i === 0 ? 'demo_champion' : i === 1 ? 'demo_rival' : `leader_${i + 1}`;
  return { rank: i + 1, username, name: i % 3 ? `Leader Number ${i + 1}` : undefined, title: i < 10 ? 'GM' : undefined, score: 3300 - i * 11 };
});

writeFileSync(
  new URL('chesscom.json', import.meta.url),
  JSON.stringify({ players, leaderboards: { live_blitz: leaders, live_bullet: leaders.slice(0, 8), daily: leaders.slice(0, 3) } }),
);

const lichessGames = history('demo_lichess', 14, 0)
  .reverse()
  .map((g, i) => ({
    id: `demo${String(i).padStart(4, '0')}`,
    rated: true,
    variant: 'standard',
    speed: g.time_class === 'daily' ? 'correspondence' : g.time_class,
    createdAt: (g.end_time - 300) * 1000,
    lastMoveAt: g.end_time * 1000,
    status: g.white.result === 'win' || g.black.result === 'win' ? 'resign' : 'draw',
    winner: g.white.result === 'win' ? 'white' : g.black.result === 'win' ? 'black' : undefined,
    players: {
      white: { user: { name: g.white.username }, rating: g.white.rating, analysis: g.accuracies && { accuracy: g.accuracies.white } },
      black: { user: { name: g.black.username }, rating: g.black.rating },
    },
    opening: { name: `${OPENINGS[i % OPENINGS.length].label}: Main Line`, ply: 6 },
    pgn: g.pgn.replace(/\[Site[^\]]*\]\n|\[ECOUrl[^\]]*\]\n/g, ''),
  }));
writeFileSync(
  new URL('lichess.json', import.meta.url),
  JSON.stringify({
    user: {
      username: 'demo_lichess',
      createdAt: 1600000000000,
      seenAt: NOW * 1000,
      count: { all: 14 },
      perfs: { blitz: { games: 5, rating: 1720 }, rapid: { games: 4, rating: 1650 } },
    },
    games: lichessGames,
  }),
);
console.log('fixtures written');
