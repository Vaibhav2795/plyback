'use client';

import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { RotatingTip } from '@/features/replay/Tip';
import { FACTS } from '@/features/replay/tips';
import { usePlayerSession } from '@/state/PlayerSession';
import { siteSubtitle, type LoadingPlayer } from '@/state/usePlayerLoader';
import { useIsClient } from '@/hooks/useStoredState';
import styles from './Loading.module.css';

const ORDER = ['profile', 'games', 'stats'] as const;

function Steps({ loading }: { loading: LoadingPlayer }) {
  const current = ORDER.indexOf(loading.step);
  const rows = [
    { label: 'Finding player', value: current > 0 ? 'Found' : '' },
    { label: 'Downloading games', value: loading.gamesLabel },
    { label: 'Building your stats', value: '' },
  ];
  return (
    <ol className={styles.steps}>
      {rows.map((row, i) => (
        <li key={row.label} data-state={i < current ? 'done' : i === current ? 'now' : 'waiting'}>
          <span className={styles.marker} />
          <span>{row.label}</span>
          <span className={styles.value}>{row.value}</span>
        </li>
      ))}
    </ol>
  );
}

export function LoadingScreen({ loading }: { loading: LoadingPlayer }) {
  const { cancelLoad } = usePlayerSession();
  // Tips are random, so they are only rendered in the browser.
  const isClient = useIsClient();
  return (
    <section className={styles.screen}>
      <div className={styles.card} role="status" aria-live="polite">
        <div className={styles.player}>
          <Avatar size="large" src={loading.profile?.avatar} name={loading.username} />
          <div>
            <b>{loading.username}</b>
            <span className={styles.small}>{siteSubtitle(loading)}</span>
          </div>
        </div>
        <Steps loading={loading} />
        <div className={styles.progress}>
          <span className={styles.track}>
            <i style={{ width: `${loading.percent}%` }} />
          </span>
          <span>{Math.round(loading.percent)}%</span>
        </div>
        {isClient && <RotatingTip tips={FACTS} every={6000} />}
        <Button className={styles.cancel} onClick={cancelLoad}>
          Cancel
        </Button>
      </div>
    </section>
  );
}
