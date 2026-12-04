import { chessJsAt } from '@/lib/chess/variant';
import { terminalEval } from '@/lib/analysis/classify';
import { toWhiteScore } from '@/lib/analysis/winPercent';
import type { EngineEval } from '@/types';
import type { StockfishClient } from './stockfish';

/** Evaluation of one position from White's point of view. */
export async function evaluate(engine: StockfishClient, fen: string, depth: number, signal?: AbortSignal): Promise<EngineEval> {
  const finished = terminalEval(fen);
  if (finished) return finished;
  const result = await engine.analyse(fen, { depth, signal });
  return { ...toWhiteScore(result.score, chessJsAt(fen).turn()), best: result.best, pv: result.pv };
}
