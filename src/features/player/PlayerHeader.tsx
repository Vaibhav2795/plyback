'use client';

import { Avatar } from '@/components/ui/Avatar';
import { cx } from '@/components/ui/cx';
import { monthYear } from '@/lib/format';
import { useGameSession } from '@/state/GameSession';
import { usePlayerSession } from '@/state/PlayerSession';
import { accountState } from './account';
import styles from './Player.module.css';

/** The loaded player, or the borrowed game's title when there is no player. */
export function PlayerHeader() {
  const { player } = usePlayerSession();
  const { open } = useGameSession();
  if (!player) {
    return (
      <div className={styles.profile}>
        <div>
          <h2>{open?.guest?.title || 'Replay'}</h2>
          <div className={styles.small}>{open?.guest?.subtitle}</div>
        </div>
      </div>
    );
  }
  const profile = player.profile;
  const name = profile?.username || player.username;
  const account = accountState(player);
  return (
    <div className={styles.profile}>
      <Avatar src={profile?.avatar} name={name} />
      <div>
        <h2>
          {profile?.title && <span className={styles.chessTitle}>{profile.title}</span>}
          {name}
        </h2>
        <div className={styles.small}>
          {profile?.name ? `${profile.name} · ` : ''}
          {profile?.joined ? `Joined ${monthYear(profile.joined * 1000)}` : ''}
          {account && <span className={cx(styles.badge, account.kind !== 'none' && styles.closed)}> {account.badge}</span>}
          {player.platform === 'lichess' ? ' · Lichess' : ''}
        </div>
      </div>
    </div>
  );
}
