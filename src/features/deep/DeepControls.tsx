'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import text from '@/components/ui/text.module.css';
import { DEEP_DEPTHS } from '@/lib/constants';
import { estimateSeconds, formatEstimate } from '@/lib/engine/speed';
import { percent } from '@/lib/format';
import { savedDepth } from '@/lib/reviewCache';
import type { GameRecord } from '@/types';
import { cancelDeep, dismissDeep, startDeep, useDeepJob, type DeepJob } from './deepStore';
import styles from './Deep.module.css';

/** The bar and Cancel while a run is going, or how it ended. */
export function DeepProgress({ job }: { job: DeepJob }) {
  const done = percent(job.done, job.total);
  if (job.state === 'running')
    return (
      <div className={styles.progress} aria-live="polite">
        <div className={styles.progressText}>
          <span>
            Re-analysing at depth {job.depth} · {done}%
          </span>
          <Button size="small" onClick={cancelDeep}>
            Cancel
          </Button>
        </div>
        <span className={styles.track} role="progressbar" aria-valuenow={done} aria-valuemin={0} aria-valuemax={100} aria-label={`Re-analysing ${job.title}`}>
          <i style={{ width: `${done}%` }} />
        </span>
      </div>
    );
  const message =
    job.state === 'done' ? `Re-analysed at depth ${job.depth} ✓` : job.state === 'cancelled' ? 'Cancelled. The saved review is unchanged.' : job.message;
  return (
    <p className={`${text.small} ${styles.ended}`} role="status">
      {message}{' '}
      <button type="button" className={styles.link} onClick={dismissDeep}>
        OK
      </button>
    </p>
  );
}

/** "Re-analyse deeper": pick a depth (with a time estimate), then follow its progress. */
export function DeepControls({
  record,
  positions,
  onStarted,
  onCancel,
  choose = false,
}: {
  record: GameRecord;
  positions: number;
  onStarted?: () => void;
  onCancel?: () => void;
  /** Show the depth choices straight away (the saved-list sheet). */
  choose?: boolean;
}) {
  const job = useDeepJob();
  const [choosing, setChoosing] = useState(choose);
  const current = savedDepth(record.url);
  if (job && job.url === record.url) return <DeepProgress job={job} />;
  const busyElsewhere = job?.state === 'running';
  if (!choosing)
    return (
      <div className={styles.row}>
        <Button size="small" disabled={busyElsewhere} onClick={() => setChoosing(true)}>
          Re-analyse deeper
        </Button>
        {busyElsewhere && <span className={text.small}>Another review is being re-analysed ({percent(job.done, job.total)}%).</span>}
      </div>
    );
  return (
    <div className={styles.choose} role="group" aria-label="Re-analyse at depth">
      <p className={text.small}>Deeper is more accurate but slower. Estimates are for this device.</p>
      <div className={styles.depths}>
        {DEEP_DEPTHS.map((depth) => (
          <button
            key={depth}
            type="button"
            className={styles.depth}
            disabled={current != null && depth <= current}
            onClick={() => {
              setChoosing(false);
              startDeep(record, depth);
              onStarted?.();
            }}
          >
            <b>Depth {depth}</b>
            <span>{current != null && depth <= current ? 'Already done' : formatEstimate(estimateSeconds(positions, depth))}</span>
          </button>
        ))}
      </div>
      <Button
        size="small"
        onClick={() => {
          setChoosing(false);
          onCancel?.();
        }}
      >
        Not now
      </Button>
    </div>
  );
}
