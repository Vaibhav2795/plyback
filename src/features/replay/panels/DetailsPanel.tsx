'use client';

import { useRef, useState } from 'react';
import { Button, ButtonLink } from '@/components/ui/Button';
import text from '@/components/ui/text.module.css';
import { timeSpent } from '@/lib/chess/clock';
import { describeTimeControl, timeControlLabel } from '@/lib/chess/timeControl';
import { PERIODS, SITE_NAMES } from '@/lib/constants';
import { tally } from '@/lib/stats/aggregate';
import { endReasonLabel, isOwnGame, platformOfUrl, resultSentence } from '@/lib/stats/records';
import { usePlayerSession } from '@/state/PlayerSession';
import type { Review } from '@/types';
import { useReview } from '../ReviewProvider';
import { TimeChart } from './TimeChart';
import styles from './Details.module.css';

function HeadToHeadEntry({ review }: { review: Review }) {
  const { user } = useReview();
  const { data, period } = usePlayerSession();
  const { record } = review;
  if (!isOwnGame(record, user)) return null;
  const meetings = data.games.filter((g) => g.opponent.toLowerCase() === record.opponent.toLowerCase());
  if (meetings.length < 2) return null;
  const t = tally(meetings);
  return (
    <>
      <dt>Head-to-head</dt>
      <dd>
        {t.w}W {t.d}D {t.l}L vs {record.opponent}{' '}
        <span className={text.mute}>
          ({t.n} games{period !== 'all' ? `, ${PERIODS[period].label}` : ''})
        </span>
      </dd>
    </>
  );
}

function Facts({ review }: { review: Review }) {
  const { user } = useReview();
  const { record } = review;
  const game = record.source;
  const opening = (game.eco?.split('/openings/')[1] ?? '').replace(/-/g, ' ') || record.opening;
  return (
    <dl className={styles.list}>
      <dt>White</dt>
      <dd>
        {game.white.username} ({game.white.rating})
      </dd>
      <dt>Black</dt>
      <dd>
        {game.black.username} ({game.black.rating})
      </dd>
      <dt>Result</dt>
      <dd>
        {review.head.Result ? `${review.head.Result} · ` : ''}
        {resultSentence(record, user)} by {endReasonLabel(record.endReason).toLowerCase()}
      </dd>
      <dt>Time control</dt>
      <dd>
        {describeTimeControl(review.head.TimeControl, game.time_class)} · {timeControlLabel(game.time_class)}
        {game.rated ? ' · Rated' : ' · Casual'}
      </dd>
      <dt>Played</dt>
      <dd>{new Date(record.endedAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</dd>
      <dt>Opening</dt>
      <dd>{opening}</dd>
      <HeadToHeadEntry review={review} />
      <dt>Length</dt>
      <dd>{Math.ceil(review.moves.length / 2)} moves</dd>
    </dl>
  );
}

function Pgn({ pgn }: { pgn: string }) {
  const [label, setLabel] = useState('Copy PGN');
  const box = useRef<HTMLTextAreaElement>(null);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(pgn);
      setLabel('Copied ✓');
    } catch {
      box.current?.select();
      setLabel('Press Ctrl+C');
    }
  };
  return (
    <div>
      <div className={styles.pgnHeader}>
        <p className={styles.section}>PGN</p>
        <Button size="mini" onClick={copy}>
          {label}
        </Button>
      </div>
      <textarea ref={box} className={styles.pgn} readOnly value={pgn} aria-label="PGN" />
    </div>
  );
}

export function DetailsPanel({ review }: { review: Review }) {
  const { board } = useReview();
  const { url, source } = review.record;
  const platform = platformOfUrl(url);
  return (
    <>
      <Facts review={review} />
      {review.moves.some((_, i) => timeSpent(review, i) != null) && (
        <div>
          <p className={styles.section}>
            Time spent per move <span>(White up, Black down)</span>
          </p>
          <TimeChart review={review} ply={board.ply} />
        </div>
      )}
      <Pgn key={url} pgn={source.pgn} />
      {platform && (
        <ButtonLink className={styles.open} href={url} target="_blank" rel="noopener">
          Open game on {SITE_NAMES[platform]} ↗
        </ButtonLink>
      )}
    </>
  );
}
