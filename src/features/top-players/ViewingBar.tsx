'use client';

import { useEffect, useState, type RefObject } from 'react';
import { Avatar } from '@/components/ui/Avatar';
import { cx } from '@/components/ui/cx';
import { PlayerTitle } from '@/components/ui/Labels';
import text from '@/components/ui/text.module.css';
import type { LeaderboardPlayer } from '@/types';
import styles from './TopPlayers.module.css';

interface Props {
  player: LeaderboardPlayer;
  list: RefObject<HTMLDivElement | null>;
  row: RefObject<HTMLDivElement | null>;
  /** False when the selected player is not among the rows on screen. */
  listed: boolean;
}

/** Appears when the selected player has scrolled out of the list; click to return. */
export function ViewingBar({ player, list, row, listed }: Props) {
  const [state, setState] = useState({ hidden: false, above: true });
  useEffect(() => {
    const target = row.current;
    if (!target) return;
    const observer = new IntersectionObserver(
      ([entry]) => setState({ hidden: !entry.isIntersecting, above: entry.boundingClientRect.top < (entry.rootBounds?.top ?? 0) }),
      { root: list.current, threshold: 0.6 },
    );
    observer.observe(target);
    return () => observer.disconnect();
  });
  // A selected player who is not in the visible rows always shows the bar.
  const shown = !listed || state.hidden;
  const above = !listed || state.above;
  return (
    <div className={cx(styles.viewing, shown && styles.shown)}>
      <button type="button" className={styles.selected} tabIndex={-1} onClick={() => row.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })}>
        <span className={text.small}>Viewing</span>
        <span className={styles.rank}>#{player.rank ?? ''}</span>
        <Avatar size="chip" src={player.avatar} name={player.username} />
        <b>
          <PlayerTitle title={player.title} />
          {player.username}
        </b>
        <span className={styles.score}>{player.score ?? ''}</span>
        <span className={styles.jump}>{above ? '↑' : '↓'}</span>
      </button>
    </div>
  );
}
