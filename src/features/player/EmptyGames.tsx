'use client';

import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import text from '@/components/ui/text.module.css';
import { PERIODS, SITE_NAMES } from '@/lib/constants';
import { longDate } from '@/lib/format';
import { usePlayerSession } from '@/state/PlayerSession';
import { accountState, lastPlayedMonth, profileUrl } from './account';

/** Why there is nothing to show. `filtered` means the filters hid every game. */
export function EmptyGames({ filtered = false }: { filtered?: boolean }) {
  const { player, period, setPeriod } = usePlayerSession();
  if (!player) return null;
  const account = accountState(player);
  const site = SITE_NAMES[player.platform];
  if (account) {
    const seen = player.profile?.last_online ? longDate(player.profile.last_online * 1000) : '';
    return (
      <EmptyState title={account.title}>
        <p>{account.body}</p>
        {seen && account.kind === 'none' && (
          <p className={text.small}>
            Last seen on {site} {seen}.
          </p>
        )}
        <a className={text.small} href={profileUrl(player)} target="_blank" rel="noopener">
          View profile on {site} ↗
        </a>
      </EmptyState>
    );
  }
  if (filtered) {
    return (
      <EmptyState title="No games match these filters">
        <p>Try clearing the search or picking another filter.</p>
      </EmptyState>
    );
  }
  const lastMonth = lastPlayedMonth(player);
  return (
    <EmptyState title={`No games in the ${PERIODS[period].label}`}>
      <p>{lastMonth ? `Their most recent games are from ${lastMonth}.` : ''}</p>
      {period !== 'all' && <Button onClick={() => setPeriod('all')}>Show all time</Button>}
    </EmptyState>
  );
}
