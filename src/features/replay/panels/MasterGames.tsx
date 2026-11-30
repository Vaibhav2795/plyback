'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Field';
import { Spinner } from '@/components/ui/Spinner';
import text from '@/components/ui/text.module.css';
import { useStoredState } from '@/hooks/useStoredState';
import { fetchMasters, type MasterPosition } from '@/lib/api/explorer';
import { STORAGE_KEYS } from '@/lib/constants';
import { MasterResults } from './MasterResults';
import styles from './Explorer.module.css';

function TokenForm({ onSave }: { onSave: (token: string) => void }) {
  const [token, setToken] = useState('');
  return (
    <>
      <p className={styles.note}>
        Master games come from the Lichess opening explorer, which needs a free Lichess account. Create a personal token at{' '}
        <a href="https://lichess.org/account/oauth/token" target="_blank" rel="noopener">
          lichess.org/account/oauth/token
        </a>{' '}
        (no special permissions needed) and paste it here. It&apos;s stored only in this browser.
      </p>
      <div className={styles.tokenRow}>
        <Input placeholder="lip_…" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} aria-label="Lichess token" />
        <Button variant="primary" onClick={() => token.trim() && onSave(token.trim())}>
          Save
        </Button>
      </div>
    </>
  );
}

type State = { fen: string; position?: MasterPosition; error?: string } | null;

export function MasterGames({ fen, played }: { fen: string; played: string | undefined }) {
  const [token, setToken] = useStoredState<string>(STORAGE_KEYS.lichessToken, '');
  const [state, setState] = useState<State>(null);

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    fetchMasters(fen, token, 'topGames=8', controller.signal)
      .then((position) => setState({ fen, position }))
      .catch(
        (error: Error) =>
          !controller.signal.aborted && setState({ fen, error: error.message === 'Failed to fetch' ? 'Could not reach Lichess.' : error.message }),
      );
    return () => controller.abort();
  }, [fen, token]);

  if (!token) return <TokenForm onSave={setToken} />;
  if (state?.fen !== fen) {
    return (
      <p className={text.small}>
        <Spinner inline={{ offset: -3, gap: 6 }} />
        Loading master games…
      </p>
    );
  }
  const forget = (label: string) => (
    <Button size="tiny" onClick={() => setToken(null)}>
      {label}
    </Button>
  );
  if (!state.position) {
    return (
      <>
        <p className={`${text.small} ${text.error}`}>{state.error}</p>
        {forget('Change token')}
      </>
    );
  }
  return (
    <>
      <MasterResults position={state.position} played={played} />
      {forget('Remove Lichess token')}
    </>
  );
}
