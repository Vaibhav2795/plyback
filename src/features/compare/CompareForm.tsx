import { Button } from '@/components/ui/Button';
import { Input, Select } from '@/components/ui/Field';
import text from '@/components/ui/text.module.css';
import { SITE_NAMES } from '@/lib/constants';
import type { Platform } from '@/types';
import type { Side } from './types';
import styles from './Compare.module.css';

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
      <Select aria-label={siteLabel} value={side.platform} onChange={(e) => onChange({ ...side, platform: e.target.value as Platform })}>
        <option value="chesscom">{SITE_NAMES.chesscom}</option>
        <option value="lichess">{SITE_NAMES.lichess}</option>
      </Select>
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
      <span className={text.small}>vs</span>
      <PlayerField side={b} placeholder="Friend's username" label="Second player" siteLabel="Second player's site" onChange={(next) => onChange(a, next)} />
      <Button type="submit" variant="primary">
        Compare
      </Button>
    </form>
  );
}
