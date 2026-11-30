'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ResultBadge } from '@/components/ui/Labels';
import text from '@/components/ui/text.module.css';
import { describeError } from '@/lib/api/http';
import { fetchMeetings } from '@/lib/api/playerData';
import { COMPARE_DAYS } from '@/lib/constants';
import { compactDate, plural } from '@/lib/format';
import { tally } from '@/lib/stats/aggregate';
import { useGameSession } from '@/state/GameSession';
import type { GameRecord } from '@/types';
import { displayName, type Comparison } from './types';
import styles from './Compare.module.css';

function Meetings({ data, games, span }: { data: Comparison; games: GameRecord[]; span: string }) {
  const { openStandalone } = useGameSession();
  const t = tally(games);
  const name = displayName(data.a);
  const verb = { W: 'won', L: 'lost', D: 'drew' };
  if (!t.n) return <p className={text.small}>No games between them ({span}).</p>;
  return (
    <>
      <p className={styles.record}>
        <b>{t.w}</b>
        <span>{plural(t.d, 'draw')}</span>
        <b>{t.l}</b>
      </p>
      <p className={text.small} style={{ textAlign: 'center' }}>
        {plural(t.n, 'game')}, {span}
      </p>
      <div className={styles.games}>
        {games.slice(0, 8).map((game) => (
          <button key={game.url} type="button" onClick={() => openStandalone(game, 'compare')}>
            <ResultBadge result={game.result}>{`${name} ${verb[game.result]}`}</ResultBadge>
            <span>{game.opening}</span>
            <span className={styles.date}>{compactDate(game.endedAt)}</span>
          </button>
        ))}
      </div>
    </>
  );
}

function SearchFurther({ data, onFound }: { data: Comparison; onFound: (meetings: NonNullable<Comparison['meetings']>) => void }) {
  const [state, setState] = useState({ busy: false, label: 'Search further back' });
  const search = async () => {
    setState({ busy: true, label: 'Searching…' });
    try {
      onFound(await fetchMeetings(data.a.username, data.a.platform, data.b.username, (label) => setState({ busy: true, label })));
    } catch (error) {
      setState({ busy: false, label: `Couldn't search (${describeError(error)}). Try again` });
    }
  };
  return (
    <Button className={styles.more} disabled={state.busy} onClick={search}>
      {state.label}
    </Button>
  );
}

export function HeadToHead({ data, onFound }: { data: Comparison; onFound: (meetings: NonNullable<Comparison['meetings']>) => void }) {
  const mixed = data.a.platform !== data.b.platform;
  const recent = data.a.records.filter((r) => r.opponent.toLowerCase() === data.b.username && r.rules === 'chess');
  return (
    <Card>
      <h3>Head-to-head</h3>
      {mixed ? (
        <p className={text.small}>These accounts are on different sites, so they cannot have played each other there.</p>
      ) : (
        <>
          <Meetings data={data} games={data.meetings?.games ?? recent} span={data.meetings?.span ?? `last ${COMPARE_DAYS} days`} />
          {!data.meetings && <SearchFurther data={data} onFound={onFound} />}
        </>
      )}
    </Card>
  );
}
