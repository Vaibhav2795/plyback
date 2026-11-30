// Links that reopen one exact move of a game.
import { compactPgn } from '@/lib/chess/pgn';
import type { Colour, GameRecord } from '@/types';

/** Base64url, for a PGN in a /replay#pgn= fragment. */
export const encodePgnFragment = (text: string) =>
  btoa(String.fromCharCode(...new TextEncoder().encode(text)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
const decode = (text: string) => new TextDecoder().decode(Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)));

/** A /replay address for this game at this ply. Pasted games travel in the URL fragment. */
export function shareLink(record: GameRecord, ply: number, origin: string): string {
  const query = new URLSearchParams();
  let hash = '';
  const lichess = record.url.match(/lichess\.org\/([A-Za-z0-9]{8})/);
  const chesscom = record.url.match(/chess\.com\/game\/(live|daily)\/(\d+)/);
  if (lichess) query.set('li', lichess[1]);
  else if (chesscom && !record.imported) {
    query.set('cc', chesscom[2]);
    query.set('u', record.source.white.username);
    query.set('m', new Date(record.endedAt).toISOString().slice(0, 7));
  } else hash = `#pgn=${encodePgnFragment(compactPgn(record.source.pgn))}`;
  query.set('ply', String(ply));
  if (record.colour === 'black') query.set('side', 'b');
  return `${origin}/replay?${query}${hash}`;
}

export type SharedGame = { ply: number; side: Colour } & (
  { kind: 'lichess'; id: string } | { kind: 'chesscom'; id: string; user: string; month: string } | { kind: 'pgn'; pgn: string }
);

/** Reads a share link's query and fragment, or returns null when it is not one. */
export function parseShare(search: string, hash: string): SharedGame | null {
  const query = new URLSearchParams(search);
  const ply = Math.max(0, parseInt(query.get('ply') ?? '0', 10) || 0);
  const side: Colour = query.get('side') === 'b' ? 'black' : 'white';
  const lichess = query.get('li') ?? '';
  if (/^[A-Za-z0-9]{8}$/.test(lichess)) return { kind: 'lichess', id: lichess, ply, side };
  const [id, user, month] = [query.get('cc') ?? '', query.get('u') ?? '', query.get('m') ?? ''];
  if (/^\d+$/.test(id) && /^[\w-]+$/.test(user) && /^\d{4}-\d{2}$/.test(month)) return { kind: 'chesscom', id, user, month, ply, side };
  const fragment = (hash || '').match(/^#pgn=([\w-]+)$/);
  if (!fragment) return null;
  try {
    return { kind: 'pgn', pgn: decode(fragment[1]), ply, side };
  } catch {
    return null;
  }
}
