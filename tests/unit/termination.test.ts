// How a game ended: the source's reason, the final position, the clock, and never a guess.
import { describe, expect, it } from 'vitest';
import { gameOutcome, lastClockOf, outcomeText, reasonFromSource, shortName } from '@/lib/chess/termination';
import { feedFromPgn, feedOutcome } from '@/lib/live/feed';
import { liveGameOutcome } from '@/lib/live/parse';
import type { LiveGame } from '@/lib/live/types';
import { gameTitle, resultLine } from '@/features/live/GameResult';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
/** Fool's mate: White to move and mated. */
const MATED_WHITE = 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3';
/** Black to move, no legal move, not in check. */
const STALEMATE = 'k7/2Q5/1K6/8/8/8/8/8 b - - 0 60';
const BARE_KINGS = '8/8/8/8/2k5/8/1K6/8 w - - 0 75';
const MIDDLEGAME = 'r1bq1rk1/pp2bppp/2n1pn2/3p4/2PP4/2N1PN2/PP3PPP/R2QKB1R w KQ - 0 9';

describe('the reason a source gives', () => {
  it('reads Lichess statuses', () => {
    expect(reasonFromSource('mate')).toBe('checkmate');
    expect(reasonFromSource('resign')).toBe('resignation');
    expect(reasonFromSource('outoftime')).toBe('time');
    expect(reasonFromSource('stalemate')).toBe('stalemate');
    // Lichess's "draw" is agreed or claimed: it doesn't say which.
    expect(reasonFromSource('draw')).toBeNull();
    // "timeout" is a player leaving the game, not a flag.
    expect(reasonFromSource('timeout')).toBeNull();
  });

  it('reads PGN Termination tags in their usual wordings', () => {
    expect(reasonFromSource('Time forfeit')).toBe('time');
    expect(reasonFromSource('Normal')).toBeNull();
    expect(reasonFromSource('Unterminated')).toBeNull();
    expect(reasonFromSource('insufficient')).toBe('insufficient');
    expect(reasonFromSource('Gukesh D won by resignation')).toBe('resignation');
    expect(reasonFromSource('Carlsen won by checkmate')).toBe('checkmate');
    expect(reasonFromSource('Game drawn by repetition')).toBe('repetition');
    expect(reasonFromSource('Game drawn by agreement')).toBe('agreement');
    expect(reasonFromSource('Game drawn by 50-move rule')).toBe('fifty');
    expect(reasonFromSource('Game drawn by timeout vs insufficient material')).toBe('insufficient');
    expect(reasonFromSource('Abandoned')).toBe('forfeit');
    expect(reasonFromSource(undefined)).toBeNull();
  });
});

describe('how a game ended', () => {
  it('is nothing while the game is on', () => {
    expect(gameOutcome({ result: null })).toBeNull();
    expect(gameOutcome({ result: '*' })).toBeNull();
  });

  it('takes the source’s reason when it fits the result', () => {
    expect(gameOutcome({ result: '1-0', source: 'resign' })).toEqual({ score: '1-0', winner: 'w', reason: 'resignation' });
    expect(gameOutcome({ result: '1/2-1/2', source: 'Game drawn by agreement' })).toEqual({ score: '½-½', winner: null, reason: 'agreement' });
    // A draw reason for a decisive result (and the reverse) is not believed.
    expect(gameOutcome({ result: '0-1', source: 'insufficient' })?.reason).toBeNull();
    expect(gameOutcome({ result: '½-½', source: 'resign' })?.reason).toBeNull();
  });

  it('sees checkmate, stalemate, bare kings, threefold repetition and the 50-move rule', () => {
    expect(gameOutcome({ result: '0-1', fens: [START, MATED_WHITE] })?.reason).toBe('checkmate');
    // A mate on the board that doesn't fit the result (the wrong side won) isn't claimed.
    expect(gameOutcome({ result: '1-0', fens: [MATED_WHITE] })?.reason).toBeNull();
    expect(gameOutcome({ result: '½-½', fens: [STALEMATE] })?.reason).toBe('stalemate');
    expect(gameOutcome({ result: '½-½', fens: [BARE_KINGS] })?.reason).toBe('insufficient');
    const a = 'r5k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 10 40';
    const b = 'r5k1/5ppp/8/8/8/8/5PPP/1R4K1 b - - 11 40';
    expect(gameOutcome({ result: '½-½', fens: [a, b, a.replace('10 40', '12 41'), b.replace('11 40', '13 41'), a.replace('10 40', '14 42')] })?.reason).toBe(
      'repetition',
    );
    expect(gameOutcome({ result: '½-½', fens: [a, b, a.replace('10 40', '12 41')] })?.reason).toBeNull();
    expect(gameOutcome({ result: '½-½', fens: ['r5k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 100 90'] })?.reason).toBe('fifty');
  });

  it('calls a loss on time only when the loser’s clock shows 0:00', () => {
    expect(gameOutcome({ result: '1-0', fens: [MIDDLEGAME], loserClock: 0 })?.reason).toBe('time');
    expect(gameOutcome({ result: '1-0', fens: [MIDDLEGAME], loserClock: 0.4 })?.reason).toBe('time');
    expect(gameOutcome({ result: '1-0', fens: [MIDDLEGAME], loserClock: 35 })?.reason).toBeNull();
  });

  it('never guesses: no resignation, no agreement', () => {
    expect(gameOutcome({ result: '1-0', fens: [MIDDLEGAME] })).toEqual({ score: '1-0', winner: 'w', reason: null });
    expect(gameOutcome({ result: '½-½', fens: [MIDDLEGAME], source: 'draw' })).toEqual({ score: '½-½', winner: null, reason: null });
  });

  it('finds the loser’s last clock among the movers’ clocks', () => {
    expect(lastClockOf([600, 590, 580, 0], 'b')).toBe(0);
    expect(lastClockOf([600, 590, 580, undefined], 'b')).toBe(590);
    expect(lastClockOf([600, 590, 580], 'w')).toBe(580);
    // Starting with Black to move: the first clock is Black's.
    expect(lastClockOf([500, 400], 'b', 1)).toBe(500);
  });
});

describe('the result in words', () => {
  const names = { w: 'Gukesh D', b: 'Sindarov, Javokhir' };

  it('names the winner by surname, or as shown', () => {
    expect(shortName('Sindarov, Javokhir')).toBe('Sindarov');
    expect(shortName('Gukesh D')).toBe('Gukesh D');
    expect(outcomeText({ score: '1-0', winner: 'w', reason: 'checkmate' }, names)).toEqual({ headline: 'Gukesh D won', reason: 'by checkmate', score: '1-0' });
    expect(outcomeText({ score: '0-1', winner: 'b', reason: null }, names)).toEqual({ headline: 'Sindarov won', reason: null, score: '0-1' });
  });

  it('puts it on one line, and in the tab title', () => {
    expect(resultLine({ score: '½-½', winner: null, reason: 'repetition' }, names)).toBe('Draw · by threefold repetition · ½-½');
    expect(resultLine({ score: '½-½', winner: null, reason: null }, names)).toBe('Draw · ½-½');
    expect(gameTitle(names, { score: '½-½', winner: null, reason: null })).toBe('Gukesh D vs Sindarov · Draw | Plyback');
    expect(gameTitle(names, null)).toBe('Gukesh D vs Sindarov · Live | Plyback');
  });
});

describe('games as Plyback follows them', () => {
  const pgn = (result: string, termination: string, moves: string) =>
    `[White "Gukesh D"]\n[Black "Sindarov, Javokhir"]\n[Result "${result}"]\n${termination ? `[Termination "${termination}"]\n` : ''}\n${moves} ${result}`;

  it('broadcasts: the Termination tag, else mate on the board, else the clock', () => {
    expect(feedOutcome(feedFromPgn(pgn('1/2-1/2', 'insufficient', '1. e4 e5')))?.reason).toBe('insufficient');
    expect(feedOutcome(feedFromPgn(pgn('0-1', '', '1. f3 e5 2. g4 Qh4#')))?.reason).toBe('checkmate');
    const flagged = '1. e4 { [%clk 0:00:30] } e5 { [%clk 0:00:20] } 2. Nf3 { [%clk 0:00:25] } Nc6 { [%clk 0:00:00] }';
    expect(feedOutcome(feedFromPgn(pgn('1-0', '', flagged)))?.reason).toBe('time');
    expect(feedOutcome(feedFromPgn(pgn('1-0', 'Normal', '1. e4 { [%clk 0:10:00] } e5 { [%clk 0:09:00] }')))).toEqual({
      score: '1-0',
      winner: 'w',
      reason: null,
    });
    expect(feedOutcome(feedFromPgn(pgn('*', '', '1. e4 e5')))).toBeNull();
  });

  it('lobby games: Lichess’s status', () => {
    const game = { fen: MIDDLEGAME, result: '0-1', termination: 'resign', white: { name: 'a', clock: 1000 }, black: { name: 'b', clock: 5000 } } as LiveGame;
    expect(liveGameOutcome(game)?.reason).toBe('resignation');
    expect(liveGameOutcome({ ...game, termination: undefined })?.reason).toBeNull();
    expect(liveGameOutcome({ ...game, termination: undefined, result: '1-0', black: { name: 'b', clock: 0 } })?.reason).toBe('time');
  });
});
