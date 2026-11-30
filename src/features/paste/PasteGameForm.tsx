'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { cx } from '@/components/ui/cx';
import text from '@/components/ui/text.module.css';
import { track } from '@/lib/analytics';
import { useGameSession } from '@/state/GameSession';
import { usePlayerSession } from '@/state/PlayerSession';
import { importText } from './importText';
import styles from './PasteGame.module.css';

export function PasteGameForm({ onDone }: { onDone: () => void }) {
  const { player, data } = usePlayerSession();
  const { openStandalone } = useGameSession();
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const raw = value.trim();
    setError('');
    if (!raw) return setError('Paste a PGN or a game link first.');
    setBusy(true);
    try {
      const imported = await importText(raw, { user: player?.username ?? '', platform: player?.platform ?? null, games: data.games });
      if (imported.counted) track('pgn-pasted');
      onDone();
      openStandalone(imported.record, 'import', imported.subtitle);
    } catch (problem) {
      const message = problem instanceof Error ? problem.message : String(problem);
      setError(message === 'Failed to fetch' ? 'Couldn’t reach Lichess. Check your connection and try again.' : message);
      setBusy(false);
    }
  };

  return (
    <>
      <p className={cx(text.small, styles.help)}>
        Paste a PGN, or a Lichess game link. For a Chess.com game, open it on Chess.com, choose Share → PGN, and paste that here.
      </p>
      <textarea
        className={styles.pgn}
        spellCheck={false}
        aria-label="PGN or game link"
        placeholder={'[Event "Live Chess"] 1. e4 e5 2. Nf3 …   or   https://lichess.org/abcd1234'}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        autoFocus
      />
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      <div className={styles.actions}>
        <Button variant="primary" disabled={busy} onClick={submit}>
          {busy ? 'Loading…' : 'Replay game'}
        </Button>
      </div>
    </>
  );
}
