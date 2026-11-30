// Which review the share sheet is for. The sheet itself opens through the overlay store.
import { openSheet } from '@/components/ui/overlays';
import type { Review } from '@/types';

export const SHARE_SHEET = 'share-review';
let current: Review | null = null;
let opened = 0;

export function openReviewShare(review: Review) {
  current = review;
  opened++;
  openSheet(SHARE_SHEET);
}

export const sharedReview = () => current;
/** Changes with every opening, so the sheet starts fresh each time. */
export const shareOpening = () => opened;
