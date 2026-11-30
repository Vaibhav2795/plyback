// Turns whatever was pasted (PGN, Lichess link, Chess.com link) into a game to open.
import { fetchGame } from '@/lib/api/lichess';
import { isNotFound } from '@/lib/api/http';
import { importPgn } from '@/lib/chess/importPgn';
import { capitalize } from '@/lib/format';
import { toRecord } from '@/lib/stats/records';
import type { GameRecord, Platform, SourceGame } from '@/types';

export interface Imported {
  record: GameRecord;
  subtitle?: string;
  /** False when the game was already loaded, so it is not counted as an import. */
  counted: boolean;
}

export interface ImportContext {
  user: string;
  platform: Platform | null;
  games: GameRecord[];
}

const LICHESS_LINK = /lichess\.org\/(?:game\/export\/)?([A-Za-z0-9]{8})/;
const CHESSCOM_LINK = /chess\.com\/(?:[a-z]+\/)*game\/(?:live\/|daily\/)?(\d+)/i;
const NO_SINGLE_GAME =
  'Chess.com doesn’t let websites download a single game from its link. Open the game on Chess.com, choose Share → PGN, and paste the PGN here. (Or analyse the player’s username — their games load automatically.)';

const includes = (game: SourceGame, user: string) => [game.white.username, game.black.username].some((n) => n.toLowerCase() === user);
/** See the game from the loaded player's side when they played in it, else from White's. */
const viewFor = (game: SourceGame, user: string) => toRecord(game, user && includes(game, user) ? user : game.white.username);
const ratings = (game: SourceGame) => `${game.white.rating} vs ${game.black.rating}`;

async function fromLichessLink(id: string, context: ImportContext): Promise<Imported> {
  const game = await fetchGame(id).catch((error: unknown) => {
    throw isNotFound(error) ? new Error('Lichess has no game with that link.') : error;
  });
  if (game.rules !== 'chess') throw new Error('Only standard chess games can be reviewed.');
  const user = context.platform === 'lichess' ? context.user : '';
  const record = viewFor(game, user);
  return { record, subtitle: ['Lichess game', capitalize(record.timeClass), ratings(game)].join(' · '), counted: true };
}

export async function importText(raw: string, context: ImportContext): Promise<Imported> {
  const isPgn = raw.includes('[Event');
  const lichess = raw.match(LICHESS_LINK);
  if (lichess && !isPgn) return fromLichessLink(lichess[1], context);
  const chesscom = raw.match(CHESSCOM_LINK);
  if (chesscom && !isPgn && !/\d+\.\s*[a-hNBRQKO]/.test(raw)) {
    const loaded = context.games.find((g) => g.url.includes(chesscom[1]));
    if (loaded) return { record: loaded, counted: false };
    throw new Error(NO_SINGLE_GAME);
  }
  const game = importPgn(raw);
  const record = viewFor(game, context.user);
  const subtitle = ['Imported game', capitalize(record.timeClass), game.white.rating !== '?' ? ratings(game) : ''].filter(Boolean).join(' · ');
  return { record, subtitle, counted: true };
}
