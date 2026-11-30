// What goes on the share image and in the share message.
import { meanAccuracy, moveAccuracy } from '@/lib/analysis/accuracy';
import { highlightMove } from '@/lib/analysis/highlight';
import { detectTactics } from '@/lib/analysis/tactics';
import { toUci } from '@/lib/chess/moves';
import { CLASSIFICATIONS } from '@/lib/constants';
import { longDate } from '@/lib/format';
import { isOwnGame } from '@/lib/stats/records';
import type { Review, Side } from '@/types';
import type { CardData } from './drawCard';

export type ShareMode = 'game' | 'move';

function gameFace(review: Review, who: string, side: Side) {
  const best = highlightMove(review, side);
  const accuracy = meanAccuracy(review.rated.map((m, i) => (review.moves[i].color === side ? moveAccuracy(m) : null)));
  const big = accuracy != null ? `${accuracy.toFixed(0)}%` : '–';
  const mate = best?.san.endsWith('#') ? '#' : '';
  return {
    ply: best ? best.index + 1 : review.moves.length,
    face: {
      headline: `${who} played at`,
      big,
      bigLabel: 'accuracy',
      highlight: best ? `Best move: ${best.san.replace(/[+#]$/, '')}${mate || '!'}` : '',
      tactic: best?.tactic?.name ?? '',
    },
    message: `${who} played at ${big} accuracy${best ? `, best move ${best.san}` : ''}.`,
  };
}

const SUFFIX: Record<string, string> = { best: '!', blunder: '??', mistake: '?' };

function moveFace(review: Review, boardPly: number) {
  const ply = boardPly || 1;
  const move = review.moves[ply - 1];
  const rating = review.rated[ply - 1];
  const { white, black } = review.record.source;
  return {
    ply,
    face: {
      headline: `${white.username} vs ${black.username}`,
      big: `${move.san}${(rating && SUFFIX[rating.classification]) ?? ''}`,
      bigLabel: `move ${Math.ceil(ply / 2)}${rating ? ` · ${CLASSIFICATIONS[rating.classification].label.toLowerCase()}` : ''}`,
      highlight: '',
      tactic: rating?.classification === 'best' ? (detectTactics(review.fens[ply - 1], toUci(move))[0]?.name ?? '') : '',
    },
    message: `Look at move ${Math.ceil(ply / 2)}: ${move.san}`,
  };
}

export function buildCard(review: Review, mode: ShareMode, boardPly: number, user: string, host: string) {
  const { record } = review;
  const who = isOwnGame(record, user) ? 'I' : record.username;
  const { ply, face, message } = mode === 'game' ? gameFace(review, who, record.colour[0] as Side) : moveFace(review, boardPly);
  const result = record.result === 'D' ? `Draw vs ${record.opponent}` : `${record.result === 'W' ? 'Won' : 'Lost'} vs ${record.opponent}`;
  const card: CardData = {
    ...face,
    fen: review.fens[ply],
    last: review.moves[ply - 1],
    flipped: record.colour === 'black',
    footer: `${result} · ${longDate(record.endedAt)}`,
    site: `${host} · free game review`,
  };
  return { ply, card, message };
}
