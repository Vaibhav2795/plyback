'use client';

import { useEffect, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { cx } from '@/components/ui/cx';
import { Dropdown } from '@/components/ui/Dropdown';
import { Input } from '@/components/ui/Field';
import { TextToggle } from '@/components/ui/TextToggle';
import { SITE_NAMES } from '@/lib/constants';
import { recentPlayers } from '@/lib/savedGames';
import { usePlayerSession } from '@/state/PlayerSession';
import type { Platform } from '@/types';
import styles from './SearchForm.module.css';

const SITES: { value: Platform; label: string }[] = [
  { value: 'chesscom', label: SITE_NAMES.chesscom },
  { value: 'lichess', label: SITE_NAMES.lichess },
];
const PROFILE_LINK = /(lichess\.org\/@\/|chess\.com\/member\/)([\w-]+)/i;

/**
 * `hero` is the home page form; `sheet` is the stacked phone version in the Search sheet.
 * On phones the hero also stacks, with a text toggle in place of the dropdown.
 */
export function SearchForm({ variant, onSubmitted }: { variant: 'header' | 'hero' | 'sheet'; onSubmitted?: () => void }) {
  const { search, setSearch, loadPlayer } = usePlayerSession();

  // Start with the last player searched for.
  useEffect(() => {
    const [last] = recentPlayers();
    if (last && !search.username) setSearch(last);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- once

  const submit = (event: FormEvent) => {
    event.preventDefault();
    let { username, platform } = search;
    username = username.trim();
    // A pasted profile address picks the right site by itself.
    const link = username.match(PROFILE_LINK);
    if (link) {
      username = link[2];
      platform = /lichess/i.test(link[1]) ? 'lichess' : 'chesscom';
      setSearch({ username, platform });
    }
    loadPlayer(username, platform);
    onSubmitted?.();
  };

  return (
    <form className={cx(styles.form, styles[variant])} onSubmit={submit}>
      {variant !== 'sheet' && (
        <span className={styles.dropdown}>
          <Dropdown label="Chess site" options={SITES} value={search.platform} onChange={(platform) => setSearch({ platform })} buttonClassName={styles.site} />
        </span>
      )}
      {variant !== 'header' && (
        <TextToggle className={styles.toggle} label="Chess site" options={SITES} value={search.platform} onChange={(platform) => setSearch({ platform })} />
      )}
      <Input
        className={styles.user}
        placeholder={`${SITE_NAMES[search.platform]} username`}
        aria-label={`${SITE_NAMES[search.platform]} username`}
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        required
        value={search.username}
        onChange={(event) => setSearch({ username: event.target.value })}
      />
      <Button type="submit" variant="primary" className={styles.submit}>
        Analyse
      </Button>
    </form>
  );
}
