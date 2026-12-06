import { Chess } from 'chess.js';
import type { ParsedPgn, VerboseMove } from '@/types';
import { isChess960Game, replayChess960 } from './variant';

const RESULT_OR_NAG = /^(1-0|0-1|1\/2-1\/2|\*|\$\d+)$/;

/** The tag pairs at the top of a PGN. */
export function pgnHeaders(pgn: string): Record<string, string> {
  const head: Record<string, string> = {};
  for (const match of pgn.matchAll(/\[(\w+) "([^"]*)"\]/g)) head[match[1]] = match[2];
  return head;
}

/** The move texts and each one's clock, read from the PGN's text without playing the moves. */
function readMoves(pgn: string) {
  let body = pgn.replace(/^\[.*\]\s*$/gm, '');
  // Remove variations, innermost first.
  while (/\([^()]*\)/.test(body)) body = body.replace(/\([^()]*\)/g, ' ');
  const sans: string[] = [];
  const clocks: (number | undefined)[] = [];
  for (let token of body.match(/\{[^}]*\}|[^\s{}]+/g) ?? []) {
    if (token.startsWith('{')) {
      const clock = token.match(/%clk (\d+):(\d+):([\d.]+)/);
      if (clock && sans.length) clocks[sans.length - 1] = Number(clock[1]) * 3600 + Number(clock[2]) * 60 + Number(clock[3]);
      continue;
    }
    token = token.replace(/^\d+\.+/, '');
    if (!token || RESULT_OR_NAG.test(token)) continue;
    sans.push(token);
  }
  return { sans, clocks };
}

/**
 * How many positions the game has (its moves plus the start), counted from the text alone: far
 * quicker than parsePgn, and the same for any game whose moves all read correctly.
 */
export const positionCount = (pgn: string) => readMoves(pgn).sans.length + 1;

/**
 * Moves, positions and clock times, from the [FEN] start when the PGN has one. Chess960 /
 * Freestyle games are read with Chess960 rules (see ./variant). Stops at the first move that
 * can't be read, and says which (`error`).
 */
export function parsePgn(pgn: string): ParsedPgn {
  const head = pgnHeaders(pgn);
  const { sans, clocks } = readMoves(pgn);
  const start = head.FEN && head.SetUp !== '0' ? head.FEN : undefined;
  const chess960 = isChess960Game(head);
  let fens: string[];
  let moves: VerboseMove[];
  let failedAt: number | null = null;
  if (chess960) {
    ({ fens, moves, failedAt } = replayChess960(start ?? new Chess().fen(), sans));
  } else {
    const chess = new Chess();
    if (start && !chess.load(start)) failedAt = 0;
    fens = failedAt == null ? [chess.fen()] : [];
    moves = [];
    for (const san of failedAt == null ? sans : []) {
      const move = chess.move(san, { sloppy: true });
      if (!move) {
        failedAt = moves.length;
        break;
      }
      moves.push(move);
      fens.push(chess.fen());
    }
  }
  const error = failedAt != null && failedAt < sans.length ? { ply: failedAt, san: sans[failedAt] } : undefined;
  if (error && process.env.NODE_ENV === 'development')
    console.warn(`PGN: couldn't read move ${Math.floor(error.ply / 2) + 1}${error.ply % 2 ? '…' : '.'} ${error.san}`, {
      White: head.White,
      Black: head.Black,
      Variant: head.Variant,
      FEN: head.FEN,
    });
  const [base, increment] = (head.TimeControl ?? '').split('+');
  return {
    head,
    fens,
    moves,
    clocks: clocks.slice(0, moves.length),
    baseTime: Number(base) || null,
    increment: Number(increment) || 0,
    ...(chess960 ? { variant: 'chess960' as const } : {}),
    ...(error ? { error } : {}),
  };
}

/** Move texts only, without replaying them: much faster for indexing many games. */
export function pgnMoveTokens(pgn: string): string[] {
  const body = pgn.replace(/^\[.*\]\s*$/gm, '').replace(/\{[^}]*\}/g, ' ');
  return (body.match(/[^\s]+/g) ?? []).map((t) => t.replace(/^\d+\.+/, '')).filter((t) => t && !RESULT_OR_NAG.test(t));
}

/** A PGN with only what a replay needs, to keep share links short. */
export function compactPgn(pgn: string): string {
  const parsed = parsePgn(pgn);
  const keep = ['White', 'Black', 'WhiteElo', 'BlackElo', 'Result', 'Date', 'TimeControl', 'Termination', 'Variant', 'SetUp', 'FEN'];
  const head = keep
    .filter((k) => parsed.head[k])
    .map((k) => `[${k} "${parsed.head[k]}"]`)
    .join('\n');
  const body = parsed.moves.map((m, i) => (i % 2 ? '' : `${i / 2 + 1}.`) + m.san).join(' ');
  return `${head}\n\n${body} ${parsed.head.Result || '*'}`;
}
