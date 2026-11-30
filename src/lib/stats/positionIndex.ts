// Index of every early position in the loaded games, for the replay "Openings" tab.
import { Chess } from 'chess.js';
import { positionKey } from '@/lib/chess/fen';
import { pgnMoveTokens } from '@/lib/chess/pgn';
import { EXPLORER_PLIES } from '@/lib/constants';
import type { GameRecord } from '@/types';

export interface MoveStats {
  san: string;
  white: number;
  draws: number;
  black: number;
  games: number;
}
export interface PositionEntry {
  moves: Map<string, MoveStats>;
  games: { record: GameRecord; ply: number }[];
}
export type PositionIndex = Map<string, PositionEntry>;

function addGame(index: PositionIndex, record: GameRecord) {
  const chess = new Chess();
  const outcome = record.source.white.result === 'win' ? 'white' : record.source.black.result === 'win' ? 'black' : 'draws';
  const tokens = pgnMoveTokens(record.source.pgn);
  for (let ply = 0; ply <= Math.min(EXPLORER_PLIES, tokens.length); ply++) {
    const key = positionKey(chess.fen());
    const entry: PositionEntry = index.get(key) ?? { moves: new Map(), games: [] };
    index.set(key, entry);
    entry.games.push({ record, ply });
    if (ply === tokens.length || ply === EXPLORER_PLIES) break;
    const move = chess.move(tokens[ply], { sloppy: true });
    if (!move) break;
    const stats = entry.moves.get(move.san) ?? { san: move.san, white: 0, draws: 0, black: 0, games: 0 };
    stats[outcome]++;
    stats.games++;
    entry.moves.set(move.san, stats);
  }
}

/** Builds the index, reporting progress and yielding every 25 games. */
export async function buildPositionIndex(games: GameRecord[], onProgress?: (done: number, total: number) => void): Promise<PositionIndex> {
  const index: PositionIndex = new Map();
  const standard = games.filter((g) => g.rules === 'chess');
  for (let i = 0; i < standard.length; i++) {
    if (i % 25 === 0) {
      onProgress?.(i, standard.length);
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    addGame(index, standard[i]);
  }
  return index;
}
