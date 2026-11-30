// The last position and move count of a game, worked out once per game when first needed.
import { parsePgn } from '@/lib/chess/pgn';
import type { GameRecord } from '@/types';

const cache = new Map<string, { fen: string; moves: number } | null>();

export function finalPosition(game: GameRecord) {
  let found = cache.get(game.url);
  if (found === undefined) {
    try {
      const { fens, moves } = parsePgn(game.source.pgn);
      found = { fen: fens[fens.length - 1], moves: Math.ceil(moves.length / 2) };
    } catch {
      found = null;
    }
    cache.set(game.url, found);
  }
  return found;
}
