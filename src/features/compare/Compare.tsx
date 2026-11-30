'use client';

import { useSearchParams } from 'next/navigation';
import { useEffect } from 'react';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import { Spinner } from '@/components/ui/Spinner';
import text from '@/components/ui/text.module.css';
import { useNavigate } from '@/state/navigation';
import { usePlayerSession } from '@/state/PlayerSession';
import { useSessionState } from '@/state/sessionMemory';
import { compareQuery, comparisonKey, sidesFrom } from './address';
import { CompareForm } from './CompareForm';
import { Results } from './Results';
import type { Side } from './types';
import { useComparison } from './useComparison';
import styles from './Compare.module.css';

const EMPTY: Side = { username: '', platform: 'chesscom' };

/** The form, filled from the address or with the loaded player. */
function useForm() {
  const { player } = usePlayerSession();
  const query = useSearchParams().toString();
  const mine: Side = player ? { username: player.username, platform: player.platform } : EMPTY;
  const [fromA, fromB] = sidesFrom(new URLSearchParams(query));
  const [form, setForm] = useSessionState<{ a: Side; b: Side }>('compare.form', { a: mine, b: EMPTY });
  const [seen, setSeen] = useSessionState('compare.seenQuery', '');
  if ((fromA.username || fromB.username) && seen !== query) {
    setSeen(query);
    setForm({ a: fromA, b: fromB });
  }
  return { form, setForm, requested: fromA.username && fromB.username ? { a: fromA, b: fromB } : null };
}

export default function Compare() {
  const navigate = useNavigate();
  const { form, setForm, requested } = useForm();
  const comparison = useComparison();
  const { load, requested: latest } = comparison;
  const wanted = requested ? comparisonKey(requested.a, requested.b) : '';

  // Loads whatever the address names, including when moving through history.
  useEffect(() => {
    if (requested && !latest.is(wanted)) load(requested.a, requested.b);
  }, [wanted]); // eslint-disable-line react-hooks/exhaustive-deps -- keyed by the address

  const submit = () => {
    const a = { ...form.a, username: form.a.username.trim().toLowerCase() };
    const b = { ...form.b, username: form.b.username.trim().toLowerCase() };
    if (!a.username || !b.username) return;
    navigate(`/compare${compareQuery(a, b)}`);
    load(a, b);
  };

  return (
    <section className={styles.screen}>
      <div className={styles.inner}>
        <div>
          <h2>Compare two players</h2>
          <p className={text.small}>You against a friend: ratings, openings, accuracy and your record against each other.</p>
        </div>
        <CompareForm a={form.a} b={form.b} onChange={(a, b) => setForm({ a, b })} onSubmit={submit} />
        <div className={styles.output}>
          <ErrorBoundary area="the comparison">
            {comparison.loading && (
              <p className={text.small}>
                <Spinner inline={{ size: 12, offset: -2, gap: 4 }} /> Loading both players…
              </p>
            )}
            {comparison.error && <p className={styles.error}>{comparison.error}</p>}
            {comparison.data && <Results data={comparison.data} onChange={comparison.setData} />}
          </ErrorBoundary>
        </div>
      </div>
    </section>
  );
}
