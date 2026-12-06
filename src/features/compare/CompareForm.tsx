import { Button } from '@/components/ui/Button';
import { Dropdown } from '@/components/ui/Dropdown';
import { Input } from '@/components/ui/Field';
import { SITE_NAMES } from '@/lib/constants';
import type { Platform } from '@/types';
import type { Side } from './types';
import styles from './Compare.module.css';

// The same site picker as the home page search.
const SITES: { value: Platform; label: string }[] = [
  { value: 'chesscom', label: SITE_NAMES.chesscom },
  { value: 'lichess', label: SITE_NAMES.lichess },
];

interface FieldProps {
  side: Side;
  placeholder: string;
  label: string;
  siteLabel: string;
  onChange: (side: Side) => void;
}

function PlayerField({ side, placeholder, label, siteLabel, onChange }: FieldProps) {
  return (
    <div className={styles.field}>
      <Dropdown label={siteLabel} options={SITES} value={side.platform} onChange={(platform) => onChange({ ...side, platform })} />
      <Input
        placeholder={placeholder}
        aria-label={label}
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        required
        value={side.username}
        onChange={(e) => onChange({ ...side, username: e.target.value })}
      />
    </div>
  );
}

interface Props {
  a: Side;
  b: Side;
  onChange: (a: Side, b: Side) => void;
  onSubmit: () => void;
}

export function CompareForm({ a, b, onChange, onSubmit }: Props) {
  return (
    <form
      className={styles.form}
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <PlayerField side={a} placeholder="Your username" label="First player" siteLabel="First player's site" onChange={(next) => onChange(next, b)} />
      <span className={styles.versus}>vs</span>
      <PlayerField side={b} placeholder="Friend's username" label="Second player" siteLabel="Second player's site" onChange={(next) => onChange(a, next)} />
      <Button type="submit" variant="primary" className={styles.submit}>
        Compare
      </Button>
    </form>
  );
}
