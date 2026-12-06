'use client';

import { useEffect, useRef } from 'react';
import { useTabList } from '@/components/ui/Tabs';
import { useGameSession, type MainTab } from '@/state/GameSession';
import { usePlayerSession } from '@/state/PlayerSession';
import styles from './Player.module.css';

const PLAYER_TABS: { key: MainTab; label: string }[] = [
  { key: 'stats', label: 'Overview' },
  { key: 'games', label: 'Games' },
  { key: 'habits', label: 'Habits' },
  { key: 'tree', label: 'Opening tree' },
];

/** On narrow screens the row scrolls sideways: keep the selected tab in view. */
function useRevealSelected(tab: MainTab, hasReplay: boolean) {
  const row = useRef<HTMLElement>(null);
  const selected = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const container = row.current;
    const item = selected.current;
    if (!container || !item) return;
    const outer = container.getBoundingClientRect();
    const inner = item.getBoundingClientRect();
    if (inner.right > outer.right) container.scrollLeft += inner.right - outer.right;
    else if (inner.left < outer.left) container.scrollLeft -= outer.left - inner.left;
  }, [tab, hasReplay]);
  return { row, selected };
}

export function MainTabs() {
  const { player, data } = usePlayerSession();
  const { open, tab, selectTab, closeGame } = useGameSession();
  const playerTabs = player ? PLAYER_TABS : [];
  const keys: MainTab[] = [...playerTabs.map((t) => t.key), ...(open ? (['review'] as const) : [])];
  const { listProps, tabProps } = useTabList(keys, tab, selectTab);
  const { row, selected } = useRevealSelected(tab, !!open);
  const label = open ? `Replay · vs ${open.record.opponent}` : '';

  const buttonProps = (key: MainTab) => {
    const props = tabProps(key);
    return {
      ...props,
      ref: (element: HTMLButtonElement | null) => {
        props.ref(element);
        if (element && key === tab) selected.current = key === 'review' ? element.parentElement : element;
      },
    };
  };

  return (
    <nav ref={row} className={`${styles.tabs} scroll-fade`} {...listProps} aria-label="Sections">
      {playerTabs.map(({ key, label: name }) => (
        <button key={key} {...buttonProps(key)}>
          {name}
          {key === 'games' && (
            <>
              {' '}
              <span className={styles.count}>{data.games.length}</span>
            </>
          )}
        </button>
      ))}
      {open && (
        <span className={styles.replayTab} role="presentation">
          <button {...buttonProps('review')}>
            <span className={styles.replayLabel} title={label}>
              {label}
            </span>
          </button>
          <button type="button" className={styles.close} aria-label="Close game" title="Close game" onClick={closeGame}>
            ×
          </button>
        </span>
      )}
    </nav>
  );
}
