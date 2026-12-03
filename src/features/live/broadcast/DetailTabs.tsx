'use client';

// The phone's "Game details" sheet as tabs: Moves · Accuracy · Players · Standings · Boards.
// Standings only when the broadcast has them, Boards only when the round has two games or more.
// The chosen tab is kept for the visit, so switching boards keeps it.
import { useRef, useState, type ReactNode } from 'react';
import { cx } from '@/components/ui/cx';
import { useTabList } from '@/components/ui/Tabs';
import type { BroadcastGame } from './useBroadcastGame';
import styles from './Broadcast.module.css';

export type DetailTab = 'moves' | 'accuracy' | 'players' | 'standings' | 'boards';

const LABELS: Record<DetailTab, string> = { moves: 'Moves', accuracy: 'Accuracy', players: 'Players', standings: 'Standings', boards: 'Boards' };

/** Kept across games (each board's page mounts afresh). */
let remembered: DetailTab = 'moves';

/** The selected tab, shared by every broadcast game for the visit. */
export function useDetailTab() {
  const [tab, setTab] = useState(remembered);
  const select = (next: DetailTab) => {
    remembered = next;
    setTab(next);
  };
  return [tab, select] as const;
}

/** Whether the round has other boards worth a Boards tab. */
export const hasBoards = (game: BroadcastGame) => game.round.boards.length >= 2;

export function availableTabs(game: BroadcastGame): DetailTab[] {
  return (['moves', 'accuracy', 'players', 'standings', 'boards'] as const).filter(
    (tab) => (tab !== 'standings' || !!game.round.standings?.length) && (tab !== 'boards' || hasBoards(game)),
  );
}

interface Props {
  game: BroadcastGame;
  tab: DetailTab;
  onTab: (tab: DetailTab) => void;
  panels: Record<DetailTab, () => ReactNode>;
  className?: string;
  bodyClassName?: string;
  footer?: ReactNode;
}

export function DetailTabs({ game, tab, onTab, panels, className, bodyClassName, footer }: Props) {
  const tabs = availableTabs(game);
  // A remembered tab this game doesn't have (no standings, one board) falls back to Moves.
  const shown = tabs.includes(tab) ? tab : 'moves';
  const body = useRef<HTMLDivElement>(null);
  // A clicked tab gives up focus (so arrow keys step through moves); keep it inside the sheet by
  // handing it to the panel, so Esc still closes the sheet and Tab stays in it.
  const select = (next: DetailTab) => {
    onTab(next);
    body.current?.focus({ preventScroll: true });
  };
  const { listProps, tabProps } = useTabList(tabs, shown, select);
  return (
    <div className={cx(styles.tabbed, className)}>
      <div className={styles.tabs} {...listProps} aria-label="Game sections">
        {tabs.map((key) => (
          <button key={key} {...tabProps(key)} id={`broadcast-tab-${key}`} aria-controls="broadcast-panel">
            {LABELS[key]}
          </button>
        ))}
      </div>
      <div
        ref={body}
        tabIndex={-1}
        id="broadcast-panel"
        role="tabpanel"
        aria-labelledby={`broadcast-tab-${shown}`}
        className={cx(styles.tabBody, shown === 'moves' && styles.movesBody, bodyClassName)}
      >
        {panels[shown]()}
      </div>
      {footer}
    </div>
  );
}
