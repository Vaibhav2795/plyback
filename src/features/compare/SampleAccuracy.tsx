'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import text from '@/components/ui/text.module.css';
import { gameAccuracy } from '@/lib/analysis/accuracy';
import { classifyMove } from '@/lib/analysis/classify';
import { COMPARE_SAMPLE } from '@/lib/constants';
import { analyseRecords, eligibleGames } from '@/lib/stats/habitRun';
import type { AnalysedGame, GameRecord } from '@/types';
import type { Comparison } from './types';

const accuracyIn = (game: AnalysedGame) =>
  gameAccuracy(
    game.moves,
    game.moves.map((_, i) => classifyMove(game, i)),
    (i) => game.moves[i].color === game.side,
  );

function average(games: AnalysedGame[]) {
  const values = games.map(accuracyIn).filter((v): v is number => v != null);
  return values.length ? values.reduce((sum, v) => sum + v, 0) / values.length : null;
}

/** Analyses recent games of both players, so accuracy is measured the same way. */
export function SampleAccuracy({ data, onDone }: { data: Comparison; onDone: (sample: { a: number | null; b: number | null }) => void }) {
  const [state, setState] = useState({ busy: false, message: '' });
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);

  const run = async () => {
    controller.current = new AbortController();
    const { signal } = controller.current;
    setState({ busy: true, message: '' });
    const sample = (records: GameRecord[]) => eligibleGames(records).slice(0, COMPARE_SAMPLE);
    const first = sample(data.a.records);
    // A game between the two players appears once from each side.
    const firstKeys = new Set(first.map((r) => r.url + r.colour));
    try {
      const games = await analyseRecords([...first, ...sample(data.b.records)], {
        signal,
        onProgress: ({ finished, games: total }) => !signal.aborted && setState({ busy: true, message: `${finished} of ${total} games analysed…` }),
      });
      if (signal.aborted) return;
      const isFirst = (g: AnalysedGame) => firstKeys.has(g.record.url + g.record.colour);
      onDone({ a: average(games.filter(isFirst)), b: average(games.filter((g) => !isFirst(g))) });
    } catch (error) {
      setState({ busy: false, message: error instanceof Error ? error.message : String(error) });
    }
  };

  return (
    <div className={text.row}>
      <Button disabled={state.busy} onClick={run}>
        Analyse {COMPARE_SAMPLE} recent games each for a fair accuracy
      </Button>
      <span className={text.small}>{state.message}</span>
    </div>
  );
}
