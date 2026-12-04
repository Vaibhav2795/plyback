// Chess960 / Freestyle games: reading them with 960 rules, and standard games unchanged.
import { describe, expect, it } from 'vitest';
import { lineToSan, playUci, toUci } from '@/lib/chess/moves';
import { compactPgn, parsePgn } from '@/lib/chess/pgn';
import { chess960Number, chessJsAt, chessJsFen, isChess960Game, needsChess960 } from '@/lib/chess/variant';
import { feedFromPgn, feedPgn } from '@/lib/live/feed';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
/** King on f1 between rooks on e1 and g1: castling either way comes early. */
const SHUFFLED = 'bnnqrkrb/pppppppp/8/8/8/8/PPPPPPPP/BNNQRKRB w KQkq - 0 1';

const pgn960 = `[Event "Test 960"]
[White "White, A"]
[Black "Black, B"]
[Result "*"]
[Variant "Chess960"]
[SetUp "1"]
[FEN "${SHUFFLED}"]

1. e4 { [%clk 0:14:55] } 1... O-O { [%clk 0:14:50] } 2. Nd3 d5 3. Qe2 Nd6 4. O-O-O { [%clk 0:13:00] } 4... dxe4 *`;

describe('Chess960 start positions', () => {
  it('numbers them as Scharnagl does (standard chess is #518)', () => {
    expect(chess960Number(START)).toBe(518);
    expect(chess960Number('bbqnnrkr/pppppppp/8/8/8/8/PPPPPPPP/BBQNNRKR w KQkq - 0 1')).toBe(0);
    expect(chess960Number('rkrnnqbb/pppppppp/8/8/8/8/PPPPPPPP/RKRNNQBB w KQkq - 0 1')).toBe(959);
    expect(chess960Number('bqnbnrkr/pppppppp/8/8/8/8/PPPPPPPP/BQNBNRKR w KQkq - 0 1')).toBe(1);
    expect(chess960Number('bqnnrbkr/pppppppp/8/8/8/8/PPPPPPPP/BQNNRBKR w KQkq - 0 1')).toBe(2);
  });

  it('rejects positions that are not a 960 start', () => {
    // King outside its rooks; bishops on the same colour; a pawn moved.
    expect(chess960Number('krrnnqbb/pppppppp/8/8/8/8/PPPPPPPP/KRRNNQBB w KQkq - 0 1')).toBeNull();
    expect(chess960Number('bbrknnqr/pppppppp/8/8/8/8/PPPPPPPP/BBRKNNQR w KQkq - 0 1')).not.toBeNull();
    expect(chess960Number('brbknnqr/pppppppp/8/8/8/8/PPPPPPPP/BRBKNNQR w KQkq - 0 1')).toBeNull();
    expect(chess960Number('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1')).toBeNull();
  });

  it('tells a 960 game from its tags or its shuffled start', () => {
    expect(isChess960Game({ Variant: 'Chess960' })).toBe(true);
    expect(isChess960Game({ Variant: 'Freestyle' })).toBe(true);
    expect(isChess960Game({ Variant: 'Fischerandom' })).toBe(true);
    expect(isChess960Game({ SetUp: '1', FEN: SHUFFLED })).toBe(true);
    expect(isChess960Game({ SetUp: '1', FEN: START })).toBe(false);
    expect(isChess960Game({ Variant: 'Standard' })).toBe(false);
  });

  it('knows when a position needs 960 castling rules', () => {
    expect(needsChess960(SHUFFLED)).toBe(true);
    expect(needsChess960(START)).toBe(false);
    expect(needsChess960('8/8/8/8/2k5/8/1K6/8 w - - 0 75')).toBe(false);
    expect(needsChess960('rk5r/8/8/8/8/8/8/RK5R w HAha - 0 1')).toBe(true);
    // chess.js gets it without castling, so it never invents a castle.
    expect(chessJsFen(SHUFFLED)).toBe('bnnqrkrb/pppppppp/8/8/8/8/PPPPPPPP/BNNQRKRB w - - 0 1');
    expect(
      chessJsAt(SHUFFLED)
        .moves({ verbose: true })
        .some((m) => m.flags.includes('k') || m.flags.includes('q')),
    ).toBe(false);
  });
});

describe('a Chess960 PGN', () => {
  const game = parsePgn(pgn960);

  it('starts from its [FEN] and plays every move, castling both ways', () => {
    expect(game.variant).toBe('chess960');
    expect(game.error).toBeUndefined();
    expect(game.fens[0]).toBe(SHUFFLED);
    expect(game.moves.map((m) => m.san)).toEqual(['e4', 'O-O', 'Nd3', 'd5', 'Qe2', 'Nd6', 'O-O-O', 'dxe4']);
    expect(game.fens).toHaveLength(9);
  });

  it('castles as the king taking its rook, the way Stockfish names it in 960 mode', () => {
    const [blackShort, whiteLong] = [game.moves[1], game.moves[6]];
    expect([toUci(blackShort), blackShort.flags]).toEqual(['f8g8', 'k']);
    expect([toUci(whiteLong), whiteLong.flags]).toEqual(['f1e1', 'q']);
    // King on g8 with the rook on f8; king on c1 with the rook on d1.
    expect(game.fens[2].split(' ')[0].split('/')[0]).toBe('bnnqrrkb');
    expect(game.fens[7].split(' ')[0].split('/')[7]).toBe('BNKR2RB');
  });

  it('keeps clocks and reads captures', () => {
    expect(game.clocks[0]).toBe(14 * 60 + 55);
    expect(game.clocks[6]).toBe(13 * 60);
    expect(game.moves[7]).toMatchObject({ from: 'd5', to: 'e4', piece: 'p', captured: 'p', flags: 'c' });
  });

  it('plays and writes engine moves with 960 rules', () => {
    expect(playUci(SHUFFLED, 'e2e4')?.san).toBe('e4');
    // After 1.e4, Black castles at once: f8 takes g8.
    expect(lineToSan(game.fens[1], ['f8g8', 'g1f3'], 4)).toBe('O-O');
    expect(lineToSan(game.fens[6], ['f1e1', 'd5e4'], 4)).toBe('O-O-O dxe4');
    expect(playUci(game.fens[6], 'f1c1')).toBeNull();
  });

  it('round-trips through "Review this game" and share links', () => {
    const feed = feedFromPgn(pgn960);
    const again = parsePgn(feedPgn(feed));
    expect(again.variant).toBe('chess960');
    expect(again.moves.map((m) => m.san)).toEqual(game.moves.map((m) => m.san));
    expect(parsePgn(compactPgn(pgn960)).moves).toHaveLength(8);
  });
});

describe('a Freestyle broadcast PGN', () => {
  // As Lichess broadcasts it (FIDE Freestyle qualifier, trimmed): Lichess's own [%eval] and
  // annotations in the comments, move suffixes, the long castle at move 22.
  const freestyle = `[Event "Freestyle Qualifier"]
[White "Narva, Mai"]
[Black "Kosteniuk, Alexandra"]
[Result "*"]
[WhiteElo "2417"]
[BlackElo "2478"]
[TimeControl "900+3"]
[Variant "Chess960"]
[ECO "?"]
[Opening "?"]
[FEN "rbknbnrq/pppppppp/8/8/8/8/PPPPPPPP/RBKNBNRQ w KQkq - 0 1"]
[SetUp "1"]
[GameURL "https://lichess.org/broadcast/x/semifinals/gf7qmsNI/rIdaFfQY"]

1. d4 { [%eval 0.51] [%clk 0:14:55] } 1... d5 { [%eval 0.73] [%clk 0:14:15] } 2. g3 { [%eval 0.52] [%clk 0:14:33] } 2... Bc6? { [%eval 1.69] } { Mistake. e6 was best. } { [%clk 0:14:09] } 3. c3?! { [%eval 0.71] } { Inaccuracy. c4 was best. } { [%clk 0:14:29] } 3... e6 { [%clk 0:14:06] } 4. e4 4... dxe4 5. Bxe4 5... Ng6?! 6. Nd2 a5 7. a4 Ba7 8. f4 Ne7 9. h4 f5 10. Bf3 h6 11. h5 g5 12. hxg6 Nxg6 13. Bf2 Bxf3 14. Qxf3 Nc6 15. d5? exd5 16. Qxd5 Nge7 17. Qe6+ Kb8 18. Ne3 Rg6 19. Qb3 Bxe3 20. Bxe3 Qg7?! 21. Bf2 b6? 22. O-O-O { [%eval 2.97] [%clk 0:04:41] } 22... Kb7 *`;

  it('reads every move from the shuffled start, the long castle included', () => {
    const feed = feedFromPgn(freestyle);
    expect(feed.variant).toBe('chess960');
    expect(feed.parseError).toBeUndefined();
    expect(feed.fens[0]).toBe('rbknbnrq/pppppppp/8/8/8/8/PPPPPPPP/RBKNBNRQ w KQkq - 0 1');
    expect(feed.moves).toHaveLength(44);
    expect(feed.moves[3].san).toBe('Bc6');
    expect(feed.moves[42]).toMatchObject({ san: 'O-O-O', from: 'c1', to: 'a1', flags: 'q' });
    // After it: king c1, rook d1 (the other rook stayed on g1).
    expect(feed.fens[43].split(' ')[0].split('/')[7]).toBe('2KR2R1');
    expect(feed.white.clock).toBe((4 * 60 + 41) * 1000);
  });

  it('says which move it could not read, and keeps what came before', () => {
    const feed = feedFromPgn(freestyle.replace('22... Kb7', '22... Kb9'));
    expect(feed.moves).toHaveLength(43);
    expect(feed.parseError).toEqual({ ply: 43, san: 'Kb9' });
  });
});

describe('standard games', () => {
  const standard = `[White "A"]
[Black "B"]
[Result "1-0"]

1. e4 { [%clk 0:03:00] } e5 2. Nf3 Nc6 3. Bc4 Nf6 4. O-O Bc5 5. d3 O-O 1-0`;

  it('read exactly as before: from the standard start, castling e1 to g1', () => {
    const game = parsePgn(standard);
    expect(game.variant).toBeUndefined();
    expect(game.error).toBeUndefined();
    expect(game.fens[0]).toBe(START);
    expect(game.moves.map((m) => m.san)).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'O-O', 'Bc5', 'd3', 'O-O']);
    expect(game.moves[6]).toMatchObject({ from: 'e1', to: 'g1', flags: 'k' });
    expect(game.clocks[0]).toBe(180);
    expect(lineToSan(game.fens[6], ['e1g1'], 1)).toBe('O-O');
  });

  it('start from a set-up position when the PGN has one', () => {
    const game = parsePgn(`[SetUp "1"]\n[FEN "4k3/8/8/8/8/8/4P3/4K3 w - - 0 1"]\n\n1. e4 Kd7 *`);
    expect(game.variant).toBeUndefined();
    expect(game.moves.map((m) => m.san)).toEqual(['e4', 'Kd7']);
    expect(game.fens[0]).toBe('4k3/8/8/8/8/8/4P3/4K3 w - - 0 1');
  });

  it('report a move that is not legal instead of stopping silently', () => {
    const game = parsePgn('1. e4 e5 2. Ke3 *');
    expect(game.moves).toHaveLength(2);
    expect(game.error).toEqual({ ply: 2, san: 'Ke3' });
  });
});
