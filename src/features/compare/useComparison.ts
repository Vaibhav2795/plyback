'use client';

import { useCallback, useState } from 'react';
import { isNotFound, failureMessage } from '@/lib/api/http';
import { fetchRecentPlayer } from '@/lib/api/playerData';
import { track } from '@/lib/analytics';
import { COMPARE_DAYS, SITE_NAMES } from '@/lib/constants';
import { summarisePlayer } from '@/lib/stats/compare';
import { useSessionCache, useSessionState } from '@/state/sessionMemory';
import { comparisonKey } from './address';
import type { ComparedPlayer, Comparison, Side } from './types';

async function fetchSide(side: Side): Promise<ComparedPlayer> {
  try {
    const player = await fetchRecentPlayer(side.username, side.platform, COMPARE_DAYS);
    return { ...side, ...player, summary: summarisePlayer(player.records) };
  } catch (error) {
    const site = SITE_NAMES[side.platform];
    throw new Error(isNotFound(error) ? `No ${site} player called “${side.username}”.` : failureMessage(`load ${side.username} from ${site}`, error));
  }
}

/** Remembers which comparison was asked for last, so slower answers are ignored. */
function createLatest() {
  let current = '';
  return { start: (key: string) => void (current = key), is: (key: string) => current === key };
}

/** The comparison on screen, kept while visiting other pages. */
export function useComparison() {
  const [data, setData] = useSessionState<Comparison | null>('compare.data', null);
  const [status, setStatus] = useState<{ loading: boolean; error: string }>({ loading: false, error: '' });
  const latest = useSessionCache('compare.latest', createLatest);

  const load = useCallback(
    async (a: Side, b: Side) => {
      const key = comparisonKey(a, b);
      latest.start(key);
      setData(null);
      setStatus({ loading: true, error: '' });
      track('compare-opened');
      try {
        const [first, second] = await Promise.all([fetchSide(a), fetchSide(b)]);
        if (!latest.is(key)) return;
        setData({ a: first, b: second, meetings: null, sample: null });
        setStatus({ loading: false, error: '' });
      } catch (error) {
        if (latest.is(key)) setStatus({ loading: false, error: error instanceof Error ? error.message : String(error) });
      }
    },
    [setData, latest],
  );

  return { data, setData, load, ...status, requested: latest };
}
