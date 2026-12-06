'use client';

import { useEffect, useRef } from 'react';
import { useTabList } from '@/components/ui/Tabs';
import type { PanelTab } from '@/state/GameSession';
import type { Review } from '@/types';
import { DetailsPanel } from './panels/DetailsPanel';
import { ExplorerPanel } from './panels/ExplorerPanel';
import { InsightsPanel } from './panels/InsightsPanel';
import { SummaryPanel } from './panels/SummaryPanel';
import { useReview } from './ReviewProvider';
import styles from './Layout.module.css';

const TABS: { key: PanelTab; label: string }[] = [
  { key: 'analysis', label: 'Insights' },
  { key: 'review', label: 'Summary' },
  { key: 'details', label: 'Game info' },
  { key: 'explore', label: 'Openings' },
];
const KEYS = TABS.map((t) => t.key);
const PANELS: Record<PanelTab, (props: { review: Review }) => React.ReactNode> = {
  analysis: InsightsPanel,
  review: SummaryPanel,
  details: DetailsPanel,
  explore: ExplorerPanel,
};

/** The review's sections, with the game's moves always in view below them. */
export function PanelTabs({ review, moves }: { review: Review; moves: React.ReactNode }) {
  const { board, setPanel } = useReview();
  const { listProps, tabProps } = useTabList(KEYS, board.panel, setPanel);
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (body.current) body.current.scrollTop = 0;
  }, [board.panel]);
  const Panel = PANELS[board.panel];
  return (
    <div className={styles.side}>
      <div className={styles.panel}>
        <div className={styles.tabs} {...listProps} aria-label="Review sections">
          {TABS.map((tab) => (
            <button key={tab.key} {...tabProps(tab.key)}>
              {tab.label}
            </button>
          ))}
        </div>
        <div className={styles.body} ref={body} role="tabpanel">
          <div className={styles.content}>
            <Panel review={review} />
          </div>
        </div>
        <div className={styles.panelMoves}>{moves}</div>
      </div>
    </div>
  );
}
