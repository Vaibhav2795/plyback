// Sharing a review: the link, the image and the annotated PGN. Shared by Replay and the saved list.
import { createReview, withEvals } from '@/lib/analysis/review';
import { track } from '@/lib/analytics';
import { cachedEvals } from '@/lib/reviewCache';
import type { SavedGame } from '@/lib/savedGames';
import { exportPgn, pgnFileName } from '@/lib/share/pgnExport';
import { reviewCardData } from '@/lib/share/reviewCard';
import { reviewLink } from '@/lib/share/reviewLinks';
import { summariseReview } from '@/lib/share/reviewSummary';
import { SITE_URL } from '@/lib/site';
import { toRecord } from '@/lib/stats/records';
import type { Review } from '@/types';
import { canvasToPng, drawReviewCard } from './drawReviewCard';

/** A saved review rebuilt from this device: the game plus its stored analysis, if any. */
export function reviewFromSaved(entry: SavedGame): Review {
  const review = createReview(toRecord(entry.g, entry.user));
  const evals = cachedEvals(review.record.url, review.fens.length, 0);
  return evals ? withEvals(review, evals, true) : review;
}

/** The numbers for the link and image, once the analysis is complete. */
const summaryOf = (review: Review) => (review.done ? summariseReview(review) : null);

/** On the canonical domain (NEXT_PUBLIC_SITE_URL), whichever address the visitor is on. */
export const linkFor = (review: Review) => reviewLink(review.record, summaryOf(review), SITE_URL, review.fens[review.fens.length - 1]);

export const cardFor = (review: Review) => {
  const summary = summaryOf(review);
  return reviewCardData(review.record.source, review.record.colour === 'black', summary ?? {}, review.fens[review.fens.length - 1]);
};

/** Phones share through the system sheet; computers copy instead. */
const prefersShareSheet = () => typeof navigator.share === 'function' && matchMedia('(pointer: coarse)').matches;

const title = (review: Review) => `${review.record.source.white.username} vs ${review.record.source.black.username}`;

export type ShareOutcome = 'shared' | 'copied' | 'cancelled' | 'failed';

export async function shareLink(review: Review): Promise<ShareOutcome> {
  const { url, fallback } = linkFor(review);
  if (fallback) {
    track('review-link-invalid');
    return 'failed';
  }
  track('review-shared-link');
  if (prefersShareSheet()) {
    try {
      await navigator.share({ title: `${title(review)} · Plyback`, url });
      return 'shared';
    } catch (error) {
      return error instanceof DOMException && error.name === 'AbortError' ? 'cancelled' : 'failed';
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    return 'copied';
  } catch {
    return 'failed';
  }
}

function download(blob: Blob, name: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

/** Shares the image as a file where the system allows it, otherwise downloads it. */
export async function saveImage(review: Review, canvas: HTMLCanvasElement): Promise<ShareOutcome> {
  track('review-shared-image');
  try {
    await drawReviewCard(canvas, cardFor(review));
    const blob = await canvasToPng(canvas);
    const name = `${title(review).replace(/[^\w.-]+/g, '_')}.png`;
    const file = new File([blob], name, { type: 'image/png' });
    if (prefersShareSheet() && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: title(review) });
        return 'shared';
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled';
      }
    }
    download(blob, name);
    return 'shared';
  } catch {
    return 'failed';
  }
}

export function downloadPgn(review: Review) {
  track('review-exported-pgn');
  download(new Blob([exportPgn(review)], { type: 'application/x-chess-pgn' }), pgnFileName(review));
}
