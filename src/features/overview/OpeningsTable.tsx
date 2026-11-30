'use client';

import { Card, CardHeader } from '@/components/ui/Card';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Table } from '@/components/ui/Table';
import text from '@/components/ui/text.module.css';
import { groupBy } from '@/lib/stats/aggregate';
import { useSessionState } from '@/state/sessionMemory';
import type { Colour, GameRecord } from '@/types';
import { ScoreHead, ScoreRow } from './ScoreRow';
import styles from './Overview.module.css';

const COLOURS = [
  { value: 'white', label: 'As White' },
  { value: 'black', label: 'As Black' },
] as const;

export function OpeningsTable({ games }: { games: GameRecord[] }) {
  const [colour, setColour] = useSessionState<Colour>('overview.openings', 'white', games);
  const openings = groupBy(
    games.filter((g) => g.colour === colour),
    (g) => g.opening,
  ).slice(0, 7);
  return (
    <Card className={styles.span8}>
      <CardHeader>
        <h3>Openings</h3>
        <SegmentedControl label="Colour" options={COLOURS} value={colour} onChange={setColour} />
      </CardHeader>
      <Table>
        <ScoreHead first="Opening" />
        <tbody>
          {openings.length ? (
            openings.map(([name, list]) => <ScoreRow key={name} name={name} games={list} />)
          ) : (
            <tr>
              <td className={text.mute} colSpan={6}>
                No games.
              </td>
            </tr>
          )}
        </tbody>
      </Table>
    </Card>
  );
}
