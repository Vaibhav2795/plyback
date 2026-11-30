'use client';

import dynamic from 'next/dynamic';
import { cx } from '@/components/ui/cx';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import { Spinner } from '@/components/ui/Spinner';
import { GamesPanel } from '@/features/games/GamesPanel';
import { Overview } from '@/features/overview/Overview';
import { SiteFooter } from '@/features/shell/SiteFooter';
import { useGameSession, type MainTab } from '@/state/GameSession';
import { usePlayerSession } from '@/state/PlayerSession';
import { MainTabs } from './MainTabs';
import { PeriodTabs } from './PeriodTabs';
import { PlayerHeader } from './PlayerHeader';
import styles from './Player.module.css';

// The heavier screens load only when first opened.
const pending = () => <Spinner />;
const HabitsPanel = dynamic(() => import('@/features/habits/HabitsPanel'), { ssr: false, loading: pending });
const OpeningTree = dynamic(() => import('@/features/opening-tree/OpeningTree'), { ssr: false, loading: pending });
const ReplayView = dynamic(() => import('@/features/replay/ReplayView'), { ssr: false, loading: pending });

const VIEWS: Record<MainTab, { area: string; render: () => React.ReactNode; dimsWhileLoading?: boolean }> = {
  stats: { area: 'the overview', render: () => <Overview />, dimsWhileLoading: true },
  games: { area: 'the games list', render: () => <GamesPanel />, dimsWhileLoading: true },
  habits: { area: 'the habits report', render: () => <HabitsPanel /> },
  tree: { area: 'the opening tree', render: () => <OpeningTree /> },
  review: { area: 'the replay', render: () => <ReplayView /> },
};

export function PlayerDashboard() {
  const { player, period, setPeriod, periodLoading, status } = usePlayerSession();
  const { open, tab } = useGameSession();
  const view = VIEWS[tab];
  const showPeriod = tab !== 'review' && !(open?.guest && !player);
  return (
    <main className={styles.main}>
      <div className={cx(styles.status, status.error && styles.error)} role="status">
        {status.message && <span>{status.message}</span>}
      </div>
      <section>
        <PlayerHeader />
        <div className={styles.bar}>
          <MainTabs />
          {showPeriod && <PeriodTabs className={styles.period} value={period} onChange={setPeriod} disabled={!!periodLoading} />}
        </div>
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
