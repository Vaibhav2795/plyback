import styles from './WdlBar.module.css';

/** Proportions of wins, draws and losses. */
/** `counts: false` leaves out the phone-only W/D/L line, for rows that show it elsewhere. */
export function WdlBar({ w, d, l, counts = true }: { w: number; d: number; l: number; counts?: boolean }) {
  const total = w + d + l || 1;
  const width = (n: number) => ({ width: `${(n / total) * 100}%` });
  return (
    <>
      <div className={styles.bar} title={`${w} won · ${d} drawn · ${l} lost`}>
        <i className={styles.won} style={width(w)} />
        <i className={styles.drawn} style={width(d)} />
        <i className={styles.lost} style={width(l)} />
      </div>
      {counts && (
        <span className={styles.counts}>
          {w}W {d}D {l}L
        </span>
      )}
    </>
  );
}
