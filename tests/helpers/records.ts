import type { GameRecord, Result } from '@/types';

/** A game record with sensible defaults; each call is a different game. */
let next = 0;
export function record(result: Result, extra: Partial<GameRecord> = {}, pgn = '1. e4 e5 *'): GameRecord {
  const id = ++next;
  return {
    source: {
      url: `u${id}`,
      pgn,
      time_class: 'blitz',
      rules: 'chess',
      end_time: id,
      white: { username: 'me', rating: 1500, result: 'win' },
      black: { username: 'you', rating: 1500, result: 'resigned' },
    },
    colour: 'white',
    opponentColour: 'black',
    username: 'me',
    rating: 1500,
    opponentRating: 1500,
    opponent: 'you',
    result,
    endReason: 'resigned',
    timeClass: 'blitz',
    endedAt: Date.UTC(2026, 0, 1) + id * 60_000,
    opening: 'Italian Game',
    rules: 'chess',
    url: `u${id}`,
    ...extra,
  };
}
