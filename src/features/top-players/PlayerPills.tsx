'use client';

import { useEffect, useRef } from 'react';
import { Avatar } from '@/components/ui/Avatar';
import type { LeaderboardPlayer } from '@/types';
import styles from './TopPlayers.module.css';

interface Props {
  players: LeaderboardPlayer[];
  selected: string;
  onSelect: (username: string) => void;
}

/** The phone leaderboard: one row of players that scrolls sideways. */
export function PlayerPills({ players, selected, onSelect }: Props) {
  const current = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    current.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [selected]);
  return (
    <div className={`${styles.pills} scroll-fade`} role="group" aria-label="Top players">
      {players.map((player) => {
        const isSelected = player.username === selected;
        return (
          <button
            key={player.username}
            ref={isSelected ? current : undefined}
            type="button"
            className={styles.pill}
            aria-pressed={isSelected}
            onClick={() => onSelect(player.username)}
          >
            <Avatar size="chip" lazy src={player.avatar} name={player.username} />
            <span className={styles.pillName}>{player.username}</span>
            <span className={styles.pillScore}>{player.score ?? ''}</span>
          </button>
        );
      })}
    </div>
  );
}
