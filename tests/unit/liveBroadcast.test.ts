// The broadcast game page: time per move, opening theory against the masters database, the
// masters route's FEN check, the round stream, accuracy so far and the lobby's opening tab.
import { describe, expect, it } from 'vitest';
import { accuracySoFar, runningSide } from '@/features/live/broadcast/useBroadcastGame';
import { boardIdOf, boardNumberOf, pairingPgns, parseStandings, parseThinkTimes, splitPgns } from '@/features/live/broadcast/roundStore';
import { gameTitle, notStartedLabel } from '@/features/live/GameResult';
import { defaultTab } from '@/features/live/LiveLobby';
import type { MasterGame, MasterPosition } from '@/lib/api/explorer';
import { feedFromPgn, historyFromMoves } from '@/lib/live/feed';
import { normaliseFen } from '@/lib/live/mastersServer';
import { mastersKey, theoryLine } from '@/lib/live/theory';
import { formatSpent, moveTimes, thinkKey, readTimeControl, runningClock, startingClock } from '@/lib/live/timing';
import type { LiveLobby } from '@/lib/live/types';
import type { ReviewedMove } from '@/types';

describe('time per move', () => {
  it('reads broadcast time controls in seconds, minutes and FIDE wording', () => {
    expect(readTimeControl('5400+30')).toEqual({ base: 5400, increment: 30, period: null });
    // "90+30" with a first clock of 1:30:30 can only be minutes.
    expect(readTimeControl('90+30', 5430)).toEqual({ base: 5400, increment: 30, period: null });
    expect(readTimeControl('90 min/40 moves + 30 min, 30 sec/move from move 1')).toMatchObject({ base: 5400, increment: 30, period: 40 });
    expect(readTimeControl(undefined)).toEqual({ base: null, increment: 0, period: null });
    // An event's details, when a PGN has no TimeControl tag (London Chess Classic, Shymkent Open).
    expect(readTimeControl('40 moves in 90 min f.b. 30 minutes with 30 seconds added per move')).toEqual({ base: 5400, increment: 30, period: 40 });
    expect(readTimeControl('60 min + 30 sec / move')).toEqual({ base: 3600, increment: 30, period: null });
    expect(readTimeControl("90' + 30''")).toEqual({ base: 5400, increment: 30, period: null });
    expect(readTimeControl("120'/40m + 30'/end, 30/move from move 41")).toMatchObject({ base: 7200, increment: 30, period: 40 });
  });

  it('works out time spent, long thinks and time trouble', () => {
    const control = { base: 5400, increment: 30, period: 40 };
    // White: 1:30:00 → 1:29:40 → 1:16:30 (12m40s on move 2 with the increment back).
    const times = moveTimes([5400, 5390, 5380, 240], control, false);
    // The first move is timed from the starting clock, with its increment.
    expect(times[0]).toMatchObject({ left: 5400, spent: 30, longThink: false });
    expect(times[2].spent).toBe(5400 - 5380 + 30);
    expect(times[3]).toMatchObject({ spent: 5390 - 240 + 30, longThink: true, trouble: true });
    // Move 40 reaches the time control (time is added), so it isn't trouble; after it, sudden death is.
    const late = moveTimes(
      Array.from({ length: 82 }, () => 200),
      control,
      false,
    );
    expect(late[76].trouble).toBe(true);
    expect(late[78].trouble).toBe(false);
    expect(late[80].trouble).toBe(true);
    // A finished game's last moves have nothing left to play.
    expect(moveTimes([200, 200], { base: 300, increment: 0, period: null }, true)[1].trouble).toBe(false);
  });

  it('times each side’s first move from the starting clock, increment included', () => {
    const control = { base: 5400, increment: 30, period: 40 };
    // 1.d4 at 1:29:50 and 1...d6 at 1:28:00 from 1:30:00.
    expect(moveTimes([5390, 5280], control, false).map((t) => t.spent)).toEqual([40, 150]);
    // A board that gave the increment before move 1 too: 1.d4 at 1:30:56, 1...Nf6 at 1:30:56,
    // so the clocks started at 1:30:30 (a broadcast from a 90+30 round reads like this).
    expect(startingClock([5456, 5456], control)).toBe(5430);
    expect(moveTimes([5456, 5456, 5480, 5482], control, false).map((t) => t.spent)).toEqual([4, 4, 6, 4]);
    expect(startingClock([5390], { base: null, increment: 0, period: null })).toBeNull();
  });

  it('leaves the spend blank when time was added for a new period', () => {
    const times = moveTimes([600, 600, 4000], { base: 5400, increment: 0, period: 40 }, false);
    expect(times[2].spent).toBeNull();
    expect(times[2].left).toBe(4000);
  });

  it('formats spends briefly', () => {
    expect(formatSpent(12)).toBe('12s');
    expect(formatSpent(23 * 60 + 10)).toBe('23m 10s');
    expect(formatSpent(8 * 60 + 5.9)).toBe('8m 05s');
    expect(formatSpent(3912)).toBe('1h 05m 12s');
  });
});

const game = (id: string, year: number, month: string): MasterGame => ({
  id,
  year,
  month,
  winner: 'white',
  white: { name: `W${id}`, rating: 2700 },
  black: { name: `B${id}`, rating: 2600 },
});
const position = (moves: { san: string; n: number }[], topGames: MasterGame[] = [], opening?: { eco: string; name: string }): MasterPosition => {
  const total = moves.reduce((sum, m) => sum + m.n, 0);
  return {
    white: total / 2,
    draws: total / 4,
    black: total / 4,
    opening,
    moves: moves.map((m) => ({ san: m.san, white: m.n / 2, draws: m.n / 4, black: m.n / 4 })),
    topGames,
  };
};

describe('opening theory', () => {
  const { fens, moves } = historyFromMoves('e4 e5 Qh5');
  const known = new Map<string, MasterPosition>();

  it('asks for positions in order, starting with the first', () => {
    expect(theoryLine(fens, moves, known)).toMatchObject({ next: 0, theoryPlies: null });
    expect(theoryLine([], [], known).next).toBe(-1);
  });

  it('describes moves in theory, then the novelty, and stops asking after it', () => {
    known.set(mastersKey(fens[0]), position([{ san: 'e4', n: 400 }]));
    // After 1.e4 all five games are listed, so first and latest are exact.
    known.set(
      mastersKey(fens[1]),
      position(
        [{ san: 'e5', n: 5 }],
        [game('b', 2020, '2020-05'), game('c1', 2005, '2005-01'), game('a', 1999, '1999-01'), game('c2', 2010, '2010-01'), game('c3', 2001, '2001-01')],
        { eco: 'B00', name: "King's Pawn" },
      ),
    );
    known.set(mastersKey(fens[2]), position([{ san: 'Nf3', n: 2 }], [game('c', 2021, '2021-01')]));
    const line = theoryLine(fens, moves, known);
    expect(line.entries[0]).toMatchObject({ status: 'theory', games: 400, whiteScore: 63, complete: true, opening: { name: "King's Pawn" } });
    expect(line.entries[0]).toMatchObject({ first: { id: 'a' }, latest: { id: 'b' }, top: null });
    // After 1...e5 the database has 2 games but lists one: no "first", just the top and latest listed.
    expect(line.entries[1]).toMatchObject({ status: 'theory', complete: false, first: null, top: { id: 'c' } });
    expect(line.entries[2]).toMatchObject({ status: 'novelty', instead: { san: 'Nf3', games: 2 } });
    expect(line).toMatchObject({ next: -1, theoryPlies: 2 });
  });

  it('marks every move after the novelty as out of theory', () => {
    const long = historyFromMoves('a3 h6 a4 h5');
    const map = new Map([[mastersKey(long.fens[0]), position([{ san: 'e4', n: 10 }])]]);
    const line = theoryLine(long.fens, long.moves, map);
    expect(line.entries.map((e) => e.status)).toEqual(['novelty', 'out', 'out', 'out']);
  });
});

describe('the masters route', () => {
  it('accepts FENs and drops their move counters', () => {
    expect(normaliseFen('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1')).toBe('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1');
    expect(normaliseFen('r1bqk2r/pppp1ppp/2n2n2/4p3/1bB1P3/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 6 5')).toMatch(/ - 0 1$/);
    expect(normaliseFen('8/8/8/8/8/8/8/8 w - -')).toBe('8/8/8/8/8/8/8/8 w - - 0 1');
  });
  it('rejects anything else', () => {
    expect(normaliseFen(null)).toBeNull();
    expect(normaliseFen('hello')).toBeNull();
    expect(normaliseFen('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP w KQkq - 0 1')).toBeNull();
    expect(normaliseFen('x'.repeat(200))).toBeNull();
  });
});

describe('the round stream', () => {
  const pgn = (id: string, round: string) => `[Event "E"]\n[Round "${round}"]\n[GameURL "https://lichess.org/broadcast/e/r/Round001/${id}"]\n\n1. e4 *`;

  it('splits complete games off the stream and keeps the rest for later', () => {
    const { games, rest } = splitPgns(`${pgn('Board001', '3.1')}\n\n\n${pgn('Board002', '3.2')}\n\n\n[Event "E"]\n[Rou`);
    expect(games).toHaveLength(2);
    expect(rest).toBe('[Event "E"]\n[Rou');
  });

  it('reads board ids and numbers from the tags', () => {
    expect(boardIdOf(pgn('Board002', '3.2'))).toBe('Board002');
    expect(boardIdOf('[Event "E"]')).toBeNull();
    expect(boardNumberOf(pgn('Board002', '3.12'))).toBe(12);
    expect(boardNumberOf('[Round "3"]')).toBe(0);
  });

  it('reads the standings, or none', () => {
    expect(
      parseStandings([
        { name: 'B', score: 1, played: 2, rank: 2, fed: 'IND' },
        { name: 'A', score: 2, played: 2, rank: 1, title: 'GM', rating: 2700 },
        { name: 'no score' },
      ]),
    ).toEqual([
      { rank: 1, name: 'A', title: 'GM', rating: 2700, fed: undefined, score: 2, played: 2 },
      { rank: 2, name: 'B', title: undefined, rating: undefined, fed: 'IND', score: 1, played: 2 },
    ]);
    expect(parseStandings({ error: 'Not found' })).toBeNull();
  });
});

describe('accuracy so far', () => {
  const r = (classification: string, loss: number, phase = 'Middlegame') => ({ classification, loss, before: 60, after: 60 - loss, phase }) as ReviewedMove;

  it('needs five rated moves per player, and per phase', () => {
    const moves = Array.from({ length: 12 }, (_, i) => ({ color: i % 2 ? 'b' : 'w' }) as const);
    // White: five rated middlegame moves. Black: six rated, a book and a forced move among them.
    const rated = [
      r('best', 0),
      r('book', 0, 'Opening'),
      r('best', 0),
      r('forced', 0),
      r('good', 3),
      r('best', 0),
      r('blunder', 40),
      r('best', 0),
      r('best', 0),
      r('inaccuracy', 8),
      null,
      r('best', 0, 'Endgame'),
    ];
    const [white, black] = accuracySoFar([...moves], rated);
    expect(white.count).toBe(5);
    expect(white.overall).not.toBeNull();
    expect(white.phases.Middlegame).toBe(white.overall);
    expect(white.phases.Opening).toBeNull();
    // Book and forced moves count, as on Lichess: Black has six, but only four in the middlegame.
    expect(black.count).toBe(6);
    expect(black.overall).not.toBeNull();
    expect(black.phases.Middlegame).toBeNull();
  });
});

describe('the lobby tab', () => {
  const lobby = (...ongoing: boolean[]) =>
    ({ fetchedAt: 0, games: [], featured: [], moreTournaments: 0, tournaments: ongoing.map((live) => ({ round: { ongoing: live } })) }) as unknown as LiveLobby;
  it('opens on Tournaments while a broadcast round is live, else Top rated', () => {
    expect(defaultTab(lobby(false, true))).toBe('broadcast');
    expect(defaultTab(lobby(false))).toBe('best');
    expect(defaultTab(lobby())).toBe('best');
    expect(defaultTab(null)).toBeNull();
  });
});

describe('the running clock', () => {
  const pgn = (result = '*') =>
    `[White "A"]\n[Black "B"]\n[Result "${result}"]\n[TimeControl "5400+30"]\n\n1. e4 { [%clk 1:30:00] } 1... e5 { [%clk 1:29:00] } 2. Nf3 { [%clk 1:23:17] } ${result}`;
  const feed = feedFromPgn(pgn());
  const times = moveTimes(feed.clocks ?? [], readTimeControl('5400+30'), false);
  const key = thinkKey(feed.fens.at(-1) as string);

  it('runs only the side to move, from its last [%clk]', () => {
    // Black to move: their last clock was 1:29:00.
    expect(runningSide(feed, times, undefined, 0)).toMatchObject({ side: 'b', lastClock: 5340, sample: null });
    expect(runningSide(feedFromPgn(pgn('1-0')), times, undefined, 0)).toBeNull();
  });

  it("uses the round's think time for this position, and ignores one from before the last move", () => {
    const sample = { key, thinkTime: 60, fetchedAt: 0 };
    expect(runningSide(feed, times, sample, 0)?.sample).toBe(sample);
    expect(runningSide(feed, times, { ...sample, key: 'an earlier position' }, 0)?.sample).toBeNull();
  });

  it('matches the think time after a two-square pawn move, whatever the en passant field says', () => {
    // The stream's position says "e3" after 2. e4; Lichess's round details say "-" (no capture possible).
    const afterE4 = feedFromPgn(
      `[White "A"]\n[Black "B"]\n[TimeControl "5400+30"]\n\n1. Nf3 { [%clk 1:30:00] } 1... Nf6 { [%clk 1:29:00] } 2. e4 { [%clk 1:28:00] } *`,
    );
    const lichess = 'rnbqkb1r/pppppppp/5n2/8/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 0 2';
    const sample = parseThinkTimes({ games: [{ id: 'G', fen: lichess, thinkTime: 788, status: '*' }] }, 0).G;
    const clocks = moveTimes(afterE4.clocks ?? [], readTimeControl('5400+30'), false);
    expect(runningSide(afterE4, clocks, sample, null)?.sample).toBe(sample);
  });

  it('counts down from the think time exactly, or from arrival approximately, never below zero', () => {
    // Thinking 60s when asked, 30s ago: 90s.
    expect(runningClock(5340, { key, thinkTime: 60, fetchedAt: 1000 }, 0, 31_000)).toEqual({ left: 5250, thinking: 90, approximate: false });
    expect(runningClock(5340, null, 1000, 11_000)).toEqual({ left: 5330, thinking: 10, approximate: true });
    expect(runningClock(20, null, 0, 60_000).left).toBe(0);
    // Opened mid-think, no think time yet: no guess counted from page load.
    expect(runningClock(5340, null, null, 60_000)).toEqual({ left: 5340, thinking: null, approximate: false });
  });

  it("reads each ongoing board's think time from the round", () => {
    const fen = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2';
    const think = parseThinkTimes(
      {
        games: [
          { id: 'Board001', fen, thinkTime: 17, status: '*' },
          { id: 'Board002', fen, thinkTime: 3, status: '1-0' },
          { id: 'Board003', fen },
        ],
      },
      5,
    );
    expect(think).toEqual({ Board001: { key: thinkKey(fen), thinkTime: 17, fetchedAt: 5 } });
  });
});

describe('a round that has not started', () => {
  // As /api/broadcast/-/-/{round} answers before the first move: pairings, no positions.
  const details = {
    round: { id: 'gBI5kKDi', name: 'Game 9', startsAt: 1796392800000, url: 'https://lichess.org/broadcast/wch/game-9/gBI5kKDi' },
    games: [
      {
        id: 'ACwXN5MX',
        name: 'Sindarov, Javokhir - Gukesh D',
        players: [
          { name: 'Sindarov, Javokhir', title: 'GM', rating: 2782, fideId: 14205483, fed: 'UZB' },
          { name: 'Gukesh D', title: 'GM', rating: 2710, fideId: 46616543, fed: 'IND' },
        ],
        status: '*',
      },
      { id: 'NoPlayer', players: [] },
    ],
  };

  it('shows each game from its pairing: the start position, the players and the board number', () => {
    const pgns = pairingPgns(details);
    expect(pgns).toHaveLength(1);
    expect(boardIdOf(pgns[0])).toBe('ACwXN5MX');
    expect(boardNumberOf(pgns[0])).toBe(1);
    const feed = feedFromPgn(pgns[0]);
    expect(feed.moves).toHaveLength(0);
    expect(feed.fens).toEqual(['rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1']);
    expect(feed.result).toBeFalsy();
    expect(feed.white).toMatchObject({ name: 'Sindarov, Javokhir', title: 'GM', rating: 2782 });
    expect(feed.black).toMatchObject({ name: 'Gukesh D', title: 'GM', rating: 2710 });
    expect(feed.tags?.WhiteFideId).toBe('14205483');
  });

  it('says when it starts', () => {
    const now = 1796392800000;
    expect(notStartedLabel(now + 3 * 3600_000, now)).toBe('Starts in 3h');
    expect(notStartedLabel(now + 25 * 60_000, now)).toBe('Starts in 25m');
    expect(notStartedLabel(now - 60_000, now)).toBe('Starting soon');
    expect(notStartedLabel(null, now)).toBe('Not started yet');
    expect(gameTitle({ w: 'Sindarov, Javokhir', b: 'Gukesh D' }, null, 'Starts in 3h')).toBe('Sindarov vs Gukesh D · Starts in 3h | Plyback');
  });
});
