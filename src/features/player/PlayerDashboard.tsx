'use client';

import dynamic from 'next/dynamic';
import { useEffect } from 'react';
import { cx } from '@/components/ui/cx';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import { Spinner } from '@/components/ui/Spinner';
import { GamesPanel } from '@/features/games/GamesPanel';
import { ReviewActions } from '@/features/replay/ReviewActions';
import { Overview } from '@/features/overview/Overview';
import { SiteFooter } from '@/features/shell/SiteFooter';
import { useGameSession, type MainTab } from '@/state/GameSession';
import { usePlayerSession } from '@/state/PlayerSession';
import { MainTabs } from './MainTabs';
import { PeriodTabs } from './PeriodTabs';
import { PlayerHeader } from './PlayerHeader';
import styles from './Player.module.css';

// The heavier screens are separate downloads, fetched once the page is idle (below) so a tab is
// usually ready before it is clicked.
const loadHabits = () => import('@/features/habits/HabitsPanel');
const loadTree = () => import('@/features/opening-tree/OpeningTree');
const loadReplay = () => import('@/features/replay/ReplayView');

/** While a screen downloads: the room it will take, and a spinner that appears only if it is slow. */
function Pending() {
  return (
    <div className={styles.pending} role="status" aria-label="Loading">
      <Spinner />
    </div>
  );
}
const HabitsPanel = dynamic(loadHabits, { ssr: false, loading: Pending });
const OpeningTree = dynamic(loadTree, { ssr: false, loading: Pending });
const ReplayView = dynamic(loadReplay, { ssr: false, loading: Pending });

/** Fetches the other screens when the browser has nothing else to do. */
function usePreloadScreens() {
  useEffect(() => {
    const preload = () => void Promise.all([loadHabits(), loadTree(), loadReplay()]).catch(() => {});
    if (typeof requestIdleCallback === 'function') {
      const id = requestIdleCallback(preload, { timeout: 4000 });
      return () => cancelIdleCallback(id);
    }
    const id = setTimeout(preload, 1500);
    return () => clearTimeout(id);
  }, []);
}

const VIEWS: Record<MainTab, { area: string; render: () => React.ReactNode; dimsWhileLoading?: boolean }> = {
  stats: { area: 'the overview', render: () => <Overview />, dimsWhileLoading: true },
  games: { area: 'the games list', render: () => <GamesPanel />, dimsWhileLoading: true },
  habits: { area: 'the habits report', render: () => <HabitsPanel /> },
  tree: { area: 'the opening tree', render: () => <OpeningTree /> },
  review: { area: 'the replay', render: () => <ReplayView /> },
};

export function PlayerDashboard() {
  usePreloadScreens();
  const { player, period, setPeriod, periodLoading, status } = usePlayerSession();
  const { open, tab } = useGameSession();
  const view = VIEWS[tab];
  // A game opened without a player (a shared link, a pasted game) has one screen: no tab row, and
  // its title shares a row with the review's actions.
  const guestOnly = !!open?.guest && !player;
  const showPeriod = tab !== 'review' && !guestOnly;
  return (
    <main className={styles.main}>
      <div className={cx(styles.status, status.error && styles.error)} role="status">
        {status.message && <span>{status.message}</span>}
      </div>
      <section>
        {guestOnly ? (
          <div className={styles.headRow}>
            <PlayerHeader />
            <ReviewActions />
          </div>
        ) : (
          <>
            <PlayerHeader />
            <div className={styles.bar}>
              <MainTabs />
              {showPeriod && <PeriodTabs className={styles.period} value={period} onChange={setPeriod} disabled={!!periodLoading} />}
              {tab === 'review' && <ReviewActions className={styles.barActions} />}
            </div>
          </>
        )}
        {periodLoading && (
          <div className={styles.periodLoading}>
            <span>{periodLoading.message}</span>
            <span className={styles.track}>
              <i style={{ width: `${periodLoading.percent}%` }} />
            </span>
          </div>
        )}
        <section className={cx(view.dimsWhileLoading && periodLoading && styles.busy)} role="tabpanel">
          <ErrorBoundary key={tab} area={view.area}>
            {view.render()}
          </ErrorBoundary>
        </section>
      </section>
      <SiteFooter />
    </main>
  );
}
