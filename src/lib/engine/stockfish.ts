// A typed UCI client for one Stockfish web worker. Searches run one at a time.
import { needsChess960 } from '@/lib/chess/variant';
import { ENGINE_URL } from '@/lib/constants';

export interface EngineScore {
  type: 'cp' | 'mate';
  value: number;
}
export interface EngineLine {
  score: EngineScore;
  pv: string[];
  depth: number;
  /** 1 for the best line. */
  rank: number;
}
export interface SearchResult {
  score: EngineScore;
  pv: string[];
  best: string | null;
}
export interface SearchOptions {
  depth: number;
  multiPv?: number;
  signal?: AbortSignal;
  onLine?: (line: EngineLine) => void;
}

const LOAD_ERROR = 'Could not load the Stockfish engine.';
const aborted = () => new DOMException('Search cancelled', 'AbortError');

/** Whether a search failed only because it was cancelled. */
export const isAbort = (error: unknown) => error instanceof DOMException && error.name === 'AbortError';

/** Reads a UCI "info" line that carries an exact score. */
export function parseInfo(text: string): (Omit<EngineLine, 'pv'> & { pv: string[] | null }) | null {
  if (!text.startsWith('info') || !text.includes(' score ') || text.includes('bound')) return null;
  const score = text.match(/score (cp|mate) (-?\d+)/);
  if (!score) return null;
  const pv = text.match(/ pv (.+)$/);
  return {
    score: { type: score[1] as EngineScore['type'], value: Number(score[2]) },
    pv: pv ? pv[1].trim().split(' ') : null,
    depth: Number(text.match(/ depth (\d+)/)?.[1] ?? 0),
    rank: Number(text.match(/ multipv (\d+)/)?.[1] ?? 1),
  };
}

export class StockfishClient {
  private worker: Worker | null = null;
  private ready: Promise<void> | null = null;
  private queue: Promise<unknown> = Promise.resolve();
  private handler: ((line: string) => void) | null = null;
  private multiPv = 1;
  private chess960 = false;

  /** Starts the worker once. A failed start can be retried. */
  init(): Promise<void> {
    this.ready ??= this.start().catch((error: unknown) => {
      this.dispose();
      throw error;
    });
    return this.ready;
  }

  private async start() {
    try {
      this.worker = new Worker(ENGINE_URL);
    } catch {
      throw new Error('Could not start the Stockfish engine.');
    }
    this.worker.onerror = () => this.handler?.('__error__');
    this.worker.onmessage = (event: MessageEvent) => this.handler?.(String(event.data));
    await this.command('uci', 'uciok');
    await this.command('isready', 'readyok');
  }

  private send(command: string) {
    this.worker?.postMessage(command);
  }

  private command(command: string, reply: string) {
    return new Promise<void>((resolve, reject) => {
      this.handler = (line) => {
        if (line === '__error__') reject(new Error(LOAD_ERROR));
        else if (line.startsWith(reply)) resolve();
      };
      this.send(command);
    });
  }

  /** Searches a position. Rejects with an AbortError when cancelled. */
  analyse(fen: string, options: SearchOptions): Promise<SearchResult> {
    const run = async () => {
      await this.init();
      if (options.signal?.aborted) throw aborted();
      return this.search(fen, options);
    };
    const result = this.queue.then(run, run);
    this.queue = result.catch(() => undefined);
    return result;
  }

  private search(fen: string, { depth, multiPv = 1, signal, onLine }: SearchOptions) {
    return new Promise<SearchResult>((resolve, reject) => {
      let score: EngineScore = { type: 'cp', value: 0 };
      let pv: string[] = [];
      const stop = () => this.stop();
      signal?.addEventListener('abort', stop, { once: true });
      this.handler = (line) => {
        if (line.startsWith('bestmove')) {
          signal?.removeEventListener('abort', stop);
          const best = line.split(' ')[1];
          if (signal?.aborted) reject(aborted());
          else resolve({ score, pv, best: best && best !== '(none)' ? best : null });
          return;
        }
        const info = parseInfo(line);
        if (!info || signal?.aborted) return;
        if (info.rank === 1) {
          score = info.score;
          pv = info.pv ?? pv;
        }
        if (info.pv) onLine?.({ ...info, pv: info.pv });
      };
      if (multiPv !== this.multiPv) {
        this.multiPv = multiPv;
        this.send(`setoption name MultiPV value ${multiPv}`);
      }
      // Chess960 positions (castling rights off the standard squares): Stockfish reads the FEN's
      // castling with 960 rules and names castling as the king taking its rook ("c1a1"), as the
      // game's moves are stored (lib/chess/variant). Each position is searched from its own FEN,
      // as for standard games, so no move list is sent.
      const chess960 = needsChess960(fen);
      if (chess960 !== this.chess960) {
        this.chess960 = chess960;
        this.send(`setoption name UCI_Chess960 value ${chess960}`);
      }
      this.send(`position fen ${fen}`);
      this.send(`go depth ${depth}`);
    });
  }

  /** Ends the current search early. */
  stop() {
    this.send('stop');
  }

  dispose() {
    this.worker?.terminate();
    this.worker = null;
    this.ready = null;
    this.handler = null;
    this.multiPv = 1;
    this.chess960 = false;
    this.queue = Promise.resolve();
  }
}
