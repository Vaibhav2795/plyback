'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { useSheet } from '@/components/ui/overlays';
import { Sheet } from '@/components/ui/Sheet';
import text from '@/components/ui/text.module.css';
import { track } from '@/lib/analytics';
import { CARD_H, CARD_W } from '@/lib/share/reviewCard';
import { drawReviewCard } from './drawReviewCard';
import { cardFor, downloadPgn, linkFor, saveImage, shareLink } from './reviewActions';
import { SHARE_SHEET, shareOpening, sharedReview } from './shareStore';
import styles from './Share.module.css';

function ShareBody() {
  const review = sharedReview();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [status, setStatus] = useState('');
  const [link] = useState(() => (review ? linkFor(review) : null));
  // A game without a proper review link (see reviewTarget): count it once per opening.
  useEffect(() => {
    if (link?.fallback) track('review-link-invalid');
  }, [link]);
  useEffect(() => {
    if (review && canvas.current) drawReviewCard(canvas.current, cardFor(review));
  }, [review]);
  if (!review || !link) return null;
  const phone = typeof navigator.share === 'function' && matchMedia('(pointer: coarse)').matches;

  return (
    <div className={styles.review}>
      <canvas ref={canvas} className={styles.canvas} width={CARD_W} height={CARD_H} aria-label="Preview of the share image" />
      {!review.done && <p className={text.small}>Accuracies are added once the analysis finishes.</p>}
      <div className={styles.actions}>
        <Button
          variant="primary"
          disabled={link.tooLong || link.fallback}
          onClick={async () => {
            const outcome = await shareLink(review);
            setStatus(outcome === 'copied' ? 'Link copied ✓' : outcome === 'failed' ? "Couldn't share the link. Try Save image instead." : '');
          }}
        >
          {phone ? 'Share link' : 'Copy link'}
        </Button>
        <Button
          onClick={async () => {
            const outcome = await saveImage(review, document.createElement('canvas'));
            setStatus(outcome === 'failed' ? "Couldn't make the image." : outcome === 'shared' ? 'Image saved ✓' : '');
          }}
        >
          Save image
        </Button>
        <Button
          onClick={() => {
            downloadPgn(review);
            setStatus('PGN downloaded ✓');
          }}
        >
          Export PGN
        </Button>
      </div>
      {link.tooLong && <p className={text.small}>This game is too long to fit in a link. Share the image or the PGN instead.</p>}
      {link.fallback && <p className={text.small}>This game can&apos;t be shared as a link. Share the image or the PGN instead.</p>}
      <p className={text.small} role="status">
        {status}
      </p>
    </div>
  );
}

/** Share a review: link, image or annotated PGN. Opened with openReviewShare(). */
export function ShareReviewSheet() {
  // Re-renders when the sheet opens or closes; the body stays during the closing slide.
  useSheet(SHARE_SHEET);
  return (
    <Sheet name={SHARE_SHEET} title="Share review" className={styles.dialog}>
      {sharedReview() && <ShareBody key={shareOpening()} />}
    </Sheet>
  );
}
