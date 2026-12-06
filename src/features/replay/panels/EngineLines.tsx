'use client';

import { chessJsAt } from '@/lib/chess/variant';
import { cx } from '@/components/ui/cx';
import { Spinner } from '@/components/ui/Spinner';
import { reasons } from '@/lib/analysis/explain';
import { formatEval } from '@/lib/analysis/winPercent';
import { lineToSan } from '@/lib/chess/moves';
import { ArrowKey } from '../Arrows';
import { useReview } from '../ReviewProvider';
import { LIVE_COLOUR } from '../state/derive';
import type { LiveAnalysis, LiveLine } from '../state/useLiveLines';
import styles from './EngineLines.module.css';

function Line({ fen, line, rank, finished }: { fen: string; line: LiveLine; rank: number; finished: boolean }) {
  const [first, ...rest] = lineToSan(fen, line.pv, 8).split(' ');
  const pointOfView = chessJsAt(fen).turn() === 'w' ? 1 : -1;
  const mate = line.mate != null && line.mate * pointOfView > 0 ? line.mate * pointOfView : null;
  const why = finished || line.depth >= 10 ? reasons(fen, line.pv[0], { mate, pv: line.pv, cp: line.cp * pointOfView }).slice(0, rank ? 2 : 4) : [];
  return (
    <div className={styles.line}>
      <div className={styles.top}>
        <span className={cx(styles.score, line.cp >= 0 ? styles.white : styles.black)}>{formatEval(line)}</span>
        <span>
          <span className={styles.move}>{first}</span>
          {rank === 0 && finished && (
            <>
              {' '}
              <ArrowKey colour={LIVE_COLOUR} label="The blue arrow on the board" />
            </>
          )}{' '}
          <span className={styles.rest}>{rest.join(' ')}</span>
        </span>
      </div>
      {why.length > 0 && (
        <ul className={styles.why}>
          {why.map((reason, i) => (
            <li key={i}>{reason}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Body({ fen, live, on }: { fen: string; live: LiveAnalysis; on: boolean }) {
  const chess = chessJsAt(fen);
  if (!on) return <div className={styles.note}>Turn the engine on to see the best moves in this position, with an explanation of each.</div>;
  if (chess.in_checkmate())
    return (
      <div className={styles.line}>
        <b>Checkmate.</b> The game is over.
      </div>
    );
  if (chess.game_over())
    return (
      <div className={styles.line}>
        <b>Draw.</b> The game is over.
      </div>
    );
  if (!live.lines.length) return <div className={styles.note}>Looking for the best moves…</div>;
  return live.lines.map((line, rank) => line && <Line key={rank} fen={fen} line={line} rank={rank} finished={live.done} />);
}

function Status({ live, on }: { live: LiveAnalysis; on: boolean }) {
  if (!on) return 'engine off';
  if (live.done) return `Stockfish · depth ${live.depth}`;
  return (
    <>
      <Spinner inline={{ size: 11, offset: -1 }} /> thinking… depth {live.depth}
    </>
  );
}

export function EngineLines() {
  const { view, live, liveOn, setLiveOn } = useReview();
  if (!view) return null;
  if (live.error && liveOn) {
    return (
      <div className={styles.engine}>
        <div className={styles.head} role="alert">
          {live.error}
        </div>
      </div>
    );
  }
  return (
    <div className={styles.engine}>
      <div className={styles.head}>
        <span>
          <b>{view.fen.split(' ')[1] === 'w' ? 'White' : 'Black'} to move</b> · <Status live={live} on={liveOn} />
        </span>
        <button type="button" className={styles.toggle} onClick={() => setLiveOn(!liveOn)}>
          {liveOn ? 'Turn off' : 'Turn on'}
        </button>
      </div>
      <Body fen={view.fen} live={live} on={liveOn} />
    </div>
  );
}
