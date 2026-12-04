// One live game as the viewer follows it: every position and move so far, clocks and result.
// Built from /api/stream/game/{id} lines (Lichess games) or a broadcast board's PGN.
import { Chess } from 'chess.js';
import { asNumber, asObject, asString } from '@/lib/api/parse';
import { positionKey } from '@/lib/chess/fen';
import { parsePgn } from '@/lib/chess/pgn';
import { gameOutcome, lastClockOf, type Outcome } from '@/lib/chess/termination';
import type { Side, VerboseMove } from '@/types';
import { plyOfFen, resultOf, timeControlLabel } from './parse';

export { plyOfFen };
import type { LivePlayer } from './types';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export interface Feed {
  /** "Rated blitz", or the broadcast and round. */
  title: string;
  speed: string;
  timeControl: string;
  white: LivePlayer;
  black: LivePlayer;
  /** Position before each move, plus the current one. */
  fens: string[];
  moves: VerboseMove[];
  /** When the clocks were read; the side to move's clock runs from here. Null: not running. */
  clockAt: number | null;
  result: string | null;
  /** The game's own page, when the source names it (a broadcast PGN's GameURL). */
  url?: string;
  /** Broadcasts: the mover's clock after each move (seconds), from [%clk]. */
  clocks?: (number | undefined)[];
  /** Broadcasts: the PGN's tags (TimeControl, FIDE ids, Opening…). */
  tags?: Record<string, string>;
  /** Chess960 / Freestyle: read with 960 rules, no opening theory. */
  variant?: 'chess960';
  /** Why it ended, as the source says: Lichess's status (mate, resign…) or the PGN's [Termination]. */
  termination?: string;
  /** Broadcasts: the first move the PGN had that couldn't be read (0 is White's first move). */
  parseError?: { ply: number; san: string };
}

export const emptyFeed = (): Feed => ({
  title: '',
  speed: '',
  timeControl: '',
  white: { name: 'White', clock: null },
  black: { name: 'Black', clock: null },
  fens: [],
  moves: [],
  clockAt: null,
  result: null,
});

function player(data: unknown, clock: number | null): LivePlayer {
  const side = asObject(data);
  const user = asObject(side.user);
  const level = asNumber(side.aiLevel);
  return {
    name: asString(user.name) ?? (level ? `Stockfish level ${level}` : 'Anonymous'),
    title: asString(user.title),
    rating: asNumber(side.rating),
    clock,
  };
}

const SPEED_NAMES: Record<string, string> = { ultraBullet: 'UltraBullet', bullet: 'bullet', blitz: 'blitz', rapid: 'rapid', classical: 'classical' };

/**
 * Applies one line of /api/stream/game/{id}: the game's description (first and last), or a
 * position {fen, lm, wc, bc} with clocks in seconds. `now` is when the line arrived.
 */
export function applyStreamLine(feed: Feed, data: unknown, now: number): Feed {
  const line = asObject(data);
  if (line.players) {
    const players = asObject(line.players);
    const speed = asString(line.speed) ?? '';
    const status = asString(line.status) ?? asString(asObject(line.status).name);
    const result = resultOf(status, asString(line.winner));
    const clock = asObject(line.clock);
    return {
      ...feed,
      title: `${line.rated ? 'Rated' : 'Casual'} ${SPEED_NAMES[speed] ?? speed}`.trim(),
      speed,
      timeControl: timeControlLabel(asNumber(clock.initial), asNumber(clock.increment)) || feed.timeControl,
      white: { ...player(players.white, null), clock: feed.white.clock },
      black: { ...player(players.black, null), clock: feed.black.clock },
      result,
      termination: result ? status : undefined,
      clockAt: result ? null : feed.clockAt,
    };
  }
  const fen = asString(line.fen);
  if (!fen) return feed;
  const lm = asString(line.lm);
  let { fens, moves } = feed;
  if (!lm || !fens.length) {
    // The opening position (or, if Lichess starts mid-game, wherever it starts).
    fens = [fen];
    moves = [];
  } else {
    const chess = new Chess(fens[fens.length - 1]);
    const move = chess.move({ from: lm.slice(0, 2), to: lm.slice(2, 4), promotion: lm[4] as 'q' | undefined });
    if (move) {
      fens = [...fens, fen];
      moves = [...moves, move as VerboseMove];
    } else {
      // Out of step: carry on from the position Lichess sent.
      fens = [fen];
      moves = [];
    }
  }
  const wc = asNumber(line.wc);
  const bc = asNumber(line.bc);
  return {
    ...feed,
    fens,
    moves,
    white: { ...feed.white, clock: wc != null ? wc * 1000 : feed.white.clock },
    black: { ...feed.black, clock: bc != null ? bc * 1000 : feed.black.clock },
    // Lichess starts the clocks once both sides have moved.
    clockAt: !feed.result && moves.length >= 2 ? now : null,
  };
}

export const START_FEN = START;

/** Every position and move from the start, for the moves (SAN, space-separated) of an export. */
export function historyFromMoves(moves: string): { fens: string[]; moves: VerboseMove[] } {
  const chess = new Chess();
  const out = { fens: [chess.fen()], moves: [] as VerboseMove[] };
  for (const san of moves.split(/\s+/).filter(Boolean)) {
    const move = chess.move(san, { sloppy: true });
    if (!move) break;
    out.moves.push(move as VerboseMove);
    out.fens.push(chess.fen());
  }
  return out;
}

/**
 * A feed that started mid-game, with the earlier moves put in front: joined where the history
 * reaches the feed's first position. Unchanged when they don't meet.
 */
export function withHistory(feed: Feed, history: { fens: string[]; moves: VerboseMove[] }): Feed {
  if (!feed.fens.length || feed.fens[0] === START) return feed;
  // The same position at the same move number (a repetition earlier in the game won't match).
  const first = positionKey(feed.fens[0]);
  const ply = plyOfFen(feed.fens[0]);
  const at = history.fens.findIndex((fen) => positionKey(fen) === first && plyOfFen(fen) === ply);
  if (at < 0) return feed;
  return { ...feed, fens: [...history.fens.slice(0, at), ...feed.fens], moves: [...history.moves.slice(0, at), ...feed.moves] };
}

/** A broadcast board from its PGN (with [%clk] comments). Its clocks don't run between polls. */
export function feedFromPgn(pgn: string): Feed {
  const game = parsePgn(pgn);
  const head = game.head;
  let white: number | null = null;
  let black: number | null = null;
  game.clocks.forEach((seconds, i) => {
    if (seconds == null) return;
    if (i % 2 === 0) white = seconds * 1000;
    else black = seconds * 1000;
  });
  const rating = (value: string | undefined) => (value && /^\d+$/.test(value) ? Number(value) : undefined);
  const result = head.Result && head.Result !== '*' ? head.Result.replace('1/2-1/2', '½-½') : null;
  const event = head.BroadcastName || head.Event || 'Broadcast';
  return {
    title: head.Round ? `${event} · Round ${head.Round.split('.')[0]}` : event,
    speed: '',
    timeControl: '',
    white: { name: head.White || 'White', title: head.WhiteTitle || undefined, rating: rating(head.WhiteElo), clock: white },
    black: { name: head.Black || 'Black', title: head.BlackTitle || undefined, rating: rating(head.BlackElo), clock: black },
    fens: game.fens.length ? game.fens : [START],
    moves: game.moves,
    clockAt: null,
    result,
    url: /^https:\/\/lichess\.org\//.test(head.GameURL ?? '') ? head.GameURL : undefined,
    clocks: game.clocks,
    tags: head,
    ...(result && head.Termination ? { termination: head.Termination } : {}),
    ...(game.variant ? { variant: game.variant } : {}),
    ...(game.error ? { parseError: game.error } : {}),
  };
}

/** How a followed game ended (who won, and why when known), or null while it's on. */
export function feedOutcome(feed: Feed): Outcome | null {
  const loser: Side | null = feed.result === '1-0' ? 'b' : feed.result === '0-1' ? 'w' : null;
  const firstPly = feed.fens.length ? plyOfFen(feed.fens[0]) : 0;
  // Broadcasts: the [%clk] after the loser's last move; Lichess games: the clock it ended on.
  const loserClock = !loser
    ? null
    : feed.clocks
      ? lastClockOf(feed.clocks, loser, firstPly)
      : (loser === 'w' ? feed.white : feed.black).clock != null
        ? ((loser === 'w' ? feed.white : feed.black).clock as number) / 1000
        : null;
  // A PGN read only partly: its last position isn't the final one.
  return gameOutcome({ result: feed.result, source: feed.termination, fens: feed.parseError ? [] : feed.fens, loserClock });
}

/** The game so far as PGN, for "Review this game". */
export function feedPgn(feed: Feed): string {
  const tag = (name: string, value: string) => `[${name} "${value.replace(/"/g, "'")}"]`;
  const head = [
    tag('Event', feed.title || 'Live game'),
    tag('Site', 'lichess.org'),
    tag('White', feed.white.name),
    tag('Black', feed.black.name),
    tag('Result', (feed.result ?? '*').replace('½-½', '1/2-1/2')),
    ...(feed.white.rating ? [tag('WhiteElo', String(feed.white.rating))] : []),
    ...(feed.black.rating ? [tag('BlackElo', String(feed.black.rating))] : []),
    // A game from another start (Chess960, or set up) keeps it, so the review replays it.
    ...(feed.variant ? [tag('Variant', 'Chess960')] : []),
    ...(feed.fens[0] && feed.fens[0] !== START ? [tag('SetUp', '1'), tag('FEN', feed.fens[0])] : []),
  ];
  const body = feed.moves.map((move, i) => (i % 2 === 0 ? `${i / 2 + 1}. ${move.san}` : move.san)).join(' ');
  return `${head.join('\n')}\n\n${body} ${(feed.result ?? '*').replace('½-½', '1/2-1/2')}`;
}
