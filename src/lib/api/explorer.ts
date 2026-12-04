// Lichess master-games explorer. Needs the visitor's own Lichess token.
import { asArray, asNumber, asObject, asString } from './parse';

export interface MasterMove {
  uci?: string;
  san: string;
  white: number;
  draws: number;
  black: number;
  averageRating?: number;
  opening?: { eco: string; name: string } | null;
}
export interface MasterGame {
  id: string;
  winner?: string | null;
  year: number;
  /** "2019-08". */
  month?: string;
  white: { name: string; rating: number };
  black: { name: string; rating: number };
}
export interface MasterPosition {
  white: number;
  draws: number;
  black: number;
  opening?: { eco: string; name: string };
  moves: MasterMove[];
  topGames: MasterGame[];
}

export class ExplorerError extends Error {
  constructor(readonly status: number) {
    super(
      status === 401
        ? 'Lichess rejected the token. Check it and try again.'
        : status === 429
          ? 'Lichess is rate-limiting requests. Wait a minute and try again.'
          : `Lichess error ${status}`,
    );
  }
}

/** Reads an explorer response, tolerating missing fields. */
export function parseMasterPosition(data: unknown): MasterPosition {
  const body = asObject(data);
  const opening = asObject(body.opening);
  return {
    white: asNumber(body.white) ?? 0,
    draws: asNumber(body.draws) ?? 0,
    black: asNumber(body.black) ?? 0,
    opening: asString(opening.name) ? { eco: asString(opening.eco) ?? '', name: asString(opening.name) as string } : undefined,
    moves: asArray(body.moves) as MasterMove[],
    topGames: asArray(body.topGames) as MasterGame[],
  };
}

/** Master games from a position. `query` adds limits such as topGames or moves. */
export async function fetchMasters(fen: string, token: string, query = 'topGames=8', signal?: AbortSignal): Promise<MasterPosition> {
  const response = await fetch(`https://explorer.lichess.ovh/masters?fen=${encodeURIComponent(fen)}&${query}`, {
    headers: { Authorization: `Bearer ${token}` },
    signal,
  });
  if (!response.ok) throw new ExplorerError(response.status);
  return parseMasterPosition(await response.json());
}
