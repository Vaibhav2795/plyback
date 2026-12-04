// Reads Lichess's live-game formats into LiveGame: TV lists and games exported by id (the same
// JSON), status events from the games stream, broadcast lists and broadcast rounds.
import { Chess } from 'chess.js';
import { asArray, asNumber, asObject, asString } from '@/lib/api/parse';
import { gameOutcome, type Outcome } from '@/lib/chess/termination';
import type { LiveChannel, LiveGame, LivePlayer } from './types';

const BASE = 'https://lichess.org';
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const FRACTIONS: Record<number, string> = { 0.25: '¼', 0.5: '½', 0.75: '¾' };

/** "3+0", "½+0", "1+1": base minutes and increment seconds. */
export function timeControlLabel(initial: number | undefined, increment: number | undefined): string {
  if (initial == null) return '';
  const minutes = initial / 60;
  const base = Number.isInteger(minutes) ? String(minutes) : (FRACTIONS[minutes] ?? minutes.toFixed(1));
  return `${base}+${increment ?? 0}`;
}

/** "1-0", "0-1", "½-½", or null while the game is on. */
export function resultOf(status: string | undefined, winner: string | undefined): string | null {
  if (!status || status === 'started' || status === 'created') return null;
  if (winner === 'white') return '1-0';
  if (winner === 'black') return '0-1';
  return '½-½';
}

/** The position and last move after the moves (SAN, space-separated), stopping at any it can't read. */
export function playMoves(moves: string): { fen: string; lastMove: string | null; ply: number } {
  const chess = new Chess();
  let lastMove: string | null = null;
  let ply = 0;
  for (const san of moves.split(/\s+/).filter(Boolean)) {
    const move = chess.move(san, { sloppy: true });
    if (!move) break;
    lastMove = `${move.from}${move.to}${move.promotion ?? ''}`;
    ply++;
  }
  return { fen: chess.fen(), lastMove, ply };
}

function player(data: unknown, clock: number | null): LivePlayer {
  const side = asObject(data);
  const user = asObject(side.user);
  const level = asNumber(side.aiLevel);
  return {
    name: asString(user.name) ?? asString(side.userId) ?? (level ? `Stockfish level ${level}` : 'Anonymous'),
    title: asString(user.title),
    rating: asNumber(side.rating),
    clock,
  };
}

/** The last clock reading (centiseconds) for each side, from the per-move list. */
function lastClocks(clocks: unknown[], initialMs: number | null): [number | null, number | null] {
  let white = initialMs;
  let black = initialMs;
  clocks.forEach((value, i) => {
    if (typeof value !== 'number') return;
    if (i % 2 === 0) white = value * 10;
    else black = value * 10;
  });
  return [white, black];
}

/**
 * A game from a TV list or an export by ids (JSON with `moves` and `clocks`). Null for
 * variants and games that never started.
 */
export function parseTvGame(data: unknown, channel?: LiveChannel): LiveGame | null {
  const game = asObject(data);
  const id = asString(game.id);
  const variant = asString(game.variant) ?? asString(asObject(game.variant).key);
  if (!id || variant !== 'standard' || game.initialFen) return null;
  const status = asString(game.statusName) ?? asString(game.status);
  if (status === 'aborted' || status === 'noStart') return null;
  const clock = asObject(game.clock);
  const initial = asNumber(clock.initial);
  const { fen, lastMove, ply } = playMoves(asString(game.moves) ?? '');
  const [whiteClock, blackClock] = lastClocks(asArray(game.clocks), initial != null ? initial * 1000 : null);
  const players = asObject(game.players);
  const result = resultOf(status, asString(game.winner));
  // Lichess starts the clocks once both sides have moved.
  const running = !result && ply >= 2 && whiteClock != null;
  return {
    id,
    kind: 'game',
    speed: asString(game.speed) ?? 'unknown',
    channels: channel ? [channel] : [],
    white: player(players.white, whiteClock),
    black: player(players.black, blackClock),
    fen,
    lastMove,
    ply,
    clockAt: running ? (asNumber(game.lastMoveAt) ?? null) : null,
    timeControl: timeControlLabel(initial, asNumber(clock.increment)),
    result,
    ...(result && status ? { termination: status } : {}),
    url: `${BASE}/${id}`,
  };
}

/** A start/finish event from /api/stream/games/{streamId}: the game and its result (null: still on). */
export function parseStatusEvent(data: unknown): { id: string; result: string | null; termination?: string } | null {
  const event = asObject(data);
  const id = asString(event.id);
  if (!id) return null;
  const status = asString(event.statusName) ?? asString(event.status);
  const result = resultOf(status, asString(event.winner));
  return { id, result, ...(result && status ? { termination: status } : {}) };
}

/** An ongoing broadcast round, as listed by /api/broadcast. */
export interface OngoingRound {
  id: string;
  name: string;
  url: string;
  tour: string;
  tourUrl: string;
  tier: number;
  /** The broadcast's FIDE time control: standard, rapid or blitz. */
  speed: string;
}

/** Half-moves played before a position, from its move number and side to move. */
export function plyOfFen(fen: string): number {
  const [, turn, , , , move] = fen.split(' ');
  return Math.max(0, (Number(move) - 1) * 2 + (turn === 'b' ? 1 : 0)) || 0;
}

/** Boards of a round from /api/broadcast/-/-/{roundId}. Clocks are centiseconds; thinkTime is seconds. */
export function parseRoundGames(data: unknown, round: OngoingRound, now: number): LiveGame[] {
  const games: LiveGame[] = [];
  for (const value of asArray(asObject(data).games)) {
    const board = asObject(value);
    const id = asString(board.id);
    const [white, black] = asArray(board.players).map(asObject);
    if (!id || !white || !black) continue;
    const fen = asString(board.fen) ?? START;
    const status = asString(board.status) ?? '*';
    const result = status === '*' ? null : status.replace('1/2-1/2', '½-½');
    const ms = (side: Record<string, unknown>) => {
      const clock = asNumber(side.clock);
      return clock != null ? clock * 10 : null;
    };
    const thinkTime = asNumber(board.thinkTime);
    const ply = plyOfFen(fen);
    games.push({
      id,
      kind: 'broadcast',
      speed: round.speed,
      channels: [],
      white: { name: asString(white.name) ?? 'White', title: asString(white.title), rating: asNumber(white.rating), clock: ms(white) },
      black: { name: asString(black.name) ?? 'Black', title: asString(black.title), rating: asNumber(black.rating), clock: ms(black) },
      fen,
      lastMove: asString(board.lastMove) ?? null,
      ply,
      clockAt: !result && thinkTime != null && ply >= 2 ? now - thinkTime * 1000 : null,
      timeControl: round.speed[0].toUpperCase() + round.speed.slice(1),
      result,
      url: `${round.url}/${id}`,
      round: round.id,
    });
  }
  return games;
}

/** Highest average rating first. */
export const byRating = (a: LiveGame, b: LiveGame) => (b.white.rating ?? 0) + (b.black.rating ?? 0) - ((a.white.rating ?? 0) + (a.black.rating ?? 0));

/** Merges lists, one entry per game id, keeping every channel that lists it. */
export function mergeGames(lists: LiveGame[][]): LiveGame[] {
  const byId = new Map<string, LiveGame>();
  for (const game of lists.flat()) {
    const known = byId.get(game.id);
    if (!known) byId.set(game.id, game);
    else
      byId.set(game.id, {
        ...(game.ply > known.ply ? game : known),
        channels: [...new Set([...known.channels, ...game.channels])],
      });
  }
  return [...byId.values()];
}

/** How a lobby game ended, from its source's status and final position. Null while it's on. */
export function liveGameOutcome(game: LiveGame): Outcome | null {
  const loser = game.result === '1-0' ? game.black : game.result === '0-1' ? game.white : null;
  return gameOutcome({ result: game.result, source: game.termination, fens: [game.fen], loserClock: loser?.clock != null ? loser.clock / 1000 : null });
}
