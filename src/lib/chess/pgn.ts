import { Chess } from 'chess.js';
import type { ParsedPgn, VerboseMove } from '@/types';

const RESULT_OR_NAG = /^(1-0|0-1|1\/2-1\/2|\*|\$\d+)$/;

/** The tag pairs at the top of a PGN. */
export function pgnHeaders(pgn: string): Record<string, string> {
  const head: Record<string, string> = {};
  for (const match of pgn.matchAll(/\[(\w+) "([^"]*)"\]/g)) head[match[1]] = match[2];
  return head;
}

/** Moves, positions and clock times. Stops at the first move that is not legal. */
export function parsePgn(pgn: string): ParsedPgn {
  const head = pgnHeaders(pgn);
  let body = pgn.replace(/^\[.*\]\s*$/gm, '');
  // Remove variations, innermost first.
  while (/\([^()]*\)/.test(body)) body = body.replace(/\([^()]*\)/g, ' ');
  const chess = new Chess();
  const fens = [chess.fen()];
  const moves: VerboseMove[] = [];
  const clocks: (number | undefined)[] = [];
  for (let token of body.match(/\{[^}]*\}|[^\s{}]+/g) ?? []) {
    if (token.startsWith('{')) {
      const clock = token.match(/%clk (\d+):(\d+):([\d.]+)/);
      if (clock && moves.length) clocks[moves.length - 1] = Number(clock[1]) * 3600 + Number(clock[2]) * 60 + Number(clock[3]);
      continue;
    }
    token = token.replace(/^\d+\.+/, '');
    if (!token || RESULT_OR_NAG.test(token)) continue;
    const move = chess.move(token, { sloppy: true });
    if (!move) break;
    moves.push(move);
    fens.push(chess.fen());
  }
  const [base, increment] = (head.TimeControl ?? '').split('+');
  return { head, fens, moves, clocks, baseTime: Number(base) || null, increment: Number(increment) || 0 };
}

/** Move texts only, without replaying them: much faster for indexing many games. */
export function pgnMoveTokens(pgn: string): string[] {
  const body = pgn.replace(/^\[.*\]\s*$/gm, '').replace(/\{[^}]*\}/g, ' ');
  return (body.match(/[^\s]+/g) ?? []).map((t) => t.replace(/^\d+\.+/, '')).filter((t) => t && !RESULT_OR_NAG.test(t));
}

/** A PGN with only what a replay needs, to keep share links short. */
export function compactPgn(pgn: string): string {
  const parsed = parsePgn(pgn);
  const keep = ['White', 'Black', 'WhiteElo', 'BlackElo', 'Result', 'Date', 'TimeControl', 'Termination'];
  const head = keep
    .filter((k) => parsed.head[k])
    .map((k) => `[${k} "${parsed.head[k]}"]`)
    .join('\n');
  const body = parsed.moves.map((m, i) => (i % 2 ? '' : `${i / 2 + 1}.`) + m.san).join(' ');
  return `${head}\n\n${body} ${parsed.head.Result || '*'}`;
}
