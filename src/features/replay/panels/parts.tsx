// Small pieces shared by the move, quiz and variation cards.
import type { ReactNode } from 'react';
import { ClassBadge } from '@/components/ui/Labels';
import text from '@/components/ui/text.module.css';
import { detectTactics } from '@/lib/analysis/tactics';
import { formatEval } from '@/lib/analysis/winPercent';
import { lineToSan, playUci } from '@/lib/chess/moves';
import type { EngineEval } from '@/types';
import { ArrowKey } from '../Arrows';
import { BEST_COLOUR } from '../state/derive';
import styles from './Insights.module.css';

export function InsightCard({ header, children }: { header: ReactNode; children: ReactNode }) {
  return (
    <div className={styles.card}>
      <div className={styles.head}>{header}</div>
      <div className={styles.body}>{children}</div>
    </div>
  );
}

export const EvalPill = ({ evaluation }: { evaluation: EngineEval }) => <span className={styles.eval}>{formatEval(evaluation)}</span>;

export const Bullets = ({ items }: { items: string[] }) => (
  <ul>
    {items.map((item, i) => (
      <li key={i}>{item}</li>
    ))}
  </ul>
);

/** Names of the tactics a move creates. */
export function TacticChips({ fen, uci }: { fen: string; uci: string }) {
  const tactics = detectTactics(fen, uci).slice(0, 3);
  if (!tactics.length) return null;
  return (
    <div className={styles.chips}>
      {tactics.map((t, i) => (
        <span key={i}>{t.name}</span>
      ))}
    </div>
  );
}

interface BetterMoveProps {
  fen: string;
  evaluation: EngineEval;
  title: (san: string) => string;
  why: string[];
  whyHeading?: (san: string) => string;
}

/** The engine's move, why it works, and the line that follows. */
export function BetterMove({ fen, evaluation, title, why, whyHeading }: BetterMoveProps) {
  const best = playUci(fen, evaluation.best);
  if (!best) return null;
  return (
    <div className={styles.better}>
      <h4>
        <ClassBadge kind="best" flat />
        {title(best.san)} <ArrowKey colour={BEST_COLOUR} label="The green arrow on the board" /> <span className={text.small}>{formatEval(evaluation)}</span>
      </h4>
      <TacticChips fen={fen} uci={evaluation.best as string} />
      {whyHeading && (
        <p className={styles.section} style={{ margin: '6px 0 2px' }}>
          {whyHeading(best.san)}
        </p>
      )}
      <Bullets items={why} />
      <div className={styles.line}>Line: {lineToSan(fen, evaluation.pv, 7)}</div>
    </div>
  );
}
