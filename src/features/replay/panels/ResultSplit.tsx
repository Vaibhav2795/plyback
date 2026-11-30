import styles from './Explorer.module.css';

/** White / draw / black proportions. */
export function ResultSplit({ white, draws, black }: { white: number; draws: number; black: number }) {
  const total = white + draws + black || 1;
  const part = (n: number, className: string) => {
    const share = Math.round((n / total) * 100);
    return (
      <i className={className} style={{ width: `${share}%` }}>
        {share >= 12 ? `${share}%` : ''}
      </i>
    );
  };
  return (
    <div className={styles.split}>
      {part(white, styles.white)}
      {part(draws, styles.draw)}
      {part(black, styles.black)}
    </div>
  );
}
