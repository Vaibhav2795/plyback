import { Button } from '@/components/ui/Button';
import text from '@/components/ui/text.module.css';
import { PAGE_SIZE } from '@/lib/constants';
import styles from './Games.module.css';

interface Props {
  total: number;
  shown: number;
  onMore: () => void;
}

/** "Show more N ↓", or a note once everything is visible. */
export function LoadMoreButton({ total, shown, onMore }: Props) {
  const left = total - Math.min(shown, total);
  return (
    <>
      {left <= 0 && total > PAGE_SIZE && (
        <div className={styles.summary}>
          <span className={text.small}>All {total} games shown</span>
        </div>
      )}
      <div className={styles.more}>{left > 0 && <Button onClick={onMore}>Show more {left} ↓</Button>}</div>
    </>
  );
}
