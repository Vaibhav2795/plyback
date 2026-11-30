'use client';

import { useState } from 'react';
import { SITE_URL } from '@/lib/site';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { cx } from '@/components/ui/cx';
import { PlayerTitle } from '@/components/ui/Labels';
import { tableStyles } from '@/components/ui/Table';
import text from '@/components/ui/text.module.css';
import ledger from '@/features/overview/Overview.module.css';
import { COMPARE_DAYS, SITE_NAMES } from '@/lib/constants';
import type { Colour } from '@/types';
import { compareQuery } from './address';
import { HeadToHead } from './HeadToHead';
import { SampleAccuracy } from './SampleAccuracy';
import { StatsTable } from './StatsTable';
import { displayName, type ComparedPlayer, type Comparison } from './types';
import styles from './Compare.module.css';

function PlayerHead({ player }: { player: ComparedPlayer }) {
  return (
    <div className={styles.head}>
      <Avatar src={player.profile?.avatar} name={displayName(player)} />
      <div>
        <b>
          <PlayerTitle title={player.profile?.title} />
          {displayName(player)}
        </b>
        <span className={cx(text.small, styles.subtitle)}>
          {SITE_NAMES[player.platform]} · {player.summary.all.n} games in {COMPARE_DAYS} days
        </span>
      </div>
    </div>
  );
}

function Openings({ player, colour }: { player: ComparedPlayer; colour: Colour }) {
  const openings = player.summary.openings[colour];
  return (
    <div className={ledger.ledger}>
      <p className={ledger.ledgerHead}>{displayName(player)}</p>
      {openings.length ? (
        openings.map((opening) => (
          <div key={opening.name} className={ledger.entry}>
            <span>
              {opening.name}
              <span className={tableStyles.sub}>{opening.n} games</span>
            </span>
            <span className={ledger.count}>
              <b>{opening.score == null ? '–' : `${opening.score.toFixed(0)}%`}</b>
            </span>
          </div>
        ))
      ) : (
        <p className={text.small}>No games.</p>
      )}
    </div>
  );
}

function CopyLink({ data }: { data: Comparison }) {
  const [message, setMessage] = useState('');
  const copy = async () => {
    const link = `${SITE_URL}/compare${compareQuery(data.a, data.b)}`;
    try {
      await navigator.clipboard.writeText(link);
      setMessage('Link copied.');
    } catch {
      setMessage(link);
    }
  };
  return (
    <div className={cx(text.row, styles.last)}>
      <Button variant="primary" onClick={copy}>
        Copy link to this comparison
      </Button>
      <span className={text.small}>{message}</span>
    </div>
  );
}

export function Results({ data, onChange }: { data: Comparison; onChange: (next: Comparison) => void }) {
  const { a, b } = data;
  return (
    <>
      <Card className={styles.heads}>
        <PlayerHead player={a} />
        <span className={text.small}>vs</span>
        <PlayerHead player={b} />
      </Card>
      <Card>
        <StatsTable data={data} />
        {a.platform !== b.platform && (
          <p className={styles.note}>Chess.com and Lichess ratings use different scales, so they are not ranked against each other.</p>
        )}
        <p className={styles.note}>
          Site accuracy covers only games each site has reviewed ({a.summary.accuracyGames} and {b.summary.accuracyGames}).
        </p>
        {!data.sample && <SampleAccuracy data={data} onDone={(sample) => onChange({ ...data, sample })} />}
      </Card>
      <HeadToHead data={data} onFound={(meetings) => onChange({ ...data, meetings })} />
      {(['white', 'black'] as const).map((colour) => (
        <Card key={colour}>
          <h3>Favourite openings as {colour === 'white' ? 'White' : 'Black'}</h3>
          <div className={styles.columns}>
            <Openings player={a} colour={colour} />
            <Openings player={b} colour={colour} />
          </div>
        </Card>
      ))}
      <CopyLink data={data} />
    </>
  );
}
