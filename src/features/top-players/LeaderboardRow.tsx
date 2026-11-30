import { memo } from 'react';
import { Avatar } from '@/components/ui/Avatar';
import { PlayerTitle } from '@/components/ui/Labels';
import type { LeaderboardPlayer } from '@/types';
import styles from './TopPlayers.module.css';

interface Props {
  player: LeaderboardPlayer;
  selected: boolean;
  onSelect: (username: string) => void;
}

export const LeaderboardRow = memo(function LeaderboardRow({ player, selected, onSelect }: Props) {
  return (
    <button type="button" className={styles.row} aria-pressed={selected} onClick={() => onSelect(player.username)}>
      <span className={styles.rank}>{player.rank ?? ''}</span>
      <Avatar size="list" lazy src={player.avatar} name={player.username} />
      <span>
        <b>
          <PlayerTitle title={player.title} />
          {player.username}
        </b>
        <span className={styles.fullName}>{player.name ?? ''}</span>
      </span>
      <span className={styles.score}>{player.score ?? ''}</span>
    </button>
  );
});
