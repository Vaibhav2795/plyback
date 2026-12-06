import { describe, expect, it } from 'vitest';
import { detectTactics } from '@/lib/analysis/tactics';
import { bookPlies, namedPlies, openingName } from '@/lib/chess/book';
import { formatClock, timeSpent } from '@/lib/chess/clock';
import { gameFromPgn, importPgn } from '@/lib/chess/importPgn';
import { compactPgn, parsePgn, pgnMoveTokens, positionCount } from '@/lib/chess/pgn';
import { describeTimeControl, timeClassFromHeaders, timeControlLabel } from '@/lib/chess/timeControl';

const eco = (slug: string) => ({ eco: `https://www.chess.com/openings/${slug}`, pgn: '' });

describe('book plies from ECOUrl', () => {
  it.each([
    ['Italian-Game-3...Bc5', 6],
    ['Sicilian-Defense-2.Nf3-d6-3.d4', 5],
    ['Ruy-Lopez-Opening...3.Bb5-a6', 5],
    ['Sicilian-Defense', 0],
  ])('%s names %i half-moves', (slug, plies) => expect(namedPlies(eco(slug))).toBe(plies));

  it('defaults to 6 and stays within 2–24', () => {
    expect(bookPlies(eco('Sicilian-Defense'))).toBe(6);
    expect(bookPlies(eco('Line-30.Kf1'))).toBe(24);
    expect(bookPlies(eco('Line-1.e4'))).toBe(2);
  });
  it('prefers the depth Lichess reports', () => expect(bookPlies({ bookPly: 9, pgn: '' })).toBe(9));
  it('reads the opening family, also from the PGN header', () => {
    expect(openingName(eco('Queens-Gambit-Declined-3.Nc3'))).toBe('Queens Gambit');
    expect(openingName({ pgn: '[ECOUrl "https://www.chess.com/openings/French-Defense-3.Nc3"]' })).toBe('French Defense');
    expect(openingName({ pgn: '' })).toBe('Unknown opening');
  });
});

describe('time controls and clocks', () => {
  it('labels speeds', () => expect(timeControlLabel('blitz')).toBe('Blitz'));
  it('describes the PGN header', () => {
    expect(describeTimeControl('600', 'rapid')).toBe('10 min');
    expect(describeTimeControl('180+2', 'blitz')).toBe('3 min + 2 s');
    expect(describeTimeControl('30', 'bullet')).toBe('30 s');
    expect(describeTimeControl('1/259200', 'daily')).toBe('1 day per move');
  });
  it('classifies speed from estimated length', () => {
    expect(timeClassFromHeaders({ TimeControl: '60' })).toBe('bullet');
    expect(timeClassFromHeaders({ TimeControl: '180+2' })).toBe('blitz');
    expect(timeClassFromHeaders({ TimeControl: '900' })).toBe('rapid');
    expect(timeClassFromHeaders({ TimeControl: '1800' })).toBe('classical');
    expect(timeClassFromHeaders({ Event: 'Daily match' })).toBe('daily');
  });
  it('formats clocks', () => {
    expect(formatClock(null)).toBe('');
    expect(formatClock(65)).toBe('1:05');
    expect(formatClock(3723)).toBe('1:02:03');
    expect(formatClock(9.5)).toBe('0:09.5');
    expect(formatClock(19)).toBe('0:19.0');
  });
  it('works out the time spent, including increment', () => {
    const game = { baseTime: 180, increment: 2, clocks: [175, 178, 170] };
    expect(timeSpent(game, 0)).toBe(5);
    expect(timeSpent(game, 2)).toBe(7);
    expect(timeSpent(game, 3)).toBeNull();
  });
});

describe('PGN parsing', () => {
  const pgn = '[White "A"]\n[Black "B"]\n[TimeControl "180+1"]\n\n1. e4 {[%clk 0:03:00]} 1... e5 {[%clk 0:02:58.4]} (1... c5) 2. Nf3 $1 *';
  it('reads headers, moves, clocks and positions', () => {
    const parsed = parsePgn(pgn);
    expect(parsed.head.White).toBe('A');
    expect(parsed.moves.map((m) => m.san)).toEqual(['e4', 'e5', 'Nf3']);
    expect(parsed.clocks).toEqual([180, 178.4]);
    expect(parsed.fens).toHaveLength(4);
    expect([parsed.baseTime, parsed.increment]).toEqual([180, 1]);
  });
  it('stops at an illegal move', () => expect(parsePgn('1. e4 e5 2. Ke3 Nf6 *').moves).toHaveLength(2));
  it('counts positions from the text, as many as parsing finds', () => {
    expect(positionCount(pgn)).toBe(parsePgn(pgn).fens.length);
    expect(positionCount('1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 1-0')).toBe(7);
  });
  it('lists move tokens and compacts for links', () => {
    expect(pgnMoveTokens('1. d4 d5 *')).toEqual(['d4', 'd5']);
    expect(compactPgn(pgn)).not.toContain('clk');
  });
});

describe('pasted games', () => {
  it('derives results and speed from headers', () => {
    const game = gameFromPgn('[Result "0-1"]\n[Termination "B won on time"]\n[TimeControl "60"]\n\n1. e4 *');
    expect(game.black.result).toBe('win');
    expect(game.white.result).toBe('timeout');
    expect(game.time_class).toBe('bullet');
    expect(game.url).toMatch(/^pgn:/);
  });
  it('rejects text without moves and records checkmate', () => {
    expect(() => importPgn('hello')).toThrow(/valid PGN/);
    expect(importPgn('[Result "1-0"]\n1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0').black.result).toBe('checkmated');
  });
});

describe('tactic names', () => {
  const ids = (fen: string, move: string) => detectTactics(fen, move).map((t) => t.id);
  it.each([
    ['fork', 'r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1', 'd5c7'],
    ['pin', '4k3/8/2n5/8/8/8/8/4KB2 w - - 0 1', 'f1b5'],
    ['skewer', '4q3/8/8/4k3/8/8/8/R5K1 w - - 0 1', 'a1e1'],
    ['discovered', '3q2k1/8/8/8/3B4/8/8/3RR1K1 w - - 0 1', 'd4b2'],
    ['backrank', '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', 'a1a8'],
    ['smothered', '6rk/6pp/8/6N1/8/8/8/6K1 w - - 0 1', 'g5f7'],
  ])('names a %s', (id, fen, move) => expect(ids(fen, move)).toContain(id));
  it('does not call a losing square a fork', () => expect(ids('r1q1k3/8/8/3N4/8/8/8/4K3 w - - 0 1', 'd5c7')).not.toContain('fork'));
});
